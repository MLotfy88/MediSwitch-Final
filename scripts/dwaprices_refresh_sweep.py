#!/usr/bin/env python3
"""Refresh sweep: re-check existing meds.csv rows against the live site.

The rotating med.php table only exposes ~10 rows per refresh, so price waves
across the ~27k-drug catalog must be caught by re-fetching every existing ID
systematically. Each run takes the batch of IDs that were checked longest ago
(never-checked first), fetches med.php?id=<ID>, and lets ProductionApplier
decide: a different live price becomes old_price + today's last_price_update;
matching prices are recorded as verified-current.

Per-ID "last checked" dates are checkpointed (committed to git) so the sweep
rotates through the whole catalog and resumes safely after any stop.
"""

from __future__ import annotations

import argparse
import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dwaprices_apply import ProductionApplier, sync_rows_to_d1
from dwaprices_common import (
    append_jsonl,
    load_meds_csv,
    read_json,
    utc_now_iso,
    write_json_atomic,
)
from dwaprices_gap_backfill import (
    fetch_one,
    d1_total,
    verify_csv_roundtrip,
    verify_d1_roundtrip,
    verify_sqlite_roundtrip,
)

ROOT = Path(__file__).resolve().parents[1]
STATE_DIR = ROOT / "reports" / "dwaprices" / "backfill"
DEFAULT_STATE = STATE_DIR / "refresh_state.json"
DEFAULT_HISTORY = STATE_DIR / "refresh_history.json"
DEFAULT_REPORT = STATE_DIR / "last_sweep_report.md"
DEFAULT_SUMMARY = STATE_DIR / "last_sweep_summary.json"
RAW_HISTORY = ROOT / "reports" / "dwaprices" / "refresh_raw_history.jsonl"
RUN_HISTORY_LIMIT = 500


def today_utc() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def load_checked_index(state: dict[str, Any]) -> dict[str, str]:
    """Flatten date buckets into {id: last_checked_date}."""
    index: dict[str, str] = {}
    for date, ids in (state.get("checked") or {}).items():
        for source_id in ids:
            index[str(source_id)] = date
    return index


def select_candidates(
    local_ids: list[str], checked_index: dict[str, str], limit: int
) -> list[str]:
    """Oldest last-checked first (never-checked first), then ascending ID."""
    def sort_key(source_id: str) -> tuple[str, int]:
        return (checked_index.get(source_id, ""), int(source_id))

    ordered = sorted(local_ids, key=sort_key)
    return ordered[: max(0, limit)]


