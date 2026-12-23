#!/usr/bin/env python3
"""Incremental public DwaPrices monitor with dry-run and production modes.

Every source record is eligible for ingestion, including incomplete or test rows.
Filtering belongs to the application. Production mode is opt-in with --apply.
"""

from __future__ import annotations

import argparse
import time
from pathlib import Path
from typing import Any

from dwaprices_apply import ProductionApplier, sync_rows_to_d1
from dwaprices_web_cache import push_web_cache
from dwaprices_common import (
    LATEST_FEED_URL,
    DwapricesHttpClient,
    append_jsonl,
    feed_signature,
    parse_drug_page,
    parse_latest_feed,
    read_json,
    same_number,
    utc_now_iso,
    write_json_atomic,
)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DIR = ROOT / "reports" / "dwaprices" / "public_sync"
DEFAULT_REPORT_PATH = ROOT / "changes_report.txt"


def initial_state() -> dict[str, Any]:
    return {"seen": {}, "quiet_iterations": 0}


def write_changes_report(path: Path, stats: dict[str, Any]) -> None:
    """Write a human-readable Markdown report consumed by GitHub Actions."""
    apply_report = stats.get("apply") or {}
    details = apply_report.get("details") or []
    d1 = apply_report.get("d1") or {}
    sqlite = apply_report.get("sqlite") or []
    lines = [
        "## MediSwitch Drug Update Report",
        "",
        f"- **Run time:** {stats.get('finished_at') or utc_now_iso()}",
        f"- **Mode:** `{stats.get('mode')}`",
        f"- **Latest-table rows:** {stats.get('feed_records', 0)}",
        f"- **Changed rows in table:** {stats.get('changed_records', 0)}",
        f"- **Fetched detail pages:** {stats.get('processed_records', 0)}",
        f"- **Failed pages:** {stats.get('failed_records', 0)}",
        f"- **Records before:** {apply_report.get('before_count', 'N/A')}",
        f"- **New records:** {apply_report.get('inserted', 0)}",
        f"- **Updated records:** {apply_report.get('updated', 0)} "
        f"(real price changes: {apply_report.get('updated_price', 0)} | "
        f"metadata enrichment only: {apply_report.get('updated_metadata', 0)})",
        f"- **Unchanged source records:** {apply_report.get('unchanged', 0)}",
        f"- **Records after:** {apply_report.get('after_count', 'N/A')}",
        f"- **CSV/SQLite/D1 pipeline:** `{apply_report.get('status')}`",
    ]
    if sqlite:
        lines.append("- **SQLite:** " + ", ".join(
            f"`{Path(item.get('database', '')).name}={item.get('drugs', 'N/A')}`"
            for item in sqlite
        ))
    if d1:
        lines.append(
            f"- **D1 sync:** `{d1.get('status')}` "
            f"(records={d1.get('records', 0)}, batches={d1.get('batches', 0)})"
        )
    if stats.get("failed"):
        lines.append("")
        lines.append("### Failed pages")
        lines.append("")
        lines.append("| ID | Error |")
        lines.append("|---:|---|")
        for item in stats["failed"]:
            lines.append(f"| {item.get('id', '')} | `{item.get('error', '')}` |")

    if details:
        lines.extend(
            [
                "",
                "### New and updated medicines",
                "",
                "| Status | ID | Name | Local old price | New price | "
                "Local old previous price | New old price | Last update |",
                "|---|---:|---|---:|---:|---:|---:|---|",
            ]
        )
        for item in details:
            lines.append(
                "| {status} | {id} | {name} | {previous_price} | {new_price} | "
                "{previous_old_price} | {new_old_price} | {last_update} |".format(
                    status=item.get("status", ""),
                    id=item.get("id", ""),
                    name=(
                        str(item.get("trade_name", "")).replace("|", "\\|")
                        + " / "
                        + str(item.get("arabic_name", "")).replace("|", "\\|")
                    ).strip(" /"),
                    previous_price=item.get("previous_price", ""),
                    new_price=item.get("new_price", ""),
                    previous_old_price=item.get("previous_old_price", ""),
                    new_old_price=item.get("new_old_price", ""),
                    last_update=item.get("new_last_price_update", ""),
                )
            )
    else:
        lines.extend(["", "No new or updated medicine records in this run."])

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def run_iteration(
    client: DwapricesHttpClient,
    state: dict[str, Any],
    history_path: Path,
    max_details: int,
    applier: ProductionApplier | None = None,
    sync_sqlite: bool = False,
    sync_d1: bool = False,
    require_d1: bool = False,
) -> dict[str, Any]:
    started_at = utc_now_iso()
    response = client.get(LATEST_FEED_URL)
    feed = parse_latest_feed(response.text)
    seen = state.setdefault("seen", {})

    changed: list[dict[str, Any]] = []
    for feed_record in feed:
        signature = feed_signature(feed_record)
        signature_changed = seen.get(feed_record["id"], {}).get("signature") != signature
        # The public table rotates, so signature alone is not enough. If the table
        # price differs from our current local price, always repair that record.
        local_price_changed = False
        if applier is not None:
            local_price = applier.index.get(feed_record["id"], {}).get("price")
            feed_price = feed_record.get("price")
            local_price_changed = (
                feed_price is not None
                and not same_number(feed_price, local_price)
            )
        if signature_changed or local_price_changed:
            changed.append(feed_record)

    pending = list(changed)
    to_fetch = pending[:max_details]
    verified: list[tuple[dict[str, Any], dict[str, Any]]] = []
    failed: list[dict[str, Any]] = []

    for feed_record in to_fetch:
        source_id = feed_record["id"]
        try:
            detail_response = client.get(feed_record["url"])
            drug_record = parse_drug_page(detail_response.text, source_id)
            feed_price = feed_record.get("price")
            page_price = drug_record.get("price")
            if feed_price is not None and page_price is not None and not same_number(
                feed_price, page_price
            ):
                raise ValueError(
                    f"Price mismatch between latest table ({feed_price}) "
                    f"and medicine page ({page_price})"
                )
            verified.append((feed_record, drug_record))
        except Exception as error:
            failure = {
                "status": "fetch_failed",
                "captured_at": utc_now_iso(),
                "feed_record": feed_record,
                "error": str(error),
            }
            append_jsonl(history_path, failure)
            failed.append({**feed_record, "error": str(error)})

    apply_report: dict[str, Any] = {"status": "dry_run"}
    if applier is not None and verified:
        # Apply atomically before marking any row as successfully seen.
        apply_report = applier.apply_records([record for _, record in verified])
        if sync_sqlite:
            apply_report["sqlite"] = applier.sync_sqlite(apply_report["changed_ids"])
        if sync_d1:
            changed_rows = applier.changed_rows(apply_report["changed_ids"])
            try:
                apply_report["d1"] = sync_rows_to_d1(changed_rows, required=require_d1)
            except Exception as error:
                if require_d1:
                    raise
                # D1 quota/outage must not crash the run: CSV and SQLite are
                # already updated, and the reconcile safety-net heals D1 later.
                apply_report["d1"] = {
                    "status": "error",
                    "error": str(error)[:500],
                    "batches": 0,
                    "records": 0,
                }
                print(f"WARN: D1 sync failed ({error}); CSV/SQLite already updated")
            if (apply_report.get("d1") or {}).get("status") in ("synced", "no_changes"):
                # Keep the single-row home cache fresh so the web worker never
                # has to scan the drugs table (1 row write, best-effort).
                apply_report["web_cache"] = push_web_cache(applier.rows)
        apply_report["status"] = "applied"
    elif applier is not None:
        apply_report = {
            "status": "no_verified_records",
            "before_count": len(applier.index),
            "after_count": len(applier.index),
            "inserted": 0,
            "updated": 0,
            "updated_price": 0,
            "updated_metadata": 0,
            "unchanged": 0,
            "changed_ids": [],
            "details": [],
        }

    processed: list[dict[str, Any]] = []
    for feed_record, drug_record in verified:
        append_jsonl(
            history_path,
            {
                "status": "applied" if applier is not None else "ingested_dry_run",
                "captured_at": utc_now_iso(),
                "feed_record": feed_record,
                "drug_record": drug_record,
            },
        )
        seen[feed_record["id"]] = {
            "signature": feed_signature(feed_record),
            "last_seen": utc_now_iso(),
            "content_sha256": drug_record["content_sha256"],
        }
        processed.append(feed_record)

    processed_ids = {record["id"] for record in processed}
    remaining = [record for record in pending if record["id"] not in processed_ids]
    state["quiet_iterations"] = state.get("quiet_iterations", 0) + 1 if not changed else 0
    state["last_feed_at"] = utc_now_iso()
    state["last_feed_ids"] = [record["id"] for record in feed]

    return {
        "started_at": started_at,
        "finished_at": utc_now_iso(),
        "feed_records": len(feed),
        "changed_records": len(changed),
        "processed_records": len(processed),
        "failed_records": len(failed),
        "pending_records": len(remaining),
        "quiet_iterations": state["quiet_iterations"],
        "pending_ids": [record["id"] for record in remaining],
        "failed": failed,
        "processed_ids": [record["id"] for record in processed],
        "mode": "production" if applier is not None else "dry_run_no_app_data_writes",
        "apply": apply_report,
    }


