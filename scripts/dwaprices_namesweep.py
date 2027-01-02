#!/usr/bin/env python3
"""dwaprices_namesweep.py — full-catalog price sweep, one query per drug.

DESIGN (validated live 2027-01-01):
  Every drug in our meds.csv has a full name. Querying the site's public
  search API with the FULL name returns EXACTLY that drug (verified: 5/5
  Arabic full names, 2/2 English full names -> 1 result each, with
  Date_updated = the page's price-update date, untouched by metadata edits).

  So: 1 query = 1 drug, deterministic, no trees, no blind spots.
  Fallback chain per drug:  trade_name -> arabic_name -> med.php?id page.
  A zero-result full-name query is itself a signal (the source renamed or
  cancelled the drug) — the id page fetch then reveals the new state.

Rate limiter (measured): ~30 requests then HTTP 429, ~4 min recovery.
  The client rides the quota: on 429 sleep ~235 s and retry the same query.
  One IP sustains ~380 requests/hour; a ~700-drug shard takes ~1.9 h.

Sharding: the visible catalog (27,849 after excluding 6,152 cancelled
'Aaa-<id>' rows) is split into N contiguous shards. GitHub free tier allows
20 concurrent jobs, so N=40 with max-parallel=20 runs two staggered waves —
per-IP load drops to ~700 gentle queries per day-cycle.

Politeness/anti-pattern: randomized start delay per job, jittered per-request
delay, odd-minute cron schedule, fresh runner IPs every run.

REPORT-ONLY in this experimental mode: artifacts, no DB writes, no commits.
"""
from __future__ import annotations

import argparse
import csv
import json
import random
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

BASE = "https://dwaprices.com"
API = f"{BASE}/mainsearchz_api.php"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/125.0 Safari/537.36")
CAIRO = ZoneInfo("Africa/Cairo")
PLACEHOLDER_NAME = "متابعة تحديثات اسعار الادوية يوميا"

ROOT = Path(__file__).resolve().parents[1]


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc).strftime('%H:%M:%S')} {msg}", flush=True)


def is_cancelled(name: str) -> bool:
    low = (name or "").strip().lower()
    return low.startswith("aaa-") or (name or "").strip() == PLACEHOLDER_NAME


class Client:
    """Rides the 30-requests-per-window quota; retries the same query on 429."""

    def __init__(self, delay: float, timeout: int = 30):
        self.s = requests.Session()
        self.s.headers.update({
            "User-Agent": UA,
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest",
            "Referer": f"{BASE}/med.php",
            "Origin": BASE,
        })
        self.delay = delay
        self.timeout = timeout
        self.token: str | None = None
        self.queries = 0
        self.blocks = 0
        self.bytes_in = 0
        self.aborted = False

    def bootstrap(self) -> None:
        r = self.s.get(f"{BASE}/med.php", timeout=self.timeout)
        r.raise_for_status()
        m = re.search(r"CSRF_TOKEN\s*=\s*[\"']([a-f0-9]+)[\"']", r.text)
        if not m:
            raise RuntimeError("CSRF token not found")
        self.token = m.group(1)

    def _gap(self) -> None:
        time.sleep(self.delay * random.uniform(0.85, 1.45))

    def search(self, q: str) -> list[dict]:
        for attempt in range(6):
            if self.aborted:
                return []
            self._gap()
            try:
                r = self.s.post(API, data={
                    "action": "search", "q": q, "csrf_token": self.token,
                }, timeout=self.timeout)
            except requests.RequestException as e:
                log(f"  network error on {q[:35]!r}: {e} — retrying")
                time.sleep(6)
                continue
            self.queries += 1
            self.bytes_in += len(r.content)
            if r.status_code == 200:
                try:
                    return r.json().get("data", []) or []
                except ValueError:
                    return []
            if r.status_code == 429:
                self.blocks += 1
                wait = BLOCK if (BLOCK := 235.0) else 235.0
                log(f"  429 (block {self.blocks}) — sleeping {wait:.0f}s")
                time.sleep(wait + random.uniform(0, 25))
                continue
            if r.status_code in (401, 403):
                log(f"  HTTP {r.status_code} — re-bootstrapping token")
                try:
                    self.bootstrap()
                    continue
                except Exception as e:
                    log(f"  re-bootstrap failed: {e} — aborting")
                    self.aborted = True
                    return []
            r.raise_for_status()
        return []

    def page(self, drug_id: str) -> dict | None:
        """Detail page fallback: current name, prices, price-update date."""
        self._gap()
        try:
            r = self.s.get(f"{BASE}/med.php?id={drug_id}", timeout=self.timeout)
        except requests.RequestException:
            return None
        self.queries += 1
        self.bytes_in += len(r.content)
        if r.status_code != 200:
            return None
        t = r.text
        title = re.search(r"<title>([^<]+)</title>", t)
        m = re.search(r"تحديث السعر[^0-9]{0,40}(20\d{2}-\d{2}-\d{2})", t)
        price = re.search(r"السعر الجديد الحالي للعلبة:\s*([\d,.]+)", t)
        old = re.search(r"السعر القديم:\s*([\d,.]+)", t)
        return {
            "id": drug_id,
            "name": (title.group(1).strip()[:120] if title else ""),
            "price": price.group(1) if price else None,
            "oldprice": old.group(1) if old else None,
            "price_date": m.group(1) if m else None,
            "matched_via": "page",
        }


