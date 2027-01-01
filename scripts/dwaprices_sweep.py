#!/usr/bin/env python3
"""dwaprices_sweep.py — complete catalog sweep via dwaprices.com's own search API.

Why: the med.php "latest changes" table is actually a best-sellers list (name,
price, sold count — no dates), so the old scrape never saw real price changes.
The public search API (mainsearchz_api.php — the same endpoint the site's own
search box calls) returns per drug: price, oldprice and Date_updated, which
was verified (ids 636, 1126, 8676) to equal the page's "تحديث السعر" exactly
and is NOT bumped by metadata-only edits.

Method: prefix-tree enumeration. The API caps results at 20, so each 2-char
prefix returning exactly 20 results is branched into 36 children until every
leaf < 20. Every drug matches its own name's prefix, so the walk covers the
whole catalog. The catalog is split into balanced shards (2-char prefixes,
packed from meds.csv) so several GitHub Actions jobs — each on its own IP —
finish a full pass inside one schedule window.

Rate limiter (measured 2027-01-01): ~30 requests then HTTP 429, recovery
~4 min. The client therefore rides the quota: on 429 sleep ~4 min and retry
the same query. One IP sustains ~380 requests/hour; a 700-query shard fits
in ~1.9 h.

This script is report-only: it writes artifacts and never writes to the
databases or commits. The apply step is added after the experiment passes.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import random
import re
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

BASE = "https://dwaprices.com"
API = f"{BASE}/mainsearchz_api.php"
SITEMAP = f"{BASE}/sitemap.php"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/125.0 Safari/537.36")
CAIRO = ZoneInfo("Africa/Cairo")
ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789"
CAP = 20                 # verified hard cap of the search API
BLOCK_SLEEP = 235.0      # measured 429 recovery ≈ 4 min
QUERIES_BUDGET_DEFAULT = 620
# DwaPrices marks cancelled medicines by renaming them "Aaa-<id>" (Arabic "ششش").
# Per the standing rule they stay in storage but are hidden from every public
# surface — and, being nameless placeholders, they are excluded from the sweep.
# 6,152 of 34,001 rows are cancelled; the visible working set is 27,849.
PLACEHOLDER_NAME = "متابعة تحديثات اسعار الادوية يوميا"


def is_cancelled(name: str) -> bool:
    low = (name or "").strip().lower()
    return low.startswith("aaa-") or (name or "").strip() == PLACEHOLDER_NAME

ROOT = Path(__file__).resolve().parents[1]


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc).strftime('%H:%M:%S')} {msg}", flush=True)


class Client:
    """Polite HTTP client that rides the site's 30-requests-per-window quota."""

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
        self.bytes_in = 0
        self.blocks = 0
        self.aborted = False

    def bootstrap(self) -> None:
        r = self.s.get(f"{BASE}/med.php", timeout=self.timeout)
        r.raise_for_status()
        m = re.search(r"CSRF_TOKEN\s*=\s*[\"']([a-f0-9]+)[\"']", r.text)
        if not m:
            raise RuntimeError("CSRF token not found on med.php")
        self.token = m.group(1)

    def _wait(self) -> None:
        time.sleep(self.delay + random.uniform(0, self.delay * 0.5))

    def search(self, q: str) -> list[dict]:
        for attempt in range(6):
            if self.aborted:
                return []
            self._wait()
            try:
                r = self.s.post(API, data={
                    "action": "search", "q": q, "csrf_token": self.token,
                }, timeout=self.timeout)
            except requests.RequestException as e:
                log(f"  network error on {q!r}: {e} — retrying")
                time.sleep(5)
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
                log(f"  429 on {q!r} (block {self.blocks}) — riding the quota, sleeping {BLOCK_SLEEP:.0f}s")
                time.sleep(BLOCK_SLEEP + random.uniform(0, 20))
                continue
            if r.status_code in (401, 403):
                # token may have expired mid-run: re-bootstrap once
                log(f"  HTTP {r.status_code} on {q!r} — re-bootstrapping token")
                try:
                    self.bootstrap()
                    continue
                except Exception as e:
                    log(f"  re-bootstrap failed: {e} — aborting")
                    self.aborted = True
                    return []
            r.raise_for_status()
        log(f"  giving up on {q!r} after repeated blocks")
        return []


def fetch_page(client: Client, drug_id: str) -> dict | None:
    """Fetch one detail page (price date + prices) for edge-case ids."""
    client._wait()
    r = client.s.get(f"{BASE}/med.php?id={drug_id}", timeout=client.timeout)
    client.queries += 1
    client.bytes_in += len(r.content)
    if r.status_code != 200:
        return None
    m = re.search(r"تحديث السعر[^0-9]{0,40}(20\d{2}-\d{2}-\d{2})", r.text)
    price = re.search(r"السعر الجديد الحالي للعلبة:\s*([\d,.]+)", r.text)
    old = re.search(r"السعر القديم:\s*([\d,.]+)", r.text)
    return {
        "id": drug_id,
        "name": "",
        "price": price.group(1) if price else None,
        "oldprice": old.group(1) if old else None,
        "price_date": m.group(1) if m else None,
        "source": "page",
    }


