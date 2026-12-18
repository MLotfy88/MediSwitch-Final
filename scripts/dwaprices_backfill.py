#!/usr/bin/env python3
"""Resumable, rate-limited backfill of every local DwaPrices ID.

Prioritizes visited medicines, checkpoints every batch, and never starts a full
rewrite of interactions or dosage data. Production application is opt-in.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

from dwaprices_apply import ProductionApplier, sync_rows_to_d1
from dwaprices_common import (
    DwapricesHttpClient,
    append_jsonl,
    load_meds_csv,
    parse_drug_page,
    read_json,
    utc_now_iso,
    write_json_atomic,
)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DIR = ROOT / "reports" / "dwaprices" / "backfill"


def prioritized_rows(rows: list[dict[str, str]], priority: str) -> list[dict[str, str]]:
    def numeric_id(row: dict[str, str]) -> int:
        return int(row["id"]) if row["id"].isdigit() else 0

    if priority == "id":
        return sorted(rows, key=numeric_id)
    return sorted(
        rows,
        key=lambda row: (
            int(float(row.get("visits") or 0)),
            numeric_id(row),
        ),
        reverse=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--priority", choices=["visits", "id"], default="visits")
    parser.add_argument("--max", type=int, default=50, help="Max IDs in this run; 0 means all")
    parser.add_argument("--start-index", type=int, help="Override saved checkpoint")
    parser.add_argument("--batch-size", type=int, default=10)
    parser.add_argument("--delay", type=float, default=3.0)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--sync-sqlite", action="store_true")
    parser.add_argument("--core-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch_core.db")
    parser.add_argument("--full-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch.db")
    parser.add_argument("--d1", action="store_true")
    parser.add_argument("--require-d1", action="store_true")
    parser.add_argument("--state", type=Path, default=DEFAULT_DIR / "state.json")
    parser.add_argument("--history", type=Path, default=DEFAULT_DIR / "history.jsonl")
    parser.add_argument("--reset-state", action="store_true")
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")
    if args.reset_state and args.state.exists():
        args.state.unlink()

    rows = prioritized_rows(load_meds_csv(args.meds), args.priority)
    state = read_json(args.state, {"next_index": 0, "completed": False, "failures": {}})
    start = args.start_index if args.start_index is not None else int(state.get("next_index", 0))
    end = len(rows) if args.max == 0 else min(len(rows), start + args.max)
    if start >= len(rows):
        state["completed"] = True
        write_json_atomic(args.state, state)
        print("Backfill already completed.")
        return 0

    client = DwapricesHttpClient(delay_seconds=args.delay)
    applier = (
        ProductionApplier(
            args.meds,
            sqlite_paths=[args.core_db, args.full_db] if args.sync_sqlite else [],
        )
        if args.apply
        else None
    )
    state.setdefault("failures", {})
    totals = {"inserted": 0, "updated": 0, "unchanged": 0, "failed": 0}

    for batch_start in range(start, end, args.batch_size):
        batch_end = min(batch_start + args.batch_size, end)
        records: list[dict[str, Any]] = []
        for index in range(batch_start, batch_end):
            row = rows[index]
            source_id = row["id"]
            try:
                response = client.get(f"https://dwaprices.com/med.php?id={source_id}")
                record = parse_drug_page(response.text, source_id)
                records.append(record)
                append_jsonl(
                    args.history,
                    {"status": "fetched", "index": index, "drug_record": record},
                )
                state["failures"].pop(source_id, None)
            except Exception as error:
                state["failures"][source_id] = {"index": index, "error": str(error)}
                totals["failed"] += 1
                append_jsonl(
                    args.history,
                    {"status": "fetch_failed", "index": index, "id": source_id, "error": str(error)},
                )

        if applier is not None and records:
            result = applier.apply_records(records)
            if args.sync_sqlite:
                result["sqlite"] = applier.sync_sqlite()
            if args.d1:
                result["d1"] = sync_rows_to_d1(
                    applier.changed_rows(result["changed_ids"]),
                    required=args.require_d1,
                )
            for key in ("inserted", "updated", "unchanged"):
                totals[key] += result[key]
            print(f"Apply {batch_start + 1}-{batch_end}: {result}")

        state["next_index"] = batch_end
        state["completed"] = batch_end >= len(rows)
        state["last_run_at"] = utc_now_iso()
        state["priority"] = args.priority
        write_json_atomic(args.state, state)
        print(
            f"Checkpoint {batch_end}/{len(rows)}; fetched={len(records)}; "
            f"failed_total={totals['failed']}"
        )

    write_json_atomic(args.state.with_name("latest_run.json"), totals)
    print(f"Totals: {totals}")
    print(f"State: {args.state}")
    if applier is None:
        print("No changes were made to meds.csv, SQLite, or D1.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
