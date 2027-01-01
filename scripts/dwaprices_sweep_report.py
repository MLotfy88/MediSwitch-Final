#!/usr/bin/env python3
"""dwaprices_sweep_report.py — merge shard snapshots and produce the full report.

Runs locally in the workflow's 'report' job (no network): downloads are done
by actions/download-artifact. Compares the union of shard snapshots against
assets/meds.csv and reports:
  - coverage vs meds.csv
  - today's price-date candidates (Cairo timezone) with old/new prices
  - how many local last_price_update values differ from the clean source dates
  - new / missing ids
Writes reports/sweep/final-report.json and a GitHub step summary.
"""
from __future__ import annotations

import csv
import json
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

CAIRO = ZoneInfo("Africa/Cairo")
ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    sweep_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "reports" / "sweep"
    snaps = sorted(sweep_dir.glob("snapshot-*.json"))
    if not snaps:
        print("no shard snapshots found in", sweep_dir)
        return 1

    records: dict[str, dict] = {}
    shard_meta = []
    aborted = False
    for p in snaps:
        records.update(json.loads(p.read_text(encoding="utf-8")))
        idx = p.stem.replace("snapshot-", "")
        meta_p = sweep_dir / f"sweep-shard-{idx}.json"
        meta = json.loads(meta_p.read_text(encoding="utf-8")) if meta_p.exists() else {}
        aborted = aborted or bool(meta.get("aborted"))
        shard_meta.append({
            "shard": idx,
            "requests": meta.get("requests_total"),
            "minutes": meta.get("duration_minutes"),
            "blocks": meta.get("rate_limit_blocks"),
            "records": meta.get("records_found"),
        })

    meds = {}
    cancelled_count = 0
    with (ROOT / "assets" / "meds.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            name = (row.get("trade_name") or "").strip()
            low = name.lower()
            is_cancelled = low.startswith("aaa-") or name == "متابعة تحديثات اسعار الادوية يوميا"
            if is_cancelled:
                cancelled_count += 1
            meds[str(row["id"])] = {
                "price": row.get("price") or "",
                "old_price": row.get("old_price") or "",
                "last_price_update": row.get("last_price_update") or "",
                "name": name,
                "cancelled": is_cancelled,
            }
    visible_ids = {rid for rid, m in meds.items() if not m["cancelled"]}

    today = datetime.now(CAIRO).strftime("%Y-%m-%d")
    today_hits, drift = [], 0
    for rid, rec in records.items():
        pd_ = rec.get("price_date") or ""
        if pd_ == today:
            m = meds.get(rid, {})
            same = str(m.get("price", "")).rstrip(".0") == str(rec.get("price") or "").rstrip(".0")
            today_hits.append({
                "id": rid,
                "name": rec.get("name") or m.get("name"),
                "source_price": rec.get("price"), "source_old": rec.get("oldprice"),
                "our_price": m.get("price"), "our_old": m.get("old_price"),
                "our_last_price_update": m.get("last_price_update"),
                "price_changed_vs_local": not same,
            })
        if pd_ and rid in meds and pd_ != meds[rid]["last_price_update"]:
            drift += 1

    dist = Counter((r.get("price_date") or "unknown") for r in records.values())
    swept_ids = set(records)

    report = {
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "report-only",
        "aborted": aborted,
        "shards": shard_meta,
        "requests_total": sum(s["requests"] or 0 for s in shard_meta),
        "records_swept": len(records),
        "meds_csv_records": len(meds),
        "cancelled_records": cancelled_count,
        "visible_records": len(visible_ids),
        "coverage_vs_visible_pct": round(len(swept_ids & visible_ids) / max(len(visible_ids), 1) * 100, 2),
        "new_ids_not_in_meds": sorted(swept_ids - set(meds), key=int)[:50],
        "new_ids_count": len(swept_ids - set(meds)),
        "missing_visible_ids_not_swept": sorted(visible_ids - swept_ids, key=int)[:50],
        "missing_visible_ids_count": len(visible_ids - swept_ids),
        "today_cairo": today,
        "candidates_today_count": len(today_hits),
        "candidates_today": today_hits,
        "price_date_differs_from_local": drift,
        "price_date_distribution_top15": dict(sorted(dist.items(), reverse=True)[:15]),
    }

    out = sweep_dir / "final-report.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")

    lines = [
        "## Price Date Sweep — report (report-only, nothing written to DB)",
        f"- records swept: **{report['records_swept']}** / visible {report['visible_records']} "
        f"(coverage {report['coverage_vs_visible_pct']}%) — cancelled skipped by design: {cancelled_count}",
        f"- total requests: **{report['requests_total']}** across {len(shard_meta)} shard job(s)",
        f"- today (Cairo {today}) candidates: **{len(today_hits)}**",
        f"- local last_price_update differs from clean source date: **{drift}** records",
        f"- new ids vs meds.csv: {report['new_ids_count']} | visible ids not swept: {report['missing_visible_ids_count']}",
        f"- aborted: {aborted}",
        "",
        "### Price-date distribution (top 15)",
        "```",
    ]
    for d, n in sorted(dist.items(), reverse=True)[:15]:
        lines.append(f"{d}: {n}")
    lines.append("```")
    if today_hits:
        lines += ["### Today's candidates", "| id | name | src price | our price | changed |", "|---|---|---|---|---|"]
        for c in today_hits[:50]:
            lines.append(f"| {c['id']} | {c['name'][:40]} | {c['source_price']} | {c['our_price']} | {c['price_changed_vs_local']} |")

    summary = Path(os.environ.get("GITHUB_STEP_SUMMARY", str(sweep_dir / "step-summary.md")))
    summary.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    import os
    sys.exit(main())