def record_checked(state: dict[str, Any], checked_index: dict[str, str], ids: list[str]) -> None:
    day = today_utc()
    buckets = state.setdefault("checked", {})
    for source_id in ids:
        previous = checked_index.get(source_id)
        if previous and previous in buckets and source_id in buckets[previous]:
            buckets[previous].remove(source_id)
            if not buckets[previous]:
                del buckets[previous]
        buckets.setdefault(day, []).append(source_id)
        checked_index[source_id] = day


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--max", type=int, default=200, help="0 means all local IDs")
    parser.add_argument("--batch-size", type=int, default=50)
    parser.add_argument("--delay", type=float, default=2.0)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--sync-sqlite", action="store_true")
    parser.add_argument("--core-db", type=Path,
                        default=ROOT / "assets" / "database" / "mediswitch_core.db")
    parser.add_argument("--full-db", type=Path,
                        default=ROOT / "assets" / "database" / "mediswitch.db")
    parser.add_argument("--d1", action="store_true")
    parser.add_argument("--require-d1", action="store_true")
    parser.add_argument("--state", type=Path, default=DEFAULT_STATE)
    parser.add_argument("--history", type=Path, default=DEFAULT_HISTORY)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--summary", type=Path, default=DEFAULT_SUMMARY)
    parser.add_argument("--raw-history", type=Path, default=RAW_HISTORY)
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")

    rows = load_meds_csv(args.meds)
    local_ids = [str(row["id"]) for row in rows if str(row["id"]).isdigit()]

    state = read_json(args.state, {"schema": 1, "checked": {}})
    state.setdefault("checked", {})
    checked_index = load_checked_index(state)

    selected = select_candidates(local_ids, checked_index, args.max if args.max > 0 else len(local_ids))
    oldest_checked = min((checked_index.get(i, "") for i in local_ids), default="")
    coverage_pct = round(100 * len(checked_index) / max(1, len(local_ids)), 1)

    summary: dict[str, Any] = {
        "started_at": utc_now_iso(),
        "mode": "production" if args.apply else "dry_run_no_app_data_writes",
        "local_ids": len(local_ids),
        "selected_total": len(selected),
        "oldest_checked_date": oldest_checked or "never",
        "checked_coverage_pct": coverage_pct,
        "fetched": 0,
        "failed": 0,
        "not_found": 0,
        "price_changed": 0,
        "inserted": 0,
        "updated": 0,
        "unchanged": 0,
        "failures": [],
        "details": [],
    }

    applier = (
        ProductionApplier(
            args.meds,
            sqlite_paths=[args.core_db, args.full_db] if args.sync_sqlite else [],
        )
        if args.apply
        else None
    )

    from dwaprices_common import DwapricesHttpClient

    client = DwapricesHttpClient(delay_seconds=args.delay)

    all_records: list[dict[str, Any]] = []
    all_changed: list[str] = []
    processed_ids: list[str] = []

    for batch_start in range(0, len(selected), args.batch_size):
        batch = selected[batch_start : batch_start + args.batch_size]
        batch_records: list[dict[str, Any]] = []
        for source_id in batch:
            record, kind, detail = fetch_one(client, source_id)
            if kind == "ok" and record is not None:
                batch_records.append(record)
                append_jsonl(
                    args.raw_history,
                    {"status": "fetched", "captured_at": utc_now_iso(), "drug_record": record},
                )
            elif kind == "not_found":
                summary["not_found"] += 1
            else:
                summary["failed"] += 1
                summary["failures"].append({"id": source_id, "reason": detail})
                append_jsonl(
                    args.raw_history,
                    {"status": "fetch_failed", "captured_at": utc_now_iso(),
                     "id": source_id, "kind": kind, "error": detail},
                )

        summary["fetched"] += len(batch_records)
        all_records.extend(batch_records)
        processed_ids.extend(str(record["id"]) for record in batch_records)

        if applier is not None and batch_records:
            result = applier.apply_records(batch_records)
            summary["inserted"] += result["inserted"]
            summary["updated"] += result["updated"]
            summary["unchanged"] += result["unchanged"]
            summary["price_changed"] += result["inserted"] + result["updated"]
            summary["details"].extend(result["details"])
            all_changed.extend(result["changed_ids"])
            print(
                f"Batch {batch_start + 1}-{batch_start + len(batch)}: "
                f"changed={result['inserted'] + result['updated']} "
                f"unchanged={result['unchanged']} failed={summary['failed']}"
            )

        # Checkpoint continuously; a crash never loses sweep progress.
        record_checked(state, checked_index, [str(record["id"]) for record in batch_records])
        state["updated_at"] = utc_now_iso()
        write_json_atomic(args.state, state)
        summary["finished_at"] = utc_now_iso()
        write_json_atomic(args.summary, summary)

    sqlite_report: list[dict[str, Any]] = []
    d1_report: dict[str, Any] = {"status": "skipped"}
    if applier is not None:
        if all_changed or args.sync_sqlite:
            sqlite_report = applier.sync_sqlite()
        if args.d1:
            d1_report = sync_rows_to_d1(
                applier.changed_rows(all_changed), required=args.require_d1
            )

    expected_by_id = {str(record["id"]): record for record in all_records}
    if args.apply:
        csv_verify = verify_csv_roundtrip(args.meds, expected_by_id)
        sqlite_verify = verify_sqlite_roundtrip([args.core_db], expected_by_id)
        d1_verify = (
            verify_d1_roundtrip(expected_by_id)
            if args.d1
            else {"status": "skipped", "checked": 0}
        )
    else:
        csv_verify = {"status": "skipped_dry_run", "checked": 0}
        sqlite_verify = [{"database": "dry_run", "status": "skipped_dry_run"}]
        d1_verify = {"status": "skipped_dry_run", "checked": 0}

    csv_rows = len(load_meds_csv(args.meds))
    d1_rows = d1_total() if (args.apply and args.d1) else None

    summary.update(
        {
            "finished_at": utc_now_iso(),
            "csv_rows": csv_rows,
            "d1_rows": d1_rows,
            "d1_sync": d1_report,
            "sqlite": sqlite_report,
            "csv_verify_status": csv_verify.get("status"),
            "csv_verify_checked": csv_verify.get("checked", 0),
            "d1_verify_status": d1_verify.get("status"),
            "d1_verify_checked": d1_verify.get("checked", 0),
        }
    )

    # Run history (always) — Excel is owned by the gap backfill script.
    run_history = read_json(args.history, [])
    run_history = run_history if isinstance(run_history, list) else []
    run_history.append(
        {
            "finished_at_utc": summary["finished_at"],
            "selected": summary["selected_total"],
            "fetched": summary["fetched"],
            "failed": summary["failed"],
            "not_found": summary["not_found"],
            "price_changed": summary["price_changed"],
            "unchanged": summary["unchanged"],
            "csv_rows": csv_rows,
            "d1_rows": d1_rows,
            "csv_verify": csv_verify.get("status"),
            "d1_verify": d1_verify.get("status"),
        }
    )
    write_json_atomic(args.history, run_history[-RUN_HISTORY_LIMIT:])

    state["runs"] = int(state.get("runs", 0)) + 1
    state["total_checked"] = int(state.get("total_checked", 0)) + summary["fetched"]
    state["updated_at"] = utc_now_iso()
    write_json_atomic(args.state, state)
    write_json_atomic(args.summary, summary)
    write_report(args.report, summary)

    for key in (
        "local_ids",
        "selected_total",
        "fetched",
        "failed",
        "not_found",
        "price_changed",
        "unchanged",
        "oldest_checked_date",
        "checked_coverage_pct",
        "csv_rows",
        "d1_rows",
        "csv_verify_status",
        "d1_verify_status",
    ):
        print(f"{key}: {summary.get(key)}")
    print(f"State: {args.state}")
    print(f"Report: {args.report}")

    if summary["selected_total"] > 0 and summary["fetched"] == 0 and summary["not_found"] == 0:
        print("ERROR: every sweep fetch failed (possible blocking or outage).")
        return 2
    return 0


