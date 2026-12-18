#!/usr/bin/env python3
"""Verify explicit public DwaPrices IDs and optionally apply them everywhere."""

from __future__ import annotations

import argparse
from pathlib import Path

from dwaprices_apply import ProductionApplier, sync_rows_to_d1
from dwaprices_common import DwapricesHttpClient, parse_drug_page, write_json_atomic

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="+", help="One or more public med.php IDs")
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--delay", type=float, default=3.0)
    parser.add_argument("--output", type=Path, default=ROOT / "reports" / "dwaprices" / "verify_ids.json")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--sync-sqlite", action="store_true")
    parser.add_argument("--core-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch_core.db")
    parser.add_argument("--full-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch.db")
    parser.add_argument("--d1", action="store_true")
    parser.add_argument("--require-d1", action="store_true")
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")

    client = DwapricesHttpClient(delay_seconds=args.delay)
    records = []
    for source_id in dict.fromkeys(args.ids):
        response = client.get(f"https://dwaprices.com/med.php?id={source_id}")
        record = parse_drug_page(response.text, source_id)
        records.append(record)
        print(
            f"{source_id}: {record['trade_name']} | {record['arabic_name']} | "
            f"price={record['price']} old={record['old_price']}"
        )
    write_json_atomic(args.output, records)

    if args.apply:
        applier = ProductionApplier(
            args.meds,
            sqlite_paths=[args.core_db, args.full_db] if args.sync_sqlite else [],
        )
        report = applier.apply_records(records)
        if args.sync_sqlite:
            report["sqlite"] = applier.sync_sqlite()
        if args.d1:
            report["d1"] = sync_rows_to_d1(
                applier.changed_rows(report["changed_ids"]), required=args.require_d1
            )
        write_json_atomic(args.output.with_name("apply_report.json"), report)
        print(report)
    else:
        print("No changes were made to meds.csv, SQLite, or D1.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