def load_meds() -> dict[str, dict]:
    meds: dict[str, dict] = {}
    with (ROOT / "assets" / "meds.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            meds[str(row["id"])] = {
                "price": row.get("price") or "",
                "old_price": row.get("old_price") or "",
                "last_price_update": row.get("last_price_update") or "",
            }
    return meds


def pack_shards(meds: dict[str, dict], budget: int) -> list[list[str]]:
    """Pack 2-char prefixes into balanced shards by estimated tree cost.

    Only VISIBLE (non-cancelled) drugs count. The 'aa' root is deliberately
    excluded: its match set is dominated by thousands of cancelled 'Aaa-<id>'
    records, so walking it wastes ~600 queries per sweep for 6 real drugs —
    those are edge-page-fetched instead (see main).
    """
    counts: Counter = Counter()
    with (ROOT / "assets" / "meds.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            name = (row.get("trade_name") or "").strip()
            if is_cancelled(name):
                continue
            low = name.lower()
            if len(low) >= 2 and low[0] in ALPHABET[:26] and low[:2] != "aa":
                counts[low[:2]] += 1

    def cost(n: int) -> int:
        if n <= 0:
            return 0
        if n <= CAP:
            return 1
        leaves = math.ceil(n / 10.0)
        return max(2, int(leaves + leaves / 5.0))

    shards: list[dict] = []
    for p, n in sorted(counts.items(), key=lambda x: -x[1]):
        c = cost(n)
        for sh in shards:
            if sh["cost"] + c <= budget:
                sh["roots"].append(p)
                sh["cost"] += c
                break
        else:
            shards.append({"roots": [p], "cost": c})
    return [s["roots"] for s in shards]


def cairo_date(epoch) -> str:
    try:
        return datetime.fromtimestamp(int(epoch), tz=timezone.utc).astimezone(CAIRO).strftime("%Y-%m-%d")
    except Exception:
        return ""


def sweep_roots(client: Client, roots: list[str], deadline: float) -> dict[str, dict]:
    records: dict[str, dict] = {}
    queue = sorted(roots)  # deterministic: big subtrees first
    while queue:
        if client.aborted or time.time() > deadline:
            log(f"  stopping (aborted={client.aborted}, time_left={int(deadline - time.time())}s) "
                f"— {len(queue)} roots unfinished")
            break
        prefix = queue.pop(0)
        items = client.search(prefix)
        for item in items:
            rid = str(item.get("id") or "")
            if rid and rid not in records:
                records[rid] = {
                    "id": rid,
                    "name": item.get("name") or "",
                    "price": item.get("price"),
                    "oldprice": item.get("oldprice"),
                    "date_updated": item.get("Date_updated"),
                    "price_date": cairo_date(item.get("Date_updated") or 0),
                    "source": "api",
                }
        if len(items) >= CAP:  # saturated -> descend
            queue.extend(sorted(prefix + ch for ch in ALPHABET))
        if client.queries % 120 == 0:
            log(f"  queries={client.queries} records={len(records)} queue={len(queue)} blocks={client.blocks}")
    return records


def fetch_sitemap(client: Client) -> set[str]:
    r = client.s.get(SITEMAP, timeout=90)
    r.raise_for_status()
    return set(re.findall(r"med\.php\?id=(\d+)", r.text))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--shard-index", type=int, default=-1,
                    help="0-based shard index; -1 = sweep everything (single mode)")
    ap.add_argument("--shard-count", type=int, default=1)
    ap.add_argument("--shard-budget", type=int, default=QUERIES_BUDGET_DEFAULT)
    ap.add_argument("--delay", type=float, default=1.8, help="seconds between requests")
    ap.add_argument("--max-minutes", type=int, default=110)
    ap.add_argument("--skip-sitemap", action="store_true")
    ap.add_argument("--out-dir", default=str(ROOT / "reports" / "sweep"))
    args = ap.parse_args()

    started = time.time()
    deadline = started + args.max_minutes * 60
    client = Client(delay=args.delay)
    client.bootstrap()
    log("bootstrap ok")

    meds = load_meds()
    log(f"meds.csv records: {len(meds)}")

    roots: list[str] | None = None
    is_last_shard = False
    if args.shard_index >= 0:
        shards = pack_shards(meds, args.shard_budget)
        is_last_shard = args.shard_index == len(shards) - 1
        if args.shard_count != len(shards):
            log(f"NOTE: computed {len(shards)} shards (budget {args.shard_budget}); "
                f"requested index {args.shard_index} of {args.shard_count}")
        if args.shard_index < len(shards):
            roots = shards[args.shard_index]
            log(f"shard {args.shard_index}: {len(roots)} roots, "
                f"first={roots[:6]}")
        else:
            log(f"shard {args.shard_index} out of range ({len(shards)} shards) — nothing to do")
            return 0

    sitemap_ids: set[str] = set()
    if not args.skip_sitemap:
        sitemap_ids = fetch_sitemap(client)
        log(f"sitemap ids: {len(sitemap_ids)}")

    if roots is None:
        roots = [a + b for a in ALPHABET for b in ALPHABET]
    records = sweep_roots(client, roots, deadline)

    # edge cases — the completeness safety net:
    #   (a) visible drugs whose 2-char prefix is NOT owned by any shard root
    #       ('aa': 6 real drugs buried under 6,152 cancelled 'Aaa-' records)
    #   (b) new sitemap ids unknown to meds.csv (brand-new registrations)
    #   (c) visible ids in THIS shard's roots the search failed to return
    #       (anti-flakiness: the sitemap is the authoritative id universe)
    # The LAST shard (lightest) owns (a)+(b); every shard owns its own (c).
    edge_pages = 0
    all_roots = set()
    if args.shard_index >= 0:
        all_roots = {r for shard_roots in pack_shards(meds, args.shard_budget) for r in shard_roots}
    name_by_id = {}
    with (ROOT / "assets" / "meds.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            nm = (row.get("trade_name") or "").strip()
            name_by_id[str(row["id"])] = ("" if is_cancelled(nm) else nm.lower())

    edge_ids: set[str] = set()
    for rid, nm in name_by_id.items():
        if not nm:                       # cancelled — intentionally not swept
            continue
        if nm[:2] not in all_roots:      # orphan prefix ('aa' real drugs)
            if is_last_shard:
                edge_ids.add(rid)
        elif roots and nm[:2] in roots and rid not in records:
            edge_ids.add(rid)            # this shard's own gap
    if is_last_shard and sitemap_ids:
        edge_ids |= (sitemap_ids - set(meds))   # brand-new registrations

    edge_ids = set(sorted(edge_ids, key=int)[:150])
    if edge_ids:
        log(f"edge page fetches: {len(edge_ids)}")
    for rid in sorted(edge_ids, key=int):
        if time.time() > deadline or client.aborted:
            log(f"  edge fetch stopped early ({time.time() > deadline=}, aborted={client.aborted})")
            break
        page = fetch_page(client, rid)
        if page:
            records[rid] = page
            edge_pages += 1
    log(f"edge page fetches done: {edge_pages}")

    # ---- compare with meds.csv --------------------------------------------
    today = datetime.now(CAIRO).strftime("%Y-%m-%d")
    today_hits, drift = [], 0
    for rid, rec in records.items():
        pd_ = rec.get("price_date") or ""
        if pd_ == today:
            m = meds.get(rid, {})
            same = str(m.get("price", "")).rstrip(".0") == str(rec.get("price") or "").rstrip(".0")
            today_hits.append({
                "id": rid, "name": rec.get("name", ""),
                "source_price": rec.get("price"), "source_old": rec.get("oldprice"),
                "our_price": m.get("price"), "our_old": m.get("old_price"),
                "our_last_price_update": m.get("last_price_update"),
                "price_changed_vs_local": not same,
            })
        if pd_ and pd_ != (meds.get(rid) or {}).get("last_price_update", ""):
            drift += 1

    dur = time.time() - started
    dist: Counter = Counter((rec.get("price_date") or "unknown") for rec in records.values())
    report = {
        "run_started_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "report-only",
        "shard_index": args.shard_index,
        "roots": roots,
        "aborted": client.aborted,
        "duration_minutes": round(dur / 60, 1),
        "requests_total": client.queries,
        "bytes_in_mb": round(client.bytes_in / 1e6, 1),
        "rate_limit_blocks": client.blocks,
        "records_found": len(records),
        "edge_page_fetches": edge_pages,
        "today_cairo": today,
        "candidates_today": today_hits,
        "price_date_differs_from_local": drift,
        "price_date_distribution_top10": dict(sorted(dist.items(), reverse=True)[:10]),
    }

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"sweep-shard-{args.shard_index}.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / f"snapshot-{args.shard_index}.json").write_text(
        json.dumps(records, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print("\n===== SHARD REPORT =====")
    print(json.dumps({k: v for k, v in report.items() if k != "candidates_today"},
                     ensure_ascii=False, indent=1))
    print("candidates today:")
    for c in today_hits[:40]:
        print("  ", json.dumps(c, ensure_ascii=False))
    if client.aborted:
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
