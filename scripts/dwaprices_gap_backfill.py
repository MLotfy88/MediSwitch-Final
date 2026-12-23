#!/usr/bin/env python3
"""Full-catalog updater: fetch DwaPrices IDs one by one and archive the complete
result in ONE Excel file.

- Sweep mode (default): sequential IDs --start-id -> --end-id (1..50,000 by
  default). The real catalog ends at the first repeated placeholder page
  ("متابعة تحديثات اسعار الادوية يوميا"); placeholder pages are never ingested
  and the sweep then completes.
- Periodic mode (--periodic): once the catalog end is known, cycle every real
  ID (start-id..catalog_end_id) forever, refreshing prices and metadata and
  applying only real changes to meds.csv / SQLite / D1. Unchanged re-fetches
  are not appended to the patch log.
- A committed cursor makes every run resume exactly where the previous one
  stopped; a crash loses nothing. Genuine 404 IDs are remembered and never
  re-requested; transient errors retry on later runs (3 attempts).
- Excel: one Drugs sheet with meds.csv columns minus the internal epoch
  updated_at marker; the human-readable summary uses last_price_update.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
from pathlib import Path
from typing import Any

import requests

from dwaprices_apply import (
    CSV_COLUMNS,
    ProductionApplier,
    map_record_to_csv_row,
    sync_rows_to_d1,
)
from dwaprices_common import (
    BASE_URL,
    DwapricesHttpClient,
    append_jsonl,
    is_placeholder_record,
    read_json,
    same_number,
    utc_now_iso,
    write_json_atomic,
)
from dwaprices_web_cache import push_web_cache

ROOT = Path(__file__).resolve().parents[1]
STATE_DIR = ROOT / "reports" / "dwaprices" / "backfill"
DEFAULT_STATE = STATE_DIR / "catalog_state.json"
DEFAULT_CAPTURED = STATE_DIR / "captured_records.jsonl"
DEFAULT_EXCEL = STATE_DIR / "dwaprices_full_catalog.xlsx"
DEFAULT_HISTORY = STATE_DIR / "catalog_history.json"
DEFAULT_REPORT = STATE_DIR / "last_run_report.md"
DEFAULT_SUMMARY = STATE_DIR / "last_run_summary.json"
DEFAULT_D1_PENDING = STATE_DIR / "d1_pending.json"
RAW_HISTORY = ROOT / "reports" / "dwaprices" / "gap_raw_history.jsonl"

MAX_ATTEMPTS = 3
RUN_HISTORY_LIMIT = 500
D1_VERIFY_CHUNK = 100

# The Excel archive is the human-readable summary of the catalog. It carries
# last_price_update (the real DwaPrices price-update date) and omits the
# internal epoch updated_at sync marker used only by the app/D1 pipeline.
EXCEL_COLUMNS = [column for column in CSV_COLUMNS if column != "updated_at"]


def _cycle_ids(
    start_id: int,
    catalog_end: int,
    cursor: int,
    limit: int,
    skip_ids: set[str],
) -> list[str]:
    """Return up to ``limit`` IDs cycling start_id..catalog_end from ``cursor``."""
    if limit <= 0 or catalog_end < start_id:
        return []
    span = catalog_end - start_id + 1
    position = cursor if start_id <= cursor <= catalog_end else start_id
    result: list[str] = []
    checked = 0
    while len(result) < limit and checked < span:
        source_id = str(position)
        if source_id not in skip_ids:
            result.append(source_id)
        position = position + 1 if position < catalog_end else start_id
        checked += 1
    return result


def _load_csv_rows(meds_path: Path) -> list[dict[str, Any]]:
    import csv as csv_module

    with Path(meds_path).open(encoding="utf-8-sig", newline="") as handle:
        return list(csv_module.DictReader(handle))


def fetch_one(
    client: DwapricesHttpClient, source_id: str
) -> tuple[dict[str, Any] | None, str, str]:
    """Fetch and parse one drug page.

    Returns ``(record, kind, detail)`` where kind is ``ok | not_found | empty | error``.
    """
    url = f"{BASE_URL}/med.php?id={source_id}"
    try:
        response = client.get(url)
    except requests.HTTPError as error:
        status = getattr(error.response, "status_code", None)
        if status == 404:
            return None, "not_found", "HTTP 404"
        return None, "error", str(error)
    except Exception as error:
        return None, "error", str(error)

    record = parse_with_client(response.text, source_id, url)
    if is_placeholder_record(record):
        return record, "placeholder", "repeated placeholder page (end of real catalog)"
    if (
        not str(record.get("trade_name") or "").strip()
        and record.get("price") is None
        and not str(record.get("company") or "").strip()
    ):
        return record, "empty", "page parsed but no name, price, or company"
    return record, "ok", ""


def parse_with_client(page_html: str, source_id: str, url: str) -> dict[str, Any]:
    from dwaprices_common import parse_drug_page

    return parse_drug_page(page_html, source_id, source_url=url)


def _d1_env() -> tuple[str, str, str] | None:
    token = os.getenv("CF_API_TOKEN") or os.getenv("CLOUDFLARE_API_TOKEN")
    if not token:
        return None
    account = (
        os.getenv("CF_ACCOUNT_ID")
        or os.getenv("CLOUDFLARE_ACCOUNT_ID")
        or "9f7fd7dfef294f26d47d62df34726367"
    )
    database = os.getenv("CF_D1_DB_ID") or "77da23cd-a8cc-40bf-9c0f-f0effe7eeaa0"
    return token, account, database


def d1_execute(sql: str, params: list[Any] | None = None) -> list[Any]:
    env = _d1_env()
    if env is None:
        raise RuntimeError("Set CF_API_TOKEN or CLOUDFLARE_API_TOKEN for D1 access")
    token, account, database = env
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
    payload: dict[str, Any] = {"sql": sql}
    if params:
        payload["params"] = params
    response = requests.post(
        url,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json=payload,
        timeout=90,
    )
    data = response.json() if response.content else {}
    if response.status_code >= 400 or not data.get("success", False):
        raise RuntimeError(f"D1 query failed: HTTP {response.status_code} {str(data)[:500]}")
    results = data.get("result") or [{}]
    return results[0].get("results") or []


def d1_total() -> int | None:
    """Cheap D1 drug count from the precomputed app_config cache (1 row read).

    ``SELECT COUNT(*) FROM drugs`` scans the whole table (~33k rows read) on
    every run, which alone burns ~1.5M of the 5M daily free-tier reads. The
    sweeper/reconciler keep ``web_cache.stats.total_drugs`` current instead.
    """
    try:
        rows = d1_execute("SELECT value FROM app_config WHERE key = 'web_cache'")
        if not rows:
            return None
        first = rows[0]
        raw = first.get("value") if isinstance(first, dict) else first[0]
        data = json.loads(raw or "{}")
        value = (data.get("stats") or {}).get("total_drugs")
        return int(value) if value is not None else None
    except Exception:
        return None


def verify_d1_roundtrip(expected: dict[str, Any]) -> dict[str, Any]:
    if not expected:
        return {"status": "nothing_to_check", "checked": 0, "mismatched": [], "missing": []}
    if _d1_env() is None:
        return {"status": "skipped_missing_api_token", "checked": 0, "mismatched": [], "missing": []}
    ids = list(expected)
    mismatched: list[dict[str, Any]] = []
    missing: list[str] = []
    checked = 0
    try:
        for start in range(0, len(ids), D1_VERIFY_CHUNK):
            chunk = ids[start : start + D1_VERIFY_CHUNK]
            placeholders = ",".join("?" for _ in chunk)
            rows = d1_execute(
                f"SELECT id, price FROM drugs WHERE id IN ({placeholders})", chunk
            )
            found = {
                (str(item.get("id")) if isinstance(item, dict) else str(item[0])):
                (item.get("price") if isinstance(item, dict) else item[1])
                for item in rows
            }
            for source_id in chunk:
                checked += 1
                if source_id not in found:
                    missing.append(source_id)
                    continue
                actual = found[source_id]
                source_price = expected[source_id].get("price")
                if source_price is None:
                    continue
                if actual is None or str(actual).strip() == "":
                    if str(source_price).strip() == "":
                        continue
                    mismatched.append({"id": source_id, "expected": source_price, "actual": None})
                elif not same_number(source_price, actual):
                    mismatched.append({"id": source_id, "expected": source_price, "actual": actual})
        return {
            "status": "mismatch" if (mismatched or missing) else "ok",
            "checked": checked,
            "mismatched": mismatched[:25],
            "missing": missing[:25],
            "mismatched_count": len(mismatched),
            "missing_count": len(missing),
        }
    except Exception as error:
        return {"status": f"error: {error}", "checked": checked, "mismatched": [], "missing": []}


def verify_csv_roundtrip(meds_path: Path, expected: dict[str, Any]) -> dict[str, Any]:
    """Re-read meds.csv from disk and confirm every changed row really landed."""
    if not expected:
        return {"status": "nothing_to_check", "checked": 0, "mismatched": [], "missing": []}
    import csv as csv_module

    with Path(meds_path).open(encoding="utf-8-sig", newline="") as handle:
        rows = {str(row["id"]): row for row in csv_module.DictReader(handle)}
    mismatched: list[dict[str, Any]] = []
    missing: list[str] = []
    checked = 0
    for source_id, record in expected.items():
        row = rows.get(source_id)
        if row is None:
            missing.append(source_id)
            continue
        checked += 1
        source_price = record.get("price")
        if source_price is not None and not same_number(row.get("price"), source_price):
            mismatched.append(
                {"id": source_id, "expected": source_price, "actual": row.get("price")}
            )
    return {
        "status": "mismatch" if (mismatched or missing) else "ok",
        "checked": checked,
        "mismatched": mismatched[:25],
        "mismatched_count": len(mismatched),
        "missing": missing,
        "missing_count": len(missing),
    }


def verify_sqlite_roundtrip(
    databases: list[Path], expected: dict[str, Any]
) -> list[dict[str, Any]]:
    reports: list[dict[str, Any]] = []
    for database in databases:
        if not database.exists():
            reports.append({"database": database.name, "status": "missing"})
            continue
        if not expected:
            reports.append({"database": database.name, "status": "nothing_to_check"})
            continue
        connection = sqlite3.connect(database)
        try:
            mismatched: list[dict[str, Any]] = []
            missing: list[str] = []
            checked = 0
            ids = list(expected)
            for start in range(0, len(ids), D1_VERIFY_CHUNK):
                chunk = ids[start : start + D1_VERIFY_CHUNK]
                placeholders = ",".join("?" for _ in chunk)
                rows = connection.execute(
                    f"SELECT id, price FROM drugs WHERE id IN ({placeholders})", chunk
                ).fetchall()
                found = {str(row[0]): row[1] for row in rows}
                for source_id in chunk:
                    checked += 1
                    if source_id not in found:
                        missing.append(source_id)
                        continue
                    source_price = expected[source_id].get("price")
                    if source_price is None:
                        continue
                    if not same_number(source_price, found[source_id]):
                        mismatched.append(
                            {"id": source_id, "expected": source_price, "actual": found[source_id]}
                        )
            reports.append(
                {
                    "database": database.name,
                    "status": "mismatch" if (mismatched or missing) else "ok",
                    "checked": checked,
                    "mismatched_count": len(mismatched),
                    "missing_count": len(missing),
                }
            )
        finally:
            connection.close()
    return reports


def _excel_safe(value: Any) -> Any:
    if value is None:
        return ""
    if isinstance(value, (int, float)):
        return value
    from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE

    return ILLEGAL_CHARACTERS_RE.sub("", str(value))


def write_excel(path: Path, rows: list[dict[str, Any]]) -> None:
    """Write the full catalog: ONE sheet, meds.csv columns minus updated_at."""
    from openpyxl import Workbook

    path.parent.mkdir(parents=True, exist_ok=True)
    workbook = Workbook(write_only=True)
    sheet = workbook.create_sheet("Drugs")
    sheet.append(EXCEL_COLUMNS)
    for row in sorted(rows, key=lambda r: int(r["id"]) if str(r["id"]).isdigit() else 0):
        sheet.append([_excel_safe(row.get(column, "")) for column in EXCEL_COLUMNS])
    workbook.save(path)


def load_captured_latest(captured_path: Path) -> dict[str, dict[str, Any]]:
    """Latest captured raw record per ID from the append-only JSONL log."""
    latest: dict[str, dict[str, Any]] = {}
    if not captured_path.exists():
        return latest
    with captured_path.open(encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            record = entry.get("record") or {}
            if is_placeholder_record(record):
                continue
            source_id = str(entry.get("id") or record.get("source_id") or "")
            if source_id:
                latest[source_id] = record
    return latest


def rebuild_excel(
    meds_path: Path, captured_path: Path, excel_path: Path
) -> int:
    """Regenerate the full-catalog Excel from the authoritative meds.csv snapshot.

    meds.csv is always the newest source of truth (periodic refreshes update it
    even when a batch has no new captures), so the Excel mirrors it exactly.
    """
    import csv as csv_module

    rows: list[dict[str, Any]] = []
    if meds_path.exists():
        with meds_path.open(encoding="utf-8-sig", newline="") as handle:
            rows = [
                row
                for row in csv_module.DictReader(handle)
                if not is_placeholder_record(row)
            ]
    write_excel(excel_path, rows)
    return len(rows)


def latest_last_price_update(rows: list[dict[str, Any]]) -> str:
    """Newest ISO last_price_update date present in the rows ('' if none)."""
    newest = ""
    for row in rows:
        value = str(row.get("last_price_update") or "").strip()
        if len(value) == 10 and value[4] == "-" and value[7] == "-" and value > newest:
            newest = value
    return newest


def write_report(path: Path, summary: dict[str, Any]) -> None:
    failures = summary.get("failures") or []
    sample = summary.get("sample") or []
    lines = [
        f"## Full Catalog Backfill Report — {summary.get('finished_at', utc_now_iso())}",
        "",
        f"- **Mode:** `{summary.get('mode')}`",
        f"- **Swept IDs this run:** {summary.get('selected_total', 0)} "
        f"({summary.get('range_from', '?')} → {summary.get('range_to', '?')} priority)",
        f"- **Fetched OK:** {summary.get('fetched', 0)}",
        f"- **Not found (404, skipped permanently):** {summary.get('not_found', 0)}",
        f"- **Placeholder pages skipped (past real catalog):** {summary.get('placeholders', 0)}",
        f"- **Failed (will retry):** {summary.get('failed', 0)}",
        f"- **Inserted into meds.csv:** {summary.get('inserted', 0)}",
        f"- **Updated in meds.csv:** {summary.get('updated', 0)} "
        f"(real price changes: {summary.get('updated_price', 0)} | "
        f"metadata enrichment only: {summary.get('updated_metadata', 0)})",
        f"- **Unchanged:** {summary.get('unchanged', 0)}",
        f"- **Latest last_price_update:** {summary.get('last_price_update', '') or 'N/A'}",
        f"- **Captured total (Excel rows):** {summary.get('captured_total', 'N/A')}",
        (
            f"- **Periodic cycle cursor:** {summary.get('cursor', 'N/A')} of "
            f"{summary.get('catalog_end_id', summary.get('end_id', 'N/A'))}"
            f" | **IDs left in cycle:** {summary.get('remaining', 'N/A')}"
            if summary.get("periodic")
            else f"- **Next cursor:** {summary.get('cursor', 'N/A')} of "
            f"{summary.get('end_id', 'N/A')}"
            f" | **Remaining to visit:** {summary.get('remaining', 'N/A')}"
        ),
        f"- **Generation:** {summary.get('generation', 1)}",
        f"- **CSV rows:** {summary.get('csv_rows', 'N/A')} | "
        f"**Core DB:** {summary.get('core_db_rows', 'N/A')} | "
        f"**D1:** {summary.get('d1_rows', 'N/A')}",
        f"- **CSV round-trip verify:** `{summary.get('csv_verify_status', 'N/A')}` "
        f"({summary.get('csv_verify_checked', 0)} rows)",
        f"- **D1 round-trip verify:** `{summary.get('d1_verify_status', 'N/A')}` "
        f"({summary.get('d1_verify_checked', 0)} rows)",
        f"- **D1 sync:** `{(summary.get('d1_sync') or {}).get('status', 'N/A')}` "
        f"(retried pending: {(summary.get('d1_sync') or {}).get('retried_pending', 0)}, "
        f"queued for retry: {(summary.get('d1_sync') or {}).get('pending', 0)})",
        f"- **Excel catalog:** {summary.get('excel_status', 'not written')}",
    ]
    if failures:
        lines.extend(["", "### Failed IDs (auto-retried next run)", ""])
        lines.append("| ID | Reason |")
        lines.append("|---:|---|")
        for item in failures[:25]:
            lines.append(f"| {item.get('id', '')} | `{item.get('reason', '')}` |")
        if len(failures) > 25:
            lines.append(f"| … | {len(failures) - 25} more |")
    if sample:
        lines.extend(
            [
                "",
                f"### Sample of this run ({len(sample)} of {summary.get('fetched', 0)})",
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
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--start-id", type=int, default=1)
    parser.add_argument("--end-id", type=int, default=50000)
    parser.add_argument("--max", type=int, default=400, help="IDs to visit this run")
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
    parser.add_argument("--d1-pending", type=Path, default=DEFAULT_D1_PENDING,
                        help="Queue of IDs whose D1 upsert failed; retried next run")
    parser.add_argument("--state", type=Path, default=DEFAULT_STATE)
    parser.add_argument("--captured", type=Path, default=DEFAULT_CAPTURED)
    parser.add_argument("--excel", type=Path, default=DEFAULT_EXCEL)
    parser.add_argument("--history", type=Path, default=DEFAULT_HISTORY)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--summary", type=Path, default=DEFAULT_SUMMARY)
    parser.add_argument("--raw-history", type=Path, default=RAW_HISTORY)
    parser.add_argument("--restart", action="store_true",
                        help="Reset the cursor and re-sweep the whole range")
    parser.add_argument("--periodic", action="store_true",
                        help="Periodic refresh: cycle every real ID (1..catalog end) forever, "
                             "skipping placeholder pages and 404s")
    parser.add_argument("--rebuild-excel", action="store_true",
                        help="Regenerate the Excel from meds.csv and exit")
    parser.add_argument("--excel-every", type=int, default=12,
                        help="Rebuild/commit the Excel at least every N runs with changes")
    parser.add_argument("--force-excel", action="store_true",
                        help="Rebuild the Excel this run even if policy defers it")
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")

    if args.rebuild_excel:
        rows = rebuild_excel(args.meds, args.captured, args.excel)
        print(f"Excel rebuilt: {excel_line(args.excel)} with {rows} rows")
        return 0

    client = DwapricesHttpClient(delay_seconds=args.delay)

    state = read_json(
        args.state,
        {"schema": 2, "cursor": args.start_id, "generation": 1,
         "captured": [], "not_found": [], "skipped": [], "failed": {}},
    )
    state.setdefault("cursor", args.start_id)
    state.setdefault("generation", 1)
    state.setdefault("captured", [])
    state.setdefault("not_found", [])
    state.setdefault("skipped", [])
    state.setdefault("failed", {})
    state.setdefault("placeholders", [])
    state.setdefault("catalog_end_id", None)
    state.setdefault("sweep_completed", False)

    if args.restart:
        state["cursor"] = args.start_id
        state["generation"] = int(state.get("generation", 1)) + 1
        state["captured"] = []
        state["skipped"] = []
        state["failed"] = {}
        state["not_found"] = []
        state["placeholders"] = []
        state["catalog_end_id"] = None
        state["sweep_completed"] = False

    captured = set(state["captured"])
    not_found = set(state["not_found"])
    skipped = set(state["skipped"])
    placeholder_ids = set(str(item) for item in state.get("placeholders", []))
    failed: dict[str, Any] = state["failed"]

    periodic = bool(args.periodic)
    cursor = int(state["cursor"])
    end_id = args.end_id

    summary: dict[str, Any] = {
        "started_at": utc_now_iso(),
        "mode": "production" if args.apply else "dry_run_no_app_data_writes",
        "periodic": periodic,
        "start_id": args.start_id,
        "end_id": end_id,
        "generation": state["generation"],
        "selected_total": 0,
        "fetched": 0,
        "failed": 0,
        "not_found": 0,
        "placeholders": 0,
        "inserted": 0,
        "updated": 0,
        "updated_price": 0,
        "updated_metadata": 0,
        "unchanged": 0,
        "last_price_update": "",
        "failures": [],
        "sample": [],
    }

    if not periodic and (cursor > end_id or state.get("sweep_completed")):
        summary.update(
            {
                "finished_at": utc_now_iso(),
                "status": "completed",
                "captured_total": len(captured),
                "cursor": cursor,
                "catalog_end_id": int(state.get("catalog_end_id") or 0) or None,
                "remaining": 0,
                "csv_rows": _csv_count(args.meds),
                "last_price_update": latest_last_price_update(
                    _load_csv_rows(args.meds)
                ),
                "excel_status": "sweep completed; periodic refresh mode handles updates",
            }
        )
        write_json_atomic(args.summary, summary)
        write_report(args.report, summary)
        print("status: completed (real catalog swept; run with --periodic for periodic refresh)")
        return 0

    # Retry previously-failed IDs first, then continue the sequential cursor.
    catalog_end = int(state.get("catalog_end_id") or 0) or end_id
    catalog_end = min(catalog_end, end_id)
    retry_ids = [
        source_id for source_id, info in failed.items()
        if int(info.get("attempts", 0)) < MAX_ATTEMPTS
        and source_id not in placeholder_ids
        and int(source_id) <= catalog_end
    ]
    retry_set = set(retry_ids)
    if periodic:
        if cursor < args.start_id or cursor > catalog_end:
            cursor = args.start_id
        skip_ids = not_found | skipped | placeholder_ids
        sequential = _cycle_ids(
            args.start_id,
            catalog_end,
            cursor,
            max(0, args.max - len(retry_ids)),
            skip_ids,
        )
    else:
        sequential = [
            str(source_id)
            for source_id in range(cursor, end_id + 1)
            if str(source_id) not in captured and str(source_id) not in not_found
            and str(source_id) not in skipped
            and str(source_id) not in placeholder_ids
        ]
    work_items = (retry_ids + sequential)[: max(0, args.max)]

    applier = (
        ProductionApplier(
            args.meds,
            sqlite_paths=[args.core_db, args.full_db] if args.sync_sqlite else [],
        )
        if args.apply
        else None
    )

    summary["selected_total"] = len(work_items)
    summary["range_from"] = work_items[0] if work_items else cursor
    summary["range_to"] = work_items[-1] if work_items else cursor

    all_records: list[dict[str, Any]] = []
    all_changed: list[str] = []
    expected_by_id: dict[str, dict[str, Any]] = {}
    new_captures: list[str] = []
    appended_ids: set[str] = set()
    stop_loop = False

    for batch_start in range(0, len(work_items), args.batch_size):
        if stop_loop:
            break
        batch = work_items[batch_start : batch_start + args.batch_size]
        batch_records: list[dict[str, Any]] = []
        processed_sequential: list[str] = []
        for source_id in batch:
            record, kind, detail = fetch_one(client, source_id)
            if kind == "placeholder":
                # Repeated DwaPrices placeholder page: NOT a drug. It marks the
                # end of the real catalog (IDs past catalog_end_id).
                summary["placeholders"] += 1
                if source_id not in placeholder_ids:
                    placeholder_ids.add(source_id)
                    state["placeholders"].append(source_id)
                candidate_end = max(0, int(source_id) - 1)
                current_end = state.get("catalog_end_id")
                if current_end is None or candidate_end < int(current_end):
                    state["catalog_end_id"] = candidate_end
                if not periodic:
                    state["sweep_completed"] = True
                stop_loop = True
                break
            if kind == "ok" and record is not None:
                batch_records.append(record)
                if not periodic:
                    append_jsonl(
                        args.captured,
                        {"id": source_id, "captured_at": utc_now_iso(), "record": record},
                    )
                    append_jsonl(
                        args.raw_history,
                        {"status": "fetched", "captured_at": utc_now_iso(), "drug_record": record},
                    )
                failed.pop(source_id, None)
                new_captures.append(source_id)
                expected_by_id[source_id] = record
            elif kind == "not_found":
                summary["not_found"] += 1
                if source_id not in not_found:
                    not_found.add(source_id)
                    state["not_found"].append(source_id)
            else:
                summary["failed"] += 1
                attempts = int(failed.get(source_id, {}).get("attempts", 0)) + 1
                failed[source_id] = {"attempts": attempts, "last_error": detail,
                                     "last_at": utc_now_iso(), "kind": kind}
                if attempts >= MAX_ATTEMPTS:
                    failed.pop(source_id, None)
                    if source_id not in skipped:
                        skipped.add(source_id)
                        state["skipped"].append(source_id)
                summary["failures"].append({"id": source_id, "reason": detail})
            if source_id not in retry_set:
                processed_sequential.append(source_id)

        summary["fetched"] += len(batch_records)
        all_records.extend(batch_records)

        if applier is not None and batch_records:
            result = applier.apply_records(batch_records)
            summary["inserted"] += result["inserted"]
            summary["updated"] += result["updated"]
            summary["updated_price"] += result.get("updated_price", 0)
            summary["updated_metadata"] += result.get("updated_metadata", 0)
            summary["unchanged"] += result["unchanged"]
            all_changed.extend(result["changed_ids"])
            summary["sample"] = (summary["sample"] + result["details"])[:15]
            if periodic:
                # Keep the patch log bounded: in periodic mode only changed/new
                # records are appended (unchanged re-fetches are not archived).
                changed_set = set(str(item) for item in result["changed_ids"])
                for rec in batch_records:
                    rid = str(rec.get("source_id") or rec.get("id") or "")
                    if rid in changed_set and rid not in appended_ids:
                        append_jsonl(
                            args.captured,
                            {"id": rid, "captured_at": utc_now_iso(), "record": rec},
                        )
                        append_jsonl(
                            args.raw_history,
                            {"status": "fetched", "captured_at": utc_now_iso(), "drug_record": rec},
                        )
                        appended_ids.add(rid)
            print(
                f"Batch {batch_start + 1}-{batch_start + len(batch)}: "
                f"inserted={result['inserted']} updated={result['updated']} "
                f"failed={summary['failed']} not_found={summary['not_found']} "
                f"placeholders={summary['placeholders']}"
            )

        # Checkpoint continuously: cursor + captured list survive any crash.
        if processed_sequential:
            last_id = int(processed_sequential[-1])
            if periodic:
                end_now = int(state.get("catalog_end_id") or end_id)
                cursor = last_id + 1 if last_id < end_now else args.start_id
            else:
                cursor = max(cursor, last_id + 1)
        if stop_loop:
            # Sweep reached the placeholder page (real catalog ended) or a
            # periodic cycle hit a placeholder: wrap to the first real ID.
            cursor = args.start_id
        state["cursor"] = cursor
        for source_id in new_captures:
            if source_id not in captured:
                captured.add(source_id)
                state["captured"].append(source_id)
        new_captures = []
        state["updated_at"] = utc_now_iso()
        write_json_atomic(args.state, state)
        summary["finished_at"] = utc_now_iso()
        write_json_atomic(args.summary, summary)

    sqlite_report: list[dict[str, Any]] = []
    d1_report: dict[str, Any] = {"status": "skipped"}
    if applier is not None:
        if all_changed or args.sync_sqlite:
            sqlite_report = applier.sync_sqlite(all_changed)
        if args.d1:
            # Retry IDs whose D1 upsert failed in an earlier run (quota/outage)
            # together with this run's changes; newest CSV values always win.
            pending_doc = read_json(args.d1_pending, {"ids": []})
            pending_ids = [str(item) for item in (pending_doc.get("ids") or [])]
            sync_ids: list[str] = []
            seen_ids: set[str] = set()
            for source_id in pending_ids + [str(item) for item in all_changed]:
                if source_id in applier.index and source_id not in seen_ids:
                    seen_ids.add(source_id)
                    sync_ids.append(source_id)
            try:
                d1_report = sync_rows_to_d1(
                    applier.changed_rows(sync_ids), required=args.require_d1
                )
                d1_report["retried_pending"] = len(pending_ids)
                d1_report.pop("ids", None)
                if d1_report.get("status") in ("synced", "no_changes"):
                    write_json_atomic(
                        args.d1_pending,
                        {"ids": [], "updated_at": utc_now_iso()},
                    )
                    # Refresh the single-row home cache (stats/recent/categories)
                    # so the web worker never has to scan the drugs table.
                    d1_report["web_cache"] = push_web_cache(applier.rows)
                else:
                    # Missing token etc: keep the queue for the next real sync.
                    write_json_atomic(
                        args.d1_pending,
                        {"ids": sync_ids, "updated_at": utc_now_iso()},
                    )
                    d1_report["pending"] = len(sync_ids)
            except Exception as error:
                if args.require_d1:
                    raise
                remaining = [
                    source_id for source_id in sync_ids if source_id in applier.index
                ]
                write_json_atomic(
                    args.d1_pending,
                    {
                        "ids": remaining,
                        "updated_at": utc_now_iso(),
                        "last_error": str(error)[:500],
                    },
                )
                d1_report = {
                    "status": "error",
                    "error": str(error)[:500],
                    "pending": len(remaining),
                    "batches": 0,
                }
                print(
                    f"WARN: D1 sync failed ({error}); "
                    f"{len(remaining)} IDs queued in {args.d1_pending}"
                )

    if args.apply:
        csv_verify = verify_csv_roundtrip(args.meds, expected_by_id)
        sqlite_verify = verify_sqlite_roundtrip([args.core_db], expected_by_id)
        d1_verify = (
            verify_d1_roundtrip(expected_by_id)
            if args.d1
            else {"status": "skipped", "checked": 0, "mismatched": [], "missing": []}
        )
    else:
        csv_verify = {"status": "skipped_dry_run", "checked": 0, "mismatched": [], "missing": []}
        sqlite_verify = [{"database": "dry_run", "status": "skipped_dry_run"}]
        d1_verify = {"status": "skipped_dry_run", "checked": 0, "mismatched": [], "missing": []}

    csv_rows = _csv_count(args.meds)
    core_db_rows = None
    if args.core_db.exists():
        connection = sqlite3.connect(args.core_db)
        try:
            core_db_rows = connection.execute("SELECT COUNT(*) FROM drugs").fetchone()[0]
        finally:
            connection.close()
    d1_rows = d1_total() if (args.apply and args.d1) else None

    total_range = end_id - args.start_id + 1
    resolved = len(captured) + len(not_found) + len(skipped)
    if periodic:
        run_status = "periodic"
        remaining = max(0, catalog_end - cursor + 1)
    else:
        run_status = (
            "completed"
            if state.get("sweep_completed") or cursor > end_id
            else "in_progress"
        )
        remaining = (
            0
            if state.get("sweep_completed")
            else max(0, total_range - resolved)
        )
    summary.update(
        {
            "finished_at": utc_now_iso(),
            "status": run_status,
            "cursor": cursor,
            "catalog_end_id": catalog_end,
            "captured_total": len(captured),
            "not_found_total": len(not_found),
            "skipped_total": len(skipped),
            "remaining": remaining,
            "last_price_update": latest_last_price_update(
                _load_csv_rows(args.meds)
            ),
            "csv_rows": csv_rows,
            "core_db_rows": core_db_rows,
            "d1_rows": d1_rows,
            "sqlite": sqlite_report,
            "d1_sync": d1_report,
            "csv_verify": csv_verify,
            "sqlite_verify": sqlite_verify,
            "d1_verify": d1_verify,
            "csv_verify_status": csv_verify.get("status"),
            "csv_verify_checked": csv_verify.get("checked", 0),
            "d1_verify_status": d1_verify.get("status"),
            "d1_verify_checked": d1_verify.get("checked", 0),
        }
    )

    # Run history (always) + Excel snapshot policy.
    run_history = read_json(args.history, [])
    run_history = run_history if isinstance(run_history, list) else []
    run_history.append(
        {
            "finished_at_utc": summary["finished_at"],
            "selected": summary["selected_total"],
            "fetched": summary["fetched"],
            "failed": summary["failed"],
            "not_found": summary["not_found"],
            "inserted": summary["inserted"],
            "updated": summary["updated"],
            "unchanged": summary["unchanged"],
            "captured_total": len(captured),
            "cursor": cursor,
            "remaining": summary["remaining"],
            "csv_rows": csv_rows,
            "d1_rows": d1_rows,
            "csv_verify": csv_verify.get("status"),
            "d1_verify": d1_verify.get("status"),
        }
    )
    write_json_atomic(args.history, run_history[-RUN_HISTORY_LIMIT:])

    state["runs"] = int(state.get("runs", 0)) + 1
    state["total_fetched"] = int(state.get("total_fetched", 0)) + summary["fetched"]
    state["updated_at"] = utc_now_iso()
    write_json_atomic(args.state, state)

    excel_status = "skipped"
    if summary["fetched"] > 0 or args.force_excel:
        due = (
            summary["inserted"] > 0
            or args.force_excel
            or summary["status"] == "completed"
            or int(state.get("runs", 0)) % max(1, args.excel_every) == 0
        )
        if due:
            rows = rebuild_excel(args.meds, args.captured, args.excel)
            excel_status = f"written ({rows} rows)"
        else:
            excel_status = (
                f"deferred (run {state.get('runs', 0)} % {args.excel_every}; "
                f"{summary['fetched']} captures in JSONL)"
            )
    summary["excel_status"] = excel_status

    write_json_atomic(args.summary, summary)
    write_report(args.report, summary)

    for key in (
        "selected_total",
        "fetched",
        "failed",
        "not_found",
        "inserted",
        "updated",
        "unchanged",
        "captured_total",
        "cursor",
        "remaining",
        "csv_rows",
        "core_db_rows",
        "d1_rows",
        "csv_verify_status",
        "d1_verify_status",
    ):
        print(f"{key}: {summary.get(key)}")
    print(f"Excel: {excel_status}")
    print(f"State: {args.state}")
    print(f"Report: {args.report}")

    if (
        summary["selected_total"] > 0
        and summary["fetched"] == 0
        and summary["not_found"] == 0
        and summary["placeholders"] == 0
    ):
        print("ERROR: every fetch failed (possible blocking or outage); failing run.")
        return 2
    return 0


def _csv_count(meds_path: Path) -> int:
    return len(_load_csv_rows(meds_path))


def excel_line(path: Path) -> str:
    return str(path)


if __name__ == "__main__":
    raise SystemExit(main())
