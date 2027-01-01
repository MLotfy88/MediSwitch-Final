#!/usr/bin/env python3
"""dwaprices_aaa_watch.py — revival detector for cancelled 'Aaa-<id>' records.

Why: DwaPrices pre-creates pages as 'Aaa-<id>' placeholders and later fills
them with real drugs. Our meds.csv still carries 6,152 such records (price=1,
hidden from every public surface). When the source fills one, our data keeps
saying 'cancelled' forever — 49 such revived drugs were found stuck in our DB
by the 2027-01-01 feed experiment (real prices up to 19,370 EGP, invisible on
our site because the old workflow only ever processed the first 10 table rows).

Detection (validated live): searching the placeholder name 'Aaa-<id>' returns
the record itself. If the returned name is still 'aaa-<id>' -> still cancelled.
If it returns a REAL name -> the slot was revived -> page-fetch full details.

Sharded like the name-sweep (20 shards x ~308 ids, max-parallel 20) so a full
audit of all 6,152 cancelled records takes ~1 h. REPORT-ONLY.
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


def is_cancelled(name: str) -> bool:
    low = (name or "").strip().lower()
    return low.startswith("aaa-") or (name or "").strip() == PLACEHOLDER_NAME


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc).strftime('%H:%M:%S')} {msg}", flush=True)


class Client:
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
                log(f"  network error on {q!r}: {e} — retrying")
                time.sleep(6)
                continue
            self.queries += 1
            if r.status_code == 200:
                try:
                    return r.json().get("data", []) or []
                except ValueError:
                    return []
            if r.status_code == 429:
                self.blocks += 1
                log(f"  429 (block {self.blocks}) — sleeping 235s")
                time.sleep(235 + random.uniform(0, 25))
                continue
            if r.status_code in (401, 403):
                log(f"  HTTP {r.status_code} — re-bootstrapping token")
                try:
                    self.bootstrap()
                    continue
                except Exception as e:
                    log(f"  re-bootstrap failed: {e}")
                    self.aborted = True
                    return []
            r.raise_for_status()
        return []

    def page(self, drug_id: str) -> dict | None:
        self._gap()
        try:
            r = self.s.get(f"{BASE}/med.php?id={drug_id}", timeout=self.timeout)
        except requests.RequestException:
            return None
        self.queries += 1
        if r.status_code != 200:
            return None
        t = r.text
        title = re.search(r"<title>([^<]+)</title>", t)
        m = re.search(r"تحديث السعر[^0-9]{0,40}(20\d{2}-\d{2}-\d{2})", t)
        price = re.search(r"السعر الجديد الحالي للعلبة:\s*([\d,.]+)", t)
        old = re.search(r"السعر القديم:\s*([\d,.]+)", t)
        return {
            "page_title": title.group(1).strip()[:150] if title else "",
            "price": price.group(1) if price else None,
            "old_price": old.group(1) if old else None,
            "price_date": m.group(1) if m else None,
        }


def load_cancelled() -> list[dict]:
    out = []
    with (ROOT / "assets" / "meds.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            name = (row.get("trade_name") or "").strip()
            if name.lower().startswith("aaa-"):
                out.append({"id": str(row["id"]), "placeholder": name})
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--shard-index", type=int, required=True)
    ap.add_argument("--shard-count", type=int, default=20)
    ap.add_argument("--delay", type=float, default=1.5)
    ap.add_argument("--max-minutes", type=int, default=115)
    ap.add_argument("--start-jitter-max", type=int, default=600)
    ap.add_argument("--out-dir", default=str(ROOT / "reports" / "aaawatch"))
    args = ap.parse_args()

    if args.start_jitter_max > 0:
        d = random.uniform(0, args.start_jitter_max)
        log(f"start jitter: sleeping {d:.0f}s")
        time.sleep(d)

    started = time.time()
    deadline = started + args.max_minutes * 60
    client = Client(delay=args.delay)
    client.bootstrap()
    log("bootstrap ok")

    cancelled = load_cancelled()
    log(f"cancelled records: {len(cancelled)}")
    cancelled.sort(key=lambda r: int(r["id"]))
    size = (len(cancelled) + args.shard_count - 1) // args.shard_count
    lo = args.shard_index * size
    mine = cancelled[lo:lo + size]
    log(f"shard {args.shard_index}/{args.shard_count}: ids[{lo}..{lo + len(mine)}) = {len(mine)}")

    revivals, still, vanished, unresolved = [], 0, 0, 0
    per_id: dict[str, dict] = {}   # persist EVERY id's outcome (v2 fix)
    k = -1
    for k, item in enumerate(mine):
        if client.aborted or time.time() > deadline:
            log(f"  time budget reached at {k}/{len(mine)} — {len(mine) - k} unchecked")
            break
        rid = item["id"]
        items = client.search(f"Aaa-{rid}")
        hit = next((i for i in items if str(i.get("id")) == rid), None)
        if hit is None:
            # The placeholder name no longer matches -> the record was renamed
            # (revived with a real drug) or removed. Page-fetch reveals which.
            vanished += 1
            page = client.page(rid)
            page_title = (page or {}).get("page_title") or ""
            if page and not is_cancelled(page_title):
                entry = {"id": rid, "status": "revived", "new_name": page_title, "page": page}
                revivals.append({
                    "id": rid,
                    "old_placeholder": item["placeholder"],
                    "api_name": page_title,
                    "api_price": page.get("price"),
                    "api_oldprice": page.get("old_price"),
                    "price_date": page.get("price_date"),
                    "page": page,
                })
                log(f"  REVIVED (via page): id {rid} -> {page_title[:60]} (price {page.get('price')})")
            elif page:
                entry = {"id": rid, "status": "still-cancelled-page", "page": page}
            else:
                entry = {"id": rid, "status": "unresolved"}
                unresolved += 1
            per_id[rid] = entry
            continue
        name = (hit.get("name") or "").strip()
        if name.lower().startswith("aaa-"):
            still += 1
            per_id[rid] = {"id": rid, "status": "still-cancelled"}
            continue
        # REVIVAL: the placeholder now carries a real drug
        log(f"  REVIVED: id {rid} -> {name[:60]} (price {hit.get('price')})")
        page = client.page(rid)
        revivals.append({
            "id": rid,
            "old_placeholder": item["placeholder"],
            "api_name": name,
            "api_price": hit.get("price"),
            "api_oldprice": hit.get("oldprice"),
            "date_updated": hit.get("Date_updated"),
            "price_date": (datetime.fromtimestamp(int(hit["Date_updated"]), tz=timezone.utc)
                           .astimezone(CAIRO).strftime("%Y-%m-%d")
                           if hit.get("Date_updated") else None),
            "page": page,
        })
        per_id[rid] = {"id": rid, "status": "revived", "name": name}
        time.sleep(random.uniform(1.5, 3.0))
        if (k + 1) % 100 == 0:
            log(f"  {k + 1}/{len(mine)} | revivals so far: {len(revivals)}")

    dur = time.time() - started
    report = {
        "run_started_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "report-only",
        "shard_index": args.shard_index,
        "shard_count": args.shard_count,
        "shard_range": [lo, lo + len(mine)],
        "aborted": client.aborted,
        "duration_minutes": round(dur / 60, 1),
        "requests_total": client.queries,
        "blocks": client.blocks,
        "checked": k + 1 if k >= 0 else 0,
        "revivals_count": len(revivals),
        "revivals": revivals,
        "still_cancelled": still,
        "vanished": vanished,
    }

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"aaawatch-shard-{args.shard_index}.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / f"aaawatch-perid-{args.shard_index}.json").write_text(
        json.dumps(per_id, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print("\n===== AAA-WATCH SHARD REPORT =====")
    print(json.dumps({k: v for k, v in report.items() if k != "revivals"},
                     ensure_ascii=False, indent=1))
    for r in revivals:
        print("REVIVED:", json.dumps(r, ensure_ascii=False)[:220])
    return 0 if not client.aborted else 2


if __name__ == "__main__":
    sys.exit(main())