def next_interval(
    stats: dict[str, Any],
    base: int,
    surge: int,
    idle: int,
    threshold: int,
    quiet_after: int,
) -> int:
    if stats["changed_records"] >= threshold:
        return surge
    if stats["quiet_iterations"] >= quiet_after:
        return idle
    return base


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iterations", type=int, default=1, help="0 means continuous")
    parser.add_argument("--base-interval", type=int, default=300, help="Normal seconds")
    parser.add_argument("--surge-interval", type=int, default=60, help="Repricing-wave seconds")
    parser.add_argument("--idle-interval", type=int, default=900, help="Quiet seconds")
    parser.add_argument("--surge-threshold", type=int, default=8)
    parser.add_argument("--quiet-after", type=int, default=3)
    parser.add_argument("--detail-delay", type=float, default=3.0)
    parser.add_argument("--max-details", type=int, default=10)
    parser.add_argument("--state", type=Path, default=DEFAULT_DIR / "state.json")
    parser.add_argument("--history", type=Path, default=DEFAULT_DIR / "history.jsonl")
    parser.add_argument(
        "--report",
        type=Path,
        default=DEFAULT_REPORT_PATH,
        help="Human-readable Markdown report path",
    )
    parser.add_argument("--reset-state", action="store_true")
    parser.add_argument("--apply", action="store_true", help="Upsert verified records into meds.csv")
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--sync-sqlite", action="store_true", help="Mirror meds.csv into bundled SQLite DBs")
    parser.add_argument("--core-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch_core.db")
    parser.add_argument("--full-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch.db")
    parser.add_argument("--d1", action="store_true", help="Also upsert changed rows to Cloudflare D1")
    parser.add_argument("--require-d1", action="store_true", help="Fail if D1 credentials/sync are unavailable")
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")

    if args.reset_state and args.state.exists():
        args.state.unlink()
    state = read_json(args.state, initial_state())
    state.setdefault("seen", {})
    state.setdefault("quiet_iterations", 0)
    client = DwapricesHttpClient(delay_seconds=args.detail_delay)
    applier = (
        ProductionApplier(
            args.meds,
            sqlite_paths=[args.core_db, args.full_db] if args.sync_sqlite else [],
        )
        if args.apply
        else None
    )

    iteration = 0
    try:
        while args.iterations == 0 or iteration < args.iterations:
            iteration += 1
            print(f"\n=== Iteration {iteration}: {utc_now_iso()} ===")
            try:
                stats = run_iteration(
                    client,
                    state,
                    args.history,
                    args.max_details,
                    applier=applier,
                    sync_sqlite=args.sync_sqlite,
                    sync_d1=args.d1,
                    require_d1=args.require_d1,
                )
            except Exception as error:
                append_jsonl(
                    args.history,
                    {
                        "status": "feed_or_apply_failed",
                        "captured_at": utc_now_iso(),
                        "error": str(error),
                    },
                )
                if args.iterations == 0:
                    stats = {"changed_records": 0, "quiet_iterations": 0, "pending_records": 0}
                    print(f"Feed/apply failed; will retry: {error}")
                else:
                    raise

            write_json_atomic(args.state, state)
            write_json_atomic(args.state.with_name("latest_iteration.json"), stats)
            write_changes_report(args.report, stats)
            for key, value in stats.items():
                if key != "failed":
                    print(f"{key}: {value}")

            if args.iterations != 0 and iteration >= args.iterations:
                break
            wait_seconds = next_interval(
                stats,
                args.base_interval,
                args.surge_interval,
                args.idle_interval,
                args.surge_threshold,
                args.quiet_after,
            )
            print(f"Next check in: {wait_seconds}s")
            time.sleep(max(0, wait_seconds))
    except KeyboardInterrupt:
        write_json_atomic(args.state, state)
        print("\nStopped safely; checkpoint saved.")

    print(f"State: {args.state}")
    print(f"History: {args.history}")
    if applier is None:
        print("No changes were made to meds.csv, SQLite, or D1.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