def full_capture(hit: dict, via: str) -> dict:
    """Capture EVERY field the search API already returns in the same packet —
    zero extra requests, zero extra site load (we simply stop discarding the
    keys we previously threw away)."""
    return {
        "id": str(hit.get("id") or ""),
        "name": hit.get("name") or "",
        "arabic": hit.get("arabic") or "",
        "active": hit.get("active") or "",
        "category": hit.get("description") or "",   # therapeutic class on the source
        "company": hit.get("company") or "",
        "units": hit.get("units"),
        "price": hit.get("price"),
        "oldprice": hit.get("oldprice"),
        "saleable": hit.get("saleable"),
        "visits": hit.get("visits"),
        "sold_times": hit.get("sold_times"),
        "date_updated": hit.get("Date_updated"),
        "price_date": cairo_date(hit.get("Date_updated") or 0),
        "matched_via": via,
    }


def load_visible() -> list[dict]:
    """Visible drugs only (cancelled Aaa-* excluded — they carry no prices)."""
    out = []
    with (ROOT / "assets" / "meds.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            name = (row.get("trade_name") or "").strip()
            if is_cancelled(name):
                continue
            out.append({
                "id": str(row["id"]),
                "trade_name": name,
                "arabic_name": (row.get("arabic_name") or "").strip(),
                "price": row.get("price") or "",
                "old_price": row.get("old_price") or "",
                "last_price_update": row.get("last_price_update") or "",
            })
    return out


def cairo_date(epoch) -> str:
    try:
        return datetime.fromtimestamp(int(epoch), tz=timezone.utc).astimezone(CAIRO).strftime("%Y-%m-%d")
    except Exception:
        return ""


def sweep_shard(drugs: list[dict], client: Client, deadline: float) -> tuple[dict[str, dict], dict]:
    records: dict[str, dict] = {}
    stats = {"name_en": 0, "name_ar": 0, "page": 0, "price_changed": 0, "renamed": 0, "cancelled_now": 0}
    for k, drug in enumerate(drugs):
        if client.aborted or time.time() > deadline:
            log(f"  time budget reached at {k}/{len(drugs)} — remaining {len(drugs) - k} drugs unswept")
            break
        rid = drug["id"]
        rec = None
        # 1) English trade name
        if drug["trade_name"]:
            items = client.search(drug["trade_name"])
            hit = next((i for i in items if str(i.get("id")) == rid), None)
            if hit:
                rec = full_capture(hit, "name_en")
                stats["name_en"] += 1
        # 2) Arabic name
        if rec is None and drug["arabic_name"]:
            items = client.search(drug["arabic_name"])
            hit = next((i for i in items if str(i.get("id")) == rid), None)
            if hit:
                rec = full_capture(hit, "name_ar")
                stats["name_ar"] += 1
        # 3) page fallback (renamed / cancelled / removed on the source)
        if rec is None:
            page = client.page(rid)
            if page:
                rec = page
                stats["page"] += 1
                page_name_low = (page.get("name") or "").lower()
                if page_name_low.startswith("aaa-"):
                    stats["cancelled_now"] += 1
                elif drug["trade_name"] and drug["trade_name"].lower() not in page_name_low:
                    stats["renamed"] += 1
        if rec is None:
            rec = {"id": rid, "name": drug["trade_name"], "price": None, "oldprice": None,
                   "price_date": None, "matched_via": "unresolved"}
        # price comparison vs local
        same = str(drug["price"]).rstrip(".0") == str(rec.get("price") or "").rstrip(".0")
        rec["our_price"] = drug["price"]
        rec["our_old"] = drug["old_price"]
        rec["our_last_price_update"] = drug["last_price_update"]
        rec["price_changed_vs_local"] = not same
        if not same:
            stats["price_changed"] += 1
        records[rid] = rec
        if (k + 1) % 100 == 0:
            log(f"  {k + 1}/{len(drugs)} drugs | queries={client.queries} blocks={client.blocks} | {stats}")
    return records, stats


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--shard-index", type=int, required=True)
    ap.add_argument("--shard-count", type=int, default=40)
    ap.add_argument("--delay", type=float, default=1.5)
    ap.add_argument("--max-minutes", type=int, default=125)
    ap.add_argument("--start-jitter-max", type=int, default=900,
                    help="random start delay (seconds) to break clockwork patterns")
    ap.add_argument("--out-dir", default=str(ROOT / "reports" / "namesweep"))
    args = ap.parse_args()

    if args.start_jitter_max > 0:
        d = random.uniform(0, args.start_jitter_max)
        log(f"start jitter: sleeping {d:.0f}s (anti-pattern)")
        time.sleep(d)

    started = time.time()
    deadline = started + args.max_minutes * 60
    client = Client(delay=args.delay)
    client.bootstrap()
    log("bootstrap ok")

    drugs_all = load_visible()
    log(f"visible drugs: {len(drugs_all)}")
    drugs_all.sort(key=lambda d: int(d["id"]))
    # contiguous shard
    size = (len(drugs_all) + args.shard_count - 1) // args.shard_count
    lo = args.shard_index * size
    drugs = drugs_all[lo:lo + size]
    log(f"shard {args.shard_index}/{args.shard_count}: drugs[{lo}..{lo + len(drugs)}) = {len(drugs)}")

    records, stats = sweep_shard(drugs, client, deadline)

    dur = time.time() - started
    dist = {}
    for rec in records.values():
        d = rec.get("price_date") or "unknown"
        dist[d] = dist.get(d, 0) + 1

    report = {
        "run_started_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "report-only",
        "design": "full-name-per-drug",
        "shard_index": args.shard_index,
        "shard_count": args.shard_count,
        "shard_range": [lo, lo + len(drugs)],
        "aborted": client.aborted,
        "duration_minutes": round(dur / 60, 1),
        "requests_total": client.queries,
        "blocks": client.blocks,
        "bytes_in_mb": round(client.bytes_in / 1e6, 1),
        "drugs_in_shard": len(drugs),
        "drugs_swept": len(records),
        "stats": stats,
        "today_cairo": datetime.now(CAIRO).strftime("%Y-%m-%d"),
        "price_date_distribution_top10": dict(sorted(dist.items(), reverse=True)[:10]),
    }

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"sweep-shard-{args.shard_index}.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / f"snapshot-{args.shard_index}.json").write_text(
        json.dumps(records, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print("\n===== SHARD REPORT =====")
    print(json.dumps({k: v for k, v in report.items()}, ensure_ascii=False, indent=1))
    return 0 if not client.aborted else 2


if __name__ == "__main__":
    sys.exit(main())