def write_report(path: Path, summary: dict[str, Any]) -> None:
    details = summary.get("details") or []
    failures = summary.get("failures") or []
    lines = [
        f"## Refresh Sweep Report — {summary.get('finished_at', utc_now_iso())}",
        "",
        f"- **Re-checked IDs:** {summary.get('fetched', 0)} of {summary.get('selected_total', 0)} selected",
        f"- **Price/metadata changes applied:** {summary.get('price_changed', 0)}",
        f"- **Verified unchanged (current):** {summary.get('unchanged', 0)}",
        f"- **Failed (retry next rotation):** {summary.get('failed', 0)}",
        f"- **Not found 404:** {summary.get('not_found', 0)}",
        f"- **Oldest unchecked/checked date:** {summary.get('oldest_checked_date', 'N/A')}",
        f"- **Catalog checked coverage:** {summary.get('checked_coverage_pct', 0)}%",
        f"- **CSV rows:** {summary.get('csv_rows', 'N/A')} | **D1:** {summary.get('d1_rows', 'N/A')}",
        f"- **CSV round-trip verify:** `{summary.get('csv_verify_status', 'N/A')}` "
        f"({summary.get('csv_verify_checked', 0)} rows)",
        f"- **D1 round-trip verify:** `{summary.get('d1_verify_status', 'N/A')}` "
        f"({summary.get('d1_verify_checked', 0)} rows)",
    ]
    if failures:
        lines.extend(["", "### Failed IDs (auto-retried next run)", ""])
        lines.append("| ID | Reason |")
        lines.append("|---:|---|")
        for item in failures[:20]:
            lines.append(f"| {item.get('id', '')} | `{item.get('reason', '')}` |")
    if details:
        sample = details[:15]
        lines.extend(
            [
                "",
                f"### Changed medicines this run ({len(sample)} of {len(details)})",
                "",
                "| Status | ID | Name | Price before | Price after | Old price | Last update |",
                "|---|---:|---|---:|---:|---:|---|",
            ]
        )
        for item in sample:
            name = (
                str(item.get("trade_name", "")).replace("|", "\\|")
                + " / "
                + str(item.get("arabic_name", "")).replace("|", "\\|")
            ).strip(" /")
            lines.append(
                "| {status} | {id} | {name} | {pb} | {pa} | {op} | {lu} |".format(
                    status=item.get("status", ""),
                    id=item.get("id", ""),
                    name=name[:80],
                    pb=item.get("previous_price", ""),
                    pa=item.get("new_price", ""),
                    op=item.get("new_old_price", ""),
                    lu=item.get("new_last_price_update", ""),
                )
            )
        if len(details) > 15:
            lines.extend(["", "<details><summary>All changes</summary>", ""])
            lines.append("| Status | ID | Name | Price before | Price after |")
            lines.append("|---|---:|---|---:|---:|")
            for item in details:
                name = str(item.get("trade_name", "")).replace("|", "\\|")[:70]
                lines.append(
                    f"| {item.get('status', '')} | {item.get('id', '')} | {name} | "
                    f"{item.get('previous_price', '')} | {item.get('new_price', '')} |"
                )
            lines.append("")
            lines.append("</details>")
    else:
        lines.extend(["", "No price changes detected in this sweep batch."])

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    raise SystemExit(main())
