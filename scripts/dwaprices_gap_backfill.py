#!/usr/bin/env python3
"""Gap backfill: fetch every public DwaPrices ID missing from meds.csv.

Designed to run unattended from GitHub Actions, hour after hour, until the gap
between the live site and our databases is closed:

- ``sitemap.php`` defines the full live ID range (newest IDs first).
- Every missing ID is fetched from ``med.php?id=<ID>`` in batches and ingested,
  including incomplete/test records; filtering belongs to the application.
- Results are upserted into ``meds.csv`` (source of truth), the bundled core
  SQLite database, Cloudflare D1, and one comprehensive Excel catalog that is
  committed back to the repository so every batch is preserved permanently.
- Failed IDs are retried automatically on later runs (attempts tracked in
  ``state.json``); genuine 404 IDs are remembered so they are never refetched.
- After every run the pipeline verifies the round trip for real: it re-reads
  meds.csv, the SQLite database, and D1, and compares each changed row's price
  against the value parsed from the live page.

A dry run is the default; production writes are opt-in with ``--apply``.
"""

from __future__ import annotations

import argparse
import os
import re
import sqlite3
from pathlib import Path
from typing import Any

import requests

from dwaprices_apply import ProductionApplier, sync_rows_to_d1
from dwaprices_common import (
    BASE_URL,
    DwapricesHttpClient,
    append_jsonl,
    load_meds_csv,
    parse_drug_page,
    read_json,
    same_number,
    utc_now_iso,
    write_json_atomic,
)

ROOT = Path(__file__).resolve().parents[1]
SITEMAP_URL = f"{BASE_URL}/sitemap.php"

# Tracked in git so runs resume from where the previous run stopped.
STATE_DIR = ROOT / "reports" / "dwaprices" / "backfill"
DEFAULT_STATE = STATE_DIR / "state.json"
DEFAULT_HISTORY = STATE_DIR / "run_history.json"
DEFAULT_EXCEL = STATE_DIR / "dwaprices_catalog.xlsx"
DEFAULT_REPORT = STATE_DIR / "last_run_report.md"
DEFAULT_SUMMARY = STATE_DIR / "last_run_summary.json"
# Append-only raw capture log (gitignored, diagnostics only).
RAW_HISTORY = ROOT / "reports" / "dwaprices" / "gap_raw_history.jsonl"

MAX_ATTEMPTS = 3          # per ID across runs, before giving up
RUN_HISTORY_LIMIT = 500   # run summaries kept in run_history.json
D1_VERIFY_CHUNK = 100

EXCEL_COLUMNS = [
    "id",
    "trade_name",
    "arabic_name",
    "active",
    "category",
    "company",
    "price",
    "old_price",
    "last_price_update",
    "unit",
    "barcode",
    "concentration",
    "dosage_form",
    "visits",
    "source_url",
]


def sitemap_ids(client: DwapricesHttpClient, url: str) -> list[int]:
    response = client.get(url)
    return sorted(
        {int(value) for value in re.findall(r"med\.php\?id=(\d+)", response.text)},
        reverse=True,
    )


def fetch_one(
    client: DwapricesHttpClient, source_id: str
) -> tuple[dict[str, Any] | None, str, str]:
    """Fetch and parse one drug page.

    Returns ``(record, kind, detail)`` where kind is one of
    ``ok | not_found | empty | error``.
    """
    url = f"{BASE_URL}/med.php?id={source_id}"
    try:
        response = client.get(url)
    except requests.HTTPError as error:
        status = getattr(error.response, "status_code", None)
        if status == 404:
            return None, "not_found", "HTTP 404"
        return None, "error", str(error)
    except Exception as error:  # network/timeout/5xx after client retries
        return None, "error", str(error)

    record = parse_drug_page(response.text, source_id, source_url=url)
    if (
        not str(record.get("trade_name") or "").strip()
        and record.get("price") is None
        and not str(record.get("company") or "").strip()
    ):
        return record, "empty", "page parsed but no name, price, or company"
    return record, "ok", ""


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


