#!/usr/bin/env python3
"""Backfill every public DwaPrices ID missing from local meds.csv.

This intentionally ingests incomplete and test records too; application filtering
happens later. Processing newest IDs first makes recently added medicines appear
sooner. A dry run is the default; production writes are opt-in.
"""

from __future__ import annotations

import argparse
import re
from pathlib import Path
from typing import Any

from dwaprices_apply import ProductionApplier, sync_rows_to_d1
from dwaprices_common import (
    BASE_URL,
    DwapricesHttpClient,
    append_jsonl,
    load_meds_csv,
    parse_drug_page,
    utc_now_iso,
    write_json_atomic,
)

ROOT = Path(__file__).resolve().parents[1]
SITEMAP_URL = f"{BASE_URL}/sitemap.php"


def sitemap_ids(client: DwapricesHttpClient, url: str) -> list[int]:
    response = client.get(url)
    return sorted(
        {int(value) for value in re.findall(r"med\.php\?id=(\d+)", response.text)},
        reverse=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--sitemap-url", default=SITEMAP_URL)
    parser.add_argument("--max", type=int, default=20, help="0 means all missing IDs")
    parser.add_argument("--start-offset", type=int, default=0)
    parser.add_argument("--batch-size", type=int, default=20)
    parser.add_argument("--delay", type=float, default=2.0)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--sync-sqlite", action="store_true")
    parser.add_argument("--core-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch_core.db")
    parser.add_argument("--full-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch.db")
    parser.add_argument("--d1", action="store_true")
    parser.add_argument("--require-d1", action="store_true")
    parser.add_argument("--history", type=Path, default=ROOT / "reports" / "dwaprices" / "missing_backfill.jsonl")
    parser.add_argument("--output", type=Path, default=ROOT / "reports" / "dwaprices" / "missing_backfill.json")
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")

    client = DwapricesHttpClient(delay_seconds=args.delay)
    site_ids = sitemap_ids(client, args.sitemap_url)
    local_rows = load_meds_csv(args.meds)
    local_ids = {str(row["id"]) for row in local_rows if str(row["id"]).isdigit()}

    missing = [str(source_id) for source_id in site_ids if str(source_id) not in local_ids]
    selected = missing[args.start_offset :]
    if args.max > 0:
        selected = selected[: args.max]

    summary: dict[str, Any] = {
        "started_at": utc_now_iso(),
        "mode": "production" if args.apply else "dry_run_no_app_data_writes",
        "sitemap_url": args.sitemap_url,
        "site_ids": len(site_ids),
        "local_ids": len(local_ids),
        "missing_total": len(missing),
        "selected_total": len(selected),
        "start_offset": args.start_offset,
        "selected_ids": selected,
        "fetched": 0,
        "failed": 0,
        "apply": {
            "status": "dry_run",
            "inserted": 0,
            "updated": 0,
            "unchanged": 0,
            "changed_ids": [],
        },
    }

    applier = (
        ProductionApplier(
            args.meds,
            sqlite_paths=[args.core_db, args.full_db] if args.sync_sqlite else [],
        )
        if args.apply
        else None
    )

    for batch_start in range(0, len(selected), args.batch_size):
        batch = selected[batch_start : batch_start + args.batch_size]
        records: list[dict[str, Any]] = []
        failures: list[dict[str, Any]] = []

        for source_id in batch:
            try:
                url = f"{BASE_URL}/med.php?id={source_id}"
                response = client.get(url)
                record = parse_drug_page(response.text, source_id)
                records.append(record)
                append_jsonl(
                    args.history,
                    {"status": "fetched", "captured_at": utc_now_iso(), "drug_record": record},
                )
            except Exception as error:
                failures.append({"id": source_id, "error": str(error)})
                append_jsonl(
                    args.history,
                    {
                        "status": "fetch_failed",
                        "captured_at": utc_now_iso(),
                        "id": source_id,
                        "error": str(error),
                    },
                )

        summary["fetched"] += len(records)
        summary["failed"] += len(failures)
        summary["failures"] = failures

        if applier is not None and records:
            result = applier.apply_records(records)
            if args.sync_sqlite:
                result["sqlite"] = applier.sync_sqlite()
            if args.d1:
                result["d1"] = sync_rows_to_d1(
                    applier.changed_rows(result["changed_ids"]),
                    required=args.require_d1,
                )
            summary["apply"] = result
            print(
                f"Batch {batch_start + 1}-{batch_start + len(batch)}: "
                f"inserted={result['inserted']} updated={result['updated']} "
                f"failed={len(failures)}"
            )
        else:
            print(
                f"Batch {batch_start + 1}-{batch_start + len(batch)}: "
                f"fetched={len(records)} failed={len(failures)}"
            )

        summary["finished_at"] = utc_now_iso()
        write_json_atomic(args.output, summary)

    write_json_atomic(args.output, summary)
    for key in ("site_ids", "local_ids", "missing_total", "selected_total", "fetched", "failed"):
        print(f"{key}: {summary[key]}")
    print(f"Next offset suggestion: {args.start_offset + summary['fetched'] + summary['failed']}")
    print(f"Report: {args.output}")
    if applier is None:
        print("No changes were made to meds.csv, SQLite, or D1.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
