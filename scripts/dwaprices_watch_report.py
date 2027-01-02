#!/usr/bin/env python3
"""dwaprices_watch_report.py — THE unified merged report for price-watch.

Merges every artifact of one price-watch cycle into a single report:
  feed-*.json           -> new registrations + feed price mismatches
  snapshot-*.json       -> full-name sweep records (price changes, dates)
  sweep-shard-*.json    -> per-shard stats (coverage, requests)
  aaawatch-perid-*.json -> per-id cancelled-record outcomes (revivals)
  aaawatch-shard-*.json -> aaa stats

Produces artifacts/watch-final-report.json with the consolidated APPLY QUEUE
(what the apply step must write, per id) and a GitHub step summary.

Tolerates missing sections: light cycles carry only the feed.
"""
from __future__ import annotations

import csv
import glob
import json
import os
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAIRO = None
try:
    from zoneinfo import ZoneInfo
    CAIRO = ZoneInfo("Africa/Cairo")
except Exception:
    CAIRO = None


def load(pattern, base):
    out = []
    for f in sorted(glob.glob(str(Path(base) / pattern))):
        try:
            out.append(json.load(open(f, encoding="utf-8")))
        except Exception:
            pass
    return out


def main() -> int:
    base = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "reports" / "watch"

    # ---------------- meds.csv (visible + cancelled) -------------------------
    meds = {}
    cancelled_n = 0
    with (ROOT / "assets" / "meds.csv").open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            name = (row.get("trade_name") or "").strip()
            low = name.lower()
            is_c = low.startswith("aaa-") or name == "متابعة تحديثات اسعار الادوية يوميا"
            if is_c:
                cancelled_n += 1
            meds[str(row["id"])] = {
                "name": name, "price": row.get("price") or "",
                "old_price": row.get("old_price") or "",
                "last_price_update": row.get("last_price_update") or "",
                "cancelled": is_c,
            }
    visible_ids = {rid for rid, m in meds.items() if not m["cancelled"]}

    # ---------------- feed ----------------------------------------------------
    feed = load("feed-*.json", base)
    feed_rows = feed[-1] if feed else {}
    new_regs = feed_rows.get("new_drugs", [])
    feed_mismatch = [m for f in feed for m in f.get("price_mismatch_vs_local", [])]

    # ---------------- sweep ---------------------------------------------------
    snaps = load("snapshot-*.json", base)
    records: dict = {}
    for s in snaps:
        records.update(s)
    shard_stats = load("sweep-shard-*.json", base)
    requests_total = sum(s.get("requests_total") or 0 for s in shard_stats)

    price_changes = []
    polluted = 0
    for rid, r in records.items():
        m = meds.get(rid)
        if not m or m["cancelled"]:
            continue
        pd_ = r.get("price_date") or ""
        if pd_ and pd_ != m["last_price_update"]:
            polluted += 1
        if r.get("price_changed_vs_local") and r.get("price") not in (None, ""):
            price_changes.append({
                "id": rid, "name": r.get("name") or m["name"],
                "old": m["price"], "new": r.get("price"),
                "old_old": m["old_price"], "new_old": r.get("oldprice"),
                "date": pd_,
                "matched_via": r.get("matched_via"),
            })
    price_changes.sort(key=lambda c: -abs(float(c["new"] or 0) - float(c["old"] or 0)))

    # ---------------- aaa watch ----------------------------------------------
    aaa_shards = load("aaawatch-shard-*.json", base)
    per_id: dict = {}
    for p in load("aaawatch-perid-*.json", base):
        per_id.update(p)
    revivals_api = []
    for a in aaa_shards:
        revivals_api += a.get("revivals", [])
    revival_ids = {str(r["id"]) for r in revivals_api}
    # feed-detected revivals: feed mismatch ids whose local record is cancelled
    for m in feed_mismatch:
        rid = str(m["id"])
        if rid in meds and meds[rid]["cancelled"] and rid not in revival_ids:
            revival_ids.add(rid)

    # ---------------- consolidated apply queue --------------------------------
    apply_queue = []
    for r in price_changes:
        if r["id"] in revival_ids:
            continue  # revivals replace the whole record
        apply_queue.append({"action": "update-price", **r})
    for r in revivals_api:
        apply_queue.append({
            "action": "revive", "id": r["id"],
            "name": r.get("api_name"), "price": r.get("api_price"),
            "old_price": r.get("api_oldprice"), "date": r.get("price_date"),
        })
    for nd in new_regs:
        apply_queue.append({
            "action": "add", "id": nd.get("id"), "name": nd.get("name_en"),
            "price": nd.get("price"), "page": nd.get("page"),
        })
    # feed-detected revivals (ids still cancelled locally but priced in the feed)
    for m in feed_mismatch:
        rid = str(m["id"])
        if rid in meds and meds[rid]["cancelled"]:
            apply_queue.append({
                "action": "revive", "id": rid,
                "name": m.get("feed_price") and (meds[rid]["name"] or ""),
                "price": m.get("feed_price"),
                "source": "feed",
            })

    dist = Counter((r.get("price_date") or "unknown")[:7] for r in records.values())
    report = {
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "mode": "report-only",
        "cycle_type": "full" if records or revivals_api else "light",
        "coverage": {
            "swept": len(records), "visible": len(visible_ids),
            "pct": round(len(set(records) & visible_ids) / max(len(visible_ids), 1) * 100, 2),
            "cancelled_skipped": cancelled_n,
            "requests_total": requests_total,
        },
        "price_changes_count": len(price_changes),
        "price_changes_top": price_changes[:60],
        "polluted_dates": polluted,
        "new_registrations_count": len(new_regs),
        "new_registrations": new_regs,
        "revivals_count": len(revival_ids),
        "revivals": [r for r in revivals_api if str(r["id"]) in revival_ids],
        "feed_mismatch_count": len(feed_mismatch),
        "feed_mismatch": feed_mismatch,
        "price_date_by_month": dict(sorted(dist.items(), reverse=True)[:12]),
        "apply_queue": apply_queue,
        "apply_queue_count": len(apply_queue),
    }

    out = base / "watch-final-report.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")

    lines = [
        "## Price Watch — unified cycle report (report-only)",
        f"- coverage: **{report['coverage']['swept']}** / {len(visible_ids)} visible "
        f"({report['coverage']['pct']}%) — cancelled skipped: {cancelled_n}",
        f"- requests: {report['coverage']['requests_total']}",
        f"- **price changes: {len(price_changes)}**",
        f"- new registrations: {len(new_regs)}",
        f"- revivals (filled Aaa slots): **{len(revival_ids)}**",
        f"- polluted last_price_update dates: **{polluted}**",
        f"- **apply queue: {len(apply_queue)} record action(s)**",
        "",
        "### Top price changes",
        "| id | name | old | new | date |",
        "|---|---|---|---|---|",
    ]
    for c in price_changes[:40]:
        lines.append(f"| {c['id']} | {c['name'][:38]} | {c['old']} | {c['new']} | {c['date']} |")
    if new_regs:
        lines += ["", "### New registrations", ""]
        for nd in new_regs[:30]:
            lines.append(f"- id {nd.get('id')}: {nd.get('name_en')} — {nd.get('price')} EGP")
    summary = Path(os.environ.get("GITHUB_STEP_SUMMARY", str(base / "step-summary.md")))
    summary.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))
    print(f"\nfinal report: {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