def d1_execute(sql: str, params: list[Any] | None = None) -> list[list[Any]]:
    """Run one D1 query; raises RuntimeError when credentials are missing/broken."""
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
    try:
        rows = d1_execute("SELECT COUNT(*) AS n FROM drugs")
        if not rows:
            return None
        first = rows[0]
        value = first["n"] if isinstance(first, dict) else first[0]
        return int(value)
    except Exception:
        return None


def verify_d1_roundtrip(expected: dict[str, Any]) -> dict[str, Any]:
    """Compare D1 prices for the run's changed IDs against the fetched values."""
    if not expected:
        return {"status": "nothing_to_check", "checked": 0, "mismatched": [], "missing": []}
    env = _d1_env()
    if env is None:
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
                    mismatched.append(
                        {"id": source_id, "expected": source_price, "actual": None}
                    )
                elif not same_number(source_price, actual):
                    mismatched.append(
                        {"id": source_id, "expected": source_price, "actual": actual}
                    )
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
    rows = {str(row["id"]): row for row in load_meds_csv(meds_path)}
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
                            {
                                "id": source_id,
                                "expected": source_price,
                                "actual": found[source_id],
                            }
                        )
            reports.append(
                {
                    "database": database.name,
                    "status": "mismatch" if (mismatched or missing) else "ok",
                    "checked": checked,
                    "mismatched_count": len(mismatched),
                    "missing_count": len(missing),
                    "mismatched": mismatched[:10],
                }
            )
        finally:
            connection.close()
    return reports


def _excel_safe(value: Any) -> Any:
    """Strip control characters Excel/openpyxl rejects; keep numbers numeric."""
    if value is None:
        return ""
    if isinstance(value, (int, float)):
        return value
    from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE

    return ILLEGAL_CHARACTERS_RE.sub("", str(value))


def write_excel(
    path: Path,
    catalog_rows: list[dict[str, Any]],
    run_history: list[dict[str, Any]],
    last_changes: list[dict[str, Any]],
) -> None:
    from openpyxl import Workbook

    path.parent.mkdir(parents=True, exist_ok=True)
    workbook = Workbook(write_only=True)

    catalog = workbook.create_sheet("Catalog")
    catalog.append(EXCEL_COLUMNS)
    for row in catalog_rows:
        catalog.append([_excel_safe(row.get(column, "")) for column in EXCEL_COLUMNS])

    history = workbook.create_sheet("RunHistory")
    history_keys = [
        "finished_at_utc",
        "selected",
        "fetched",
        "failed",
        "not_found",
        "inserted",
        "updated",
        "unchanged",
        "records_before",
        "records_after",
        "missing_remaining",
        "csv_rows",
        "d1_rows",
        "d1_sync",
        "csv_verify",
        "d1_verify",
    ]
    history.append(history_keys)
    for item in run_history[-RUN_HISTORY_LIMIT:]:
        history.append([_excel_safe(item.get(key, "")) for key in history_keys])

    changes = workbook.create_sheet("LastRunChanges")
    changes.append(
        [
            "status",
            "id",
            "trade_name",
            "arabic_name",
            "price_before",
            "price_after",
            "old_price_before",
            "old_price_after",
            "last_price_update",
            "source_url",
        ]
    )
    for item in last_changes:
        changes.append(
            [
                _excel_safe(item.get("status", "")),
                _excel_safe(item.get("id", "")),
                _excel_safe(item.get("trade_name", "")),
                _excel_safe(item.get("arabic_name", "")),
                _excel_safe(item.get("previous_price", "")),
                _excel_safe(item.get("new_price", "")),
                _excel_safe(item.get("previous_old_price", "")),
                _excel_safe(item.get("new_old_price", "")),
                _excel_safe(item.get("new_last_price_update", "")),
                _excel_safe(item.get("source_url", "")),
            ]
        )

    workbook.save(path)


