#!/usr/bin/env python3
"""dwaprices_feed_check.py — the free 2-hourly new-drugs feed.

med.php hosts a stable 60-row table titled "آخر التعديلات في بيانات أسعار
الأدوية الجديدة" — the site's own latest-new-drugs feed (columns:
N. | Name | Price | Views; no dates). Verified: it does NOT list old drugs
with updated prices (ids 6728/10403 absent), but it DOES list newly added /
filled products. So one request every 2 h catches new registrations and
filled 'Aaa-<id>' slots within minutes of appearing.

For each table row:
  - id not in meds.csv        -> brand-new drug: page-fetch full details
  - id known, price different -> flag (price change caught by the namesweep)
REPORT-ONLY.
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
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/125.0 Safari/537.36")
CAIRO = ZoneInfo("Africa/Cairo")
ROOT = Path(__file__).resolve().parents[1]


def log(msg: str) -> None:
    print(f"{datetime.now(timezone.utc).strftime('%H:%M:%S')} {msg}", flush=True)


def is_cancelled(name: str) -> bool:
    low = (name or "").strip().lower()
    return low.startswith("aaa-") or (name or "").strip() == "متابعة تحديثات اسعار الادوية يوميا"


def parse_feed(html: str) -> list[dict]:
    tables = re.findall(r"<table[^>]*tblformtted[^>]*>([\s\S]*?)</table>", html, re.I)
    best = max(tables, key=lambda tb: tb.count("med.php?id=")) if tables else ""
    rows = []
    for row in re.findall(r"<tr[^>]*>([\s\S]*?)</tr>", best, re.I):
        idm = re.search(r"med\.php\?id=(\d+)", row)
        if not idm:
            continue
        cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c)).strip()
                 for c in re.findall(r"<td[^>]*>([\s\S]*?)</td>", row, re.I)]
        if len(cells) < 3:
            continue
        # name cell: english <br> arabic
        raw_name = re.search(r"<a[^>]*>([\s\S]*?)</a>", row)
        name_en, name_ar = "", ""
        if raw_name:
            parts = re.split(r"<br\s*/?>", raw_name.group(1), flags=re.I)
            clean = lambda s: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s)).strip()
            name_en, name_ar = clean(parts[0]), clean(parts[1]) if len(parts) > 1 else ""
        price = re.search(r"([\d,.]+)", cells[2] if len(cells) > 2 else "")
        views = re.search(r"(\d+)", cells[3] if len(cells) > 3 else "")
        rows.append({
            "id": idm.group(1),
            "name_en": name_en,
            "name_ar": name_ar,
            "price": price.group(1) if price else None,
            "views": views.group(1) if views else None,
        })
    return rows


def fetch_page(S: requests.Session, drug_id: str) -> dict | None:
    r = S.get(f"{BASE}/med.php?id={drug_id}", timeout=30)
    if r.status_code != 200:
        return None
    t = r.text
    title = re.search(r"<title>([^<]+)</title>", t)
    m = re.search(r"تحديث السعر[^0-9]{0,40}(20\d{2}-\d{2}-\d{2})", t)
    price = re.search(r"السعر الجديد الحالي للعلبة:\s*([\d,.]+)", t)
    old = re.search(r"السعر القديم:\s*([\d,.]+)", t)
    return {
        "id": drug_id,
        "page_title": title.group(1).strip()[:150] if title else "",
        "price": price.group(1) if price else None,
        "old_price": old.group(1) if old else None,
        "price_date": m.group(1) if m else None,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--jitter-max", type=int, default=600,
                    help="random start delay (seconds) to break clockwork patterns")
    ap.add_argument("--out-dir", default=str(ROOT / "reports" / "feed"))
    args = ap.parse_args()

    if args.jitter_max > 0:
        d = random.uniform(0, args.jitter_max)
        log(f"start jitter: sleeping {d:.0f}s")
        time.sleep(d)

    S = requests.Session()
    S.headers.update({"User-Agent": UA})

    html = S.get(f"{BASE}/med.php", timeout=60).text
    rows = parse_feed(html)
    log(f"feed rows parsed: {len(rows)}")

    meds = {}
    for row in csv.DictReader(open(ROOT / "assets" / "meds.csv", encoding="utf-8-sig", newline="")):
        meds[str(row["id"])] = {
            "price": row.get("price") or "",
            "name": row.get("trade_name") or "",
            "cancelled": is_cancelled(row.get("trade_name") or ""),
        }

    new_drugs, price_notes = [], []
    for row in rows:
        rid = row["id"]
        if rid not in meds:
            detail = fetch_page(S, rid)
            time.sleep(random.uniform(1.5, 3.0))
            new_drugs.append({**row, "page": detail})
        else:
            m = meds[rid]
            same = str(m["price"]).rstrip(".0") == str(row["price"] or "").rstrip(".0")
            if not same:
                price_notes.append({"id": rid, "feed_price": row["price"], "our_price": m["price"]})

    report = {
        "run_utc": datetime.now(timezone.utc).isoformat(),
        "feed_rows": len(rows),
        "new_drugs_count": len(new_drugs),
        "new_drugs": new_drugs,
        "price_mismatch_vs_local": price_notes,
        "cancelled_in_feed": sum(1 for r in rows if is_cancelled(r["name_en"])),
    }

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    (out / f"feed-{stamp}.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")

    print(json.dumps({k: v for k, v in report.items() if k != "new_drugs"},
                     ensure_ascii=False, indent=1))
    for nd in new_drugs:
        print("NEW:", json.dumps(nd, ensure_ascii=False)[:200])
    return 0


if __name__ == "__main__":
    sys.exit(main())