def write_report(
    path: Path,
    summary: dict[str, Any],
) -> None:
    details = summary.get("details") or []
    failures = summary.get("failures") or []
    lines = [
        f"## Gap Backfill Report — {summary.get('finished_at', utc_now_iso())}",
        "",
        f"- **Mode:** `{summary.get('mode')}`",
        f"- **Sitemap IDs:** {summary.get('site_ids', 0)}",
        f"- **Local records before:** {summary.get('records_before', 'N/A')}",
        f"- **Local records after:** {summary.get('records_after', 'N/A')}",
        f"- **Selected IDs:** {summary.get('selected_total', 0)}",
        f"- **Fetched OK:** {summary.get('fetched', 0)}",
        f"- **Failed (will retry):** {summary.get('failed', 0)}",
        f"- **Not found 404 (skipped):** {summary.get('not_found', 0)}",
        f"- **New records:** {summary.get('inserted', 0)}",
        f"- **Updated records:** {summary.get('updated', 0)}",
        f"- **Unchanged:** {summary.get('unchanged', 0)}",
        f"- **Missing IDs remaining:** {summary.get('missing_remaining', 'N/A')}",
        f"- **CSV rows:** {summary.get('csv_rows', 'N/A')} | "
        f"**Core DB:** {summary.get('core_db_rows', 'N/A')} | "
        f"**D1:** {summary.get('d1_rows', 'N/A')}",
        f"- **CSV round-trip verify:** `{summary.get('csv_verify_status', 'N/A')}` "
        f"({summary.get('csv_verify_checked', 0)} rows)",
        f"- **D1 round-trip verify:** `{summary.get('d1_verify_status', 'N/A')}` "
        f"({summary.get('d1_verify_checked', 0)} rows)",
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

    if details:
        sample = details[:15]
        lines.extend(
            [
                "",
                f"### Sample of this run ({len(sample)} of {len(details)})",
                "",
                "| Status | ID | Name | Price before | Price after | Old price | "
                "Last update |",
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
        lines.extend(["", "<details><summary>All changes this run</summary>", ""])
        lines.append("| Status | ID | Name | Price before | Price after | Old price |")
        lines.append("|---|---:|---|---:|---:|---:|")
        for item in details:
            name = (
                str(item.get("trade_name", "")).replace("|", "\\|")
                + " / "
                + str(item.get("arabic_name", "")).replace("|", "\\|")
            ).strip(" /")
            lines.append(
                f"| {item.get('status', '')} | {item.get('id', '')} | {name[:80]} | "
                f"{item.get('previous_price', '')} | {item.get('new_price', '')} | "
                f"{item.get('new_old_price', '')} |"
            )
        lines.append("")
        lines.append("</details>")
    else:
        lines.extend(["", "No records were ingested in this run."])

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--sitemap-url", default=SITEMAP_URL)
    parser.add_argument("--max", type=int, default=350, help="0 means all missing IDs")
    parser.add_argument("--batch-size", type=int, default=50)
    parser.add_argument("--delay", type=float, default=2.0)
    parser.add_argument("--probe-ahead", type=int, default=0,
                        help="Also probe N IDs beyond the sitemap maximum")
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
    parser.add_argument("--excel", type=Path, default=DEFAULT_EXCEL)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--summary", type=Path, default=DEFAULT_SUMMARY)
    parser.add_argument("--raw-history", type=Path, default=RAW_HISTORY)
    parser.add_argument("--force-excel", action="store_true",
                        help="Rewrite the Excel catalog even with no changes")
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")

    client = DwapricesHttpClient(delay_seconds=args.delay)

    # --- Discover the live ID space -------------------------------------
    site_ids = sitemap_ids(client, args.sitemap_url)
    local_rows = load_meds_csv(args.meds)
    local_ids = {str(row["id"]) for row in local_rows if str(row["id"]).isdigit()}
    records_before = len(local_ids)

    state = read_json(args.state, {"schema": 1, "failed": {}, "not_found": [], "permanent_skip": [], "runs": 0, "total_fetched": 0})
    state.setdefault("failed", {})
    state.setdefault("not_found", [])
    state.setdefault("permanent_skip", [])
    state.setdefault("runs", 0)
    state.setdefault("total_fetched", 0)
    not_found = set(state["not_found"])
    permanent_skip = set(state["permanent_skip"])

    missing = [
        str(source_id)
        for source_id in site_ids
        if str(source_id) not in local_ids
        and str(source_id) not in not_found
        and str(source_id) not in permanent_skip
    ]
    selected = missing[: max(0, args.max)] if args.max > 0 else missing

    # Newly added IDs may exist live before sitemap.php lists them.
    probed_records: list[dict[str, Any]] = []
    if args.probe_ahead > 0 and site_ids:
        top = max(site_ids)
        for offset in range(1, args.probe_ahead + 1):
            candidate = str(top + offset)
            if candidate in local_ids:
                continue
            record, kind, _ = fetch_one(client, candidate)
            if kind == "ok" and record is not None:
                probed_records.append(record)

    summary: dict[str, Any] = {
        "started_at": utc_now_iso(),
        "mode": "production" if args.apply else "dry_run_no_app_data_writes",
        "sitemap_url": args.sitemap_url,
        "site_ids": len(site_ids),
        "records_before": records_before,
        "missing_total": len(missing),
        "selected_total": len(selected),
        "probed_ahead": len(probed_records),
        "fetched": 0,
        "failed": 0,
        "not_found": 0,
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

    all_records: list[dict[str, Any]] = list(probed_records)
    all_changed: list[str] = []
    work_items = selected

    for batch_start in range(0, len(work_items), args.batch_size):
        batch = work_items[batch_start : batch_start + args.batch_size]
        batch_records: list[dict[str, Any]] = []
        for source_id in batch:
            record, kind, detail = fetch_one(client, source_id)
            if kind == "ok" and record is not None:
                batch_records.append(record)
                append_jsonl(
                    args.raw_history,
                    {"status": "fetched", "captured_at": utc_now_iso(), "drug_record": record},
                )
                state["failed"].pop(source_id, None)
            elif kind == "not_found":
                summary["not_found"] += 1
                if source_id not in not_found:
                    not_found.add(source_id)
                    state["not_found"].append(source_id)
                append_jsonl(
                    args.raw_history,
                    {"status": "not_found", "captured_at": utc_now_iso(), "id": source_id},
                )
            else:  # "error" or "empty"
                summary["failed"] += 1
                attempts = int(state["failed"].get(source_id, {}).get("attempts", 0)) + 1
                state["failed"][source_id] = {
                    "attempts": attempts,
                    "last_error": detail,
                    "last_at": utc_now_iso(),
                    "kind": kind,
                }
                if attempts >= MAX_ATTEMPTS:
                    state["failed"].pop(source_id, None)
                    if source_id not in permanent_skip:
                        permanent_skip.add(source_id)
                        state["permanent_skip"].append(source_id)
                summary["failures"].append({"id": source_id, "reason": detail})
                append_jsonl(
                    args.raw_history,
                    {
                        "status": "fetch_failed",
                        "captured_at": utc_now_iso(),
                        "id": source_id,
                        "kind": kind,
                        "error": detail,
                    },
                )

        summary["fetched"] += len(batch_records)
        all_records.extend(batch_records)

        if applier is not None and batch_records:
            result = applier.apply_records(batch_records)
            summary["inserted"] += result["inserted"]
            summary["updated"] += result["updated"]
            summary["unchanged"] += result["unchanged"]
            summary["details"].extend(result["details"])
            all_changed.extend(result["changed_ids"])
            print(
                f"Batch {batch_start + 1}-{batch_start + len(batch)}: "
                f"inserted={result['inserted']} updated={result['updated']} "
                f"failed={summary['failed']} not_found={summary['not_found']}"
            )

        # Persist checkpoints continuously so a crash never loses progress.
        state["updated_at"] = utc_now_iso()
        write_json_atomic(args.state, state)
        summary["finished_at"] = utc_now_iso()
        write_json_atomic(args.summary, summary)

    # Probe-ahead records live beyond the sitemap; ingest them like any batch.
    if applier is not None and probed_records:
        result = applier.apply_records(probed_records)
        summary["inserted"] += result["inserted"]
        summary["updated"] += result["updated"]
        summary["unchanged"] += result["unchanged"]
        summary["details"].extend(result["details"])
        all_changed.extend(result["changed_ids"])
        print(
            f"Probe-ahead: inserted={result['inserted']} updated={result['updated']} "
            f"unchanged={result['unchanged']}"
        )

    # --- Mirror everything downstream ------------------------------------
    sqlite_report: list[dict[str, Any]] = []
    d1_report: dict[str, Any] = {"status": "skipped"}
    if applier is not None:
        if all_changed or args.sync_sqlite:
            sqlite_report = applier.sync_sqlite()
        if args.d1:
            d1_report = sync_rows_to_d1(
                applier.changed_rows(all_changed), required=args.require_d1
            )

    # --- Verify the round trip for real ----------------------------------
    expected_by_id = {str(record["id"]): record for record in all_records}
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

    csv_rows = len(load_meds_csv(args.meds))
    core_db_rows = None
    if args.core_db.exists():
        connection = sqlite3.connect(args.core_db)
        try:
            core_db_rows = connection.execute("SELECT COUNT(*) FROM drugs").fetchone()[0]
        finally:
            connection.close()
    d1_rows = d1_total() if (args.apply and args.d1) else None

    missing_remaining = len(
        [
            source_id
            for source_id in site_ids
            if str(source_id) not in local_ids  # snapshot before this run
            and str(source_id) not in not_found
            and str(source_id) not in permanent_skip
        ]
    ) - summary["fetched"]

    summary.update(
        {
            "finished_at": utc_now_iso(),
            "records_after": records_before + summary["inserted"],
            "missing_remaining": max(0, missing_remaining),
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

    # --- Run history (always) + Excel catalog (bounded write policy) -----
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
            "records_before": summary["records_before"],
            "records_after": summary["records_after"],
            "missing_remaining": summary["missing_remaining"],
            "csv_rows": csv_rows,
            "d1_rows": d1_rows,
            "d1_sync": d1_report.get("status"),
            "csv_verify": csv_verify.get("status"),
            "d1_verify": d1_verify.get("status"),
        }
    )
    write_json_atomic(args.history, run_history[-RUN_HISTORY_LIMIT:])

    excel_status = "skipped_no_changes"
    changes = summary["inserted"] + summary["updated"]
    if applier is not None and (changes > 0 or args.force_excel):
        # New catalog rows always rewrite the shared Excel; updates-only runs
        # defer to at most every 6th run to bound repository growth.
        write_excel_due = summary["inserted"] > 0 or args.force_excel
        if not write_excel_due:
            state["excel_tick"] = int(state.get("excel_tick", 0)) + 1
            if state["excel_tick"] >= 6:
                state["excel_tick"] = 0
                write_excel_due = True
        if write_excel_due:
            write_excel(args.excel, applier.rows, run_history[-RUN_HISTORY_LIMIT:], summary["details"])
            excel_status = f"written ({len(applier.rows)} catalog rows)"
        else:
            excel_status = f"deferred (tick {state.get('excel_tick', 0)}/6, {changes} updates)"

    summary["excel_status"] = excel_status
    state["runs"] = int(state.get("runs", 0)) + 1
    state["total_fetched"] = int(state.get("total_fetched", 0)) + summary["fetched"]
    state["updated_at"] = utc_now_iso()
    write_json_atomic(args.state, state)
    write_json_atomic(args.summary, summary)
    write_report(args.report, summary)

    for key in (
        "site_ids",
        "records_before",
        "selected_total",
        "fetched",
        "failed",
        "not_found",
        "inserted",
        "updated",
        "missing_remaining",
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

    total_attempted = summary["fetched"] + summary["failed"] + summary["not_found"]
    if total_attempted > 0 and summary["fetched"] == 0 and summary["not_found"] == 0:
        print("ERROR: every fetch failed (possible blocking or outage); failing run for visibility.")
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
