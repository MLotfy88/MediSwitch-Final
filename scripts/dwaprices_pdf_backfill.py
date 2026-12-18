#!/usr/bin/env python3
"""Analyze the public 2026 DwaPrices PDF without modifying app data.

The PDF is a historical snapshot, not the final price authority. This script matches
PDF names to local IDs, protects newer local values, and optionally verifies only
the differing candidates against their current public med.php pages.
"""

from __future__ import annotations

import argparse
import csv
import re
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path
from typing import Any

from pypdf import PdfReader

from dwaprices_apply import ProductionApplier, sync_rows_to_d1
from dwaprices_common import (
    PRICES_2026_PDF_URL,
    DwapricesHttpClient,
    compact_name,
    load_meds_csv,
    normalize_name,
    parse_drug_page,
    parse_pdf_price_line,
    relaxed_name,
    same_number,
    token_signature,
    utc_now_iso,
    write_json_atomic,
)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "reports" / "dwaprices" / "pdf_backfill"


def snapshot_date(reader: PdfReader) -> str | None:
    metadata = reader.metadata or {}
    for key in ("/ModDate", "/CreationDate"):
        value = str(metadata.get(key, ""))
        match = re.search(r"D:(\d{4})(\d{2})(\d{2})", value)
        if match:
            return "-".join(match.groups())
    return None


def read_pdf_records(path: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    reader = PdfReader(str(path))
    records: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []
    for page_number, page in enumerate(reader.pages, start=1):
        for line in (page.extract_text() or "").splitlines():
            if not line.strip() or line.strip() == "name price oldprice":
                continue
            parsed = parse_pdf_price_line(line)
            if parsed is None:
                errors.append({"page": page_number, "raw": line})
            else:
                parsed["page"] = page_number
                records.append(parsed)
    return records, errors


def build_indexes(local_rows: list[dict[str, str]]) -> dict[str, dict[Any, list[dict[str, str]]]]:
    indexes: dict[str, dict[Any, list[dict[str, str]]]] = {
        "normalized_exact": defaultdict(list),
        "compact_exact": defaultdict(list),
        "token_set_exact": defaultdict(list),
        "relaxed_exact": defaultdict(list),
    }
    for row in local_rows:
        indexes["normalized_exact"][normalize_name(row["trade_name"])].append(row)
        indexes["compact_exact"][compact_name(row["trade_name"])].append(row)
        indexes["token_set_exact"][token_signature(row["trade_name"])].append(row)
        indexes["relaxed_exact"][relaxed_name(row["trade_name"])].append(row)
    return indexes


def local_brief(row: dict[str, str]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "trade_name": row["trade_name"],
        "price": row.get("price", ""),
        "old_price": row.get("old_price", ""),
        "last_price_update": row.get("last_price_update", ""),
    }


def disambiguate(
    candidates: list[dict[str, str]], record: dict[str, Any]
) -> tuple[dict[str, str] | None, str]:
    """Resolve duplicate names only with source price evidence, never arbitrary IDs."""
    both_signatures = [
        row
        for row in candidates
        if same_number(row.get("price"), record["price"])
        and (
            record["old_price"] is None
            or same_number(row.get("old_price"), record["old_price"])
        )
    ]
    if len(both_signatures) == 1:
        return both_signatures[0], "duplicate_resolved_current_and_old_price"

    old_price_matches = [
        row for row in candidates if same_number(row.get("price"), record["old_price"])
    ]
    if len(old_price_matches) == 1:
        return old_price_matches[0], "duplicate_resolved_local_current_matches_pdf_old"

    current_matches = [
        row for row in candidates if same_number(row.get("price"), record["price"])
    ]
    if len(current_matches) == 1:
        return current_matches[0], "duplicate_resolved_current_price"
    return None, "unresolved_ambiguous"


def match_records(
    records: list[dict[str, Any]], local_rows: list[dict[str, str]]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    indexes = build_indexes(local_rows)
    matched: list[dict[str, Any]] = []
    unmatched: list[dict[str, Any]] = []
    ambiguous: list[dict[str, Any]] = []

    for original in records:
        record = dict(original)
        candidates: list[dict[str, str]] = []
        method = ""
        for method in ("normalized_exact", "compact_exact", "token_set_exact", "relaxed_exact"):
            key = {
                "normalized_exact": normalize_name(record["name"]),
                "compact_exact": compact_name(record["name"]),
                "token_set_exact": token_signature(record["name"]),
                "relaxed_exact": relaxed_name(record["name"]),
            }[method]
            candidates = indexes[method].get(key, [])
            if candidates:
                break

        if len(candidates) == 1:
            selected, resolution = candidates[0], method
        elif candidates:
            selected, resolution = disambiguate(candidates, record)
        else:
            selected, resolution = None, "unmatched"

        if selected is None:
            record["match_status"] = resolution
            if resolution == "unresolved_ambiguous":
                record["candidates"] = [local_brief(row) for row in candidates]
                ambiguous.append(record)
            else:
                unmatched.append(record)
            continue

        record["local"] = local_brief(selected)
        record["match_status"] = "matched"
        record["match_method"] = resolution
        matched.append(record)
    return matched, unmatched, ambiguous


def local_date(row: dict[str, Any]) -> date | None:
    try:
        return datetime.strptime(row["local"].get("last_price_update", ""), "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


def classify_matches(
    matched: list[dict[str, Any]], snapshot: date
) -> dict[str, list[dict[str, Any]]]:
    groups = {
        "already_current": [],
        "needs_live_verification": [],
        "keep_newer_local": [],
    }
    for record in matched:
        local = record["local"]
        if same_number(local.get("price"), record["price"]):
            groups["already_current"].append(record)
            continue
        updated_at = local_date(record)
        if updated_at is not None and updated_at >= snapshot:
            groups["keep_newer_local"].append(record)
        else:
            record["reason"] = (
                "local_older_than_pdf_snapshot"
                if updated_at is not None
                else "local_has_no_valid_price_date"
            )
            groups["needs_live_verification"].append(record)
    return groups


def verify_candidates(
    candidates: list[dict[str, Any]], delay: float, limit: int
) -> list[dict[str, Any]]:
    client = DwapricesHttpClient(delay_seconds=delay)
    verified: list[dict[str, Any]] = []
    for candidate in candidates[:limit]:
        source_id = candidate["local"]["id"]
        result = {
            "match_method": candidate["match_method"],
            "pdf_record": {
                key: candidate[key]
                for key in ("name", "price", "old_price", "page", "raw")
            },
            "local_record": candidate["local"],
            "verification_status": "pending",
        }
        try:
            response = client.get(f"https://dwaprices.com/med.php?id={source_id}")
            result["live_record"] = parse_drug_page(response.text, source_id)
            result["verification_status"] = "use_live_record"
        except Exception as error:  # Keep the candidate for the next resumable run.
            result["verification_status"] = "fetch_failed"
            result["error"] = str(error)
        verified.append(result)
    return verified


def write_candidates_csv(path: Path, groups: dict[str, list[dict[str, Any]]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fields = [
        "status",
        "id",
        "pdf_name",
        "local_name",
        "local_price",
        "local_old_price",
        "local_date",
        "pdf_price",
        "pdf_old_price",
        "match_method",
        "live_url",
    ]
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for status, records in groups.items():
            for record in records:
                local = record["local"]
                writer.writerow(
                    {
                        "status": status,
                        "id": local["id"],
                        "pdf_name": record["name"],
                        "local_name": local["trade_name"],
                        "local_price": local["price"],
                        "local_old_price": local["old_price"],
                        "local_date": local["last_price_update"],
                        "pdf_price": record["price"],
                        "pdf_old_price": record["old_price"],
                        "match_method": record["match_method"],
                        "live_url": f"https://dwaprices.com/med.php?id={local['id']}",
                    }
                )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdf", type=Path, help="Existing 2026prices.pdf path")
    parser.add_argument("--pdf-url", default=PRICES_2026_PDF_URL)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--snapshot-date", help="YYYY-MM-DD; defaults to PDF metadata")
    parser.add_argument("--fetch-live", action="store_true", help="Verify differing IDs only")
    parser.add_argument("--include-newer", action="store_true", help="Also verify newer local conflicts")
    parser.add_argument("--max-live", type=int, default=50)
    parser.add_argument("--delay", type=float, default=3.0, help="Seconds between live requests")
    parser.add_argument("--apply", action="store_true", help="Apply only live-verified records")
    parser.add_argument("--sync-sqlite", action="store_true")
    parser.add_argument("--core-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch_core.db")
    parser.add_argument("--full-db", type=Path, default=ROOT / "assets" / "database" / "mediswitch.db")
    parser.add_argument("--d1", action="store_true")
    parser.add_argument("--require-d1", action="store_true")
    args = parser.parse_args()

    if (args.sync_sqlite or args.d1 or args.require_d1) and not args.apply:
        parser.error("--sync-sqlite, --d1, and --require-d1 require --apply")
    if args.apply and not args.fetch_live:
        parser.error("--apply requires --fetch-live so stale PDF values are never applied directly")

    output_dir: Path = args.output_dir
    output_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = args.pdf
    if pdf_path is None:
        pdf_path = output_dir / "cache" / "2026prices.pdf"
        pdf_path.parent.mkdir(parents=True, exist_ok=True)
        response = DwapricesHttpClient(delay_seconds=args.delay).get(args.pdf_url)
        pdf_path.write_bytes(response.content)
        print(f"Downloaded PDF: {pdf_path}")

    reader = PdfReader(str(pdf_path))
    snapshot_text = args.snapshot_date or snapshot_date(reader)
    if not snapshot_text:
        raise SystemExit("Cannot determine PDF snapshot date; pass --snapshot-date")
    snapshot = datetime.strptime(snapshot_text, "%Y-%m-%d").date()

    records, parse_errors = read_pdf_records(pdf_path)
    local_rows = load_meds_csv(args.meds)
    matched, unmatched, ambiguous = match_records(records, local_rows)
    groups = classify_matches(matched, snapshot)

    summary = {
        "generated_at": utc_now_iso(),
        "mode": "production" if args.apply else "dry_run_no_app_data_writes",
        "pdf_path": str(pdf_path),
        "pdf_snapshot_date": snapshot_text,
        "pdf_pages": len(reader.pages),
        "pdf_records": len(records),
        "pdf_parse_errors": len(parse_errors),
        "with_old_price": sum(record["old_price"] is not None for record in records),
        "current_price_only": sum(record["old_price"] is None for record in records),
        "matched_unique_or_resolved": len(matched),
        "unmatched": len(unmatched),
        "ambiguous": len(ambiguous),
        "already_current": len(groups["already_current"]),
        "needs_live_verification": len(groups["needs_live_verification"]),
        "keep_newer_local": len(groups["keep_newer_local"]),
    }
    report = {
        "summary": summary,
        "groups": groups,
        "unmatched": unmatched,
        "ambiguous": ambiguous,
        "parse_errors": parse_errors,
    }
    write_json_atomic(output_dir / "pdf_backfill_report.json", report)
    write_candidates_csv(output_dir / "pdf_backfill_candidates.csv", groups)

    if args.fetch_live:
        candidates = list(groups["needs_live_verification"])
        if args.include_newer:
            candidates.extend(groups["keep_newer_local"])
        verified = verify_candidates(candidates, args.delay, args.max_live)
        write_json_atomic(output_dir / "live_verified_updates.json", verified)
        summary["live_verified"] = len(verified)
        summary["live_failed"] = sum(
            result["verification_status"] == "fetch_failed" for result in verified
        )

        if args.apply:
            live_records = [
                result["live_record"]
                for result in verified
                if result["verification_status"] == "use_live_record"
            ]
            applier = ProductionApplier(
                args.meds,
                sqlite_paths=[args.core_db, args.full_db] if args.sync_sqlite else [],
            )
            apply_report = applier.apply_records(live_records)
            if args.sync_sqlite:
                apply_report["sqlite"] = applier.sync_sqlite()
            if args.d1:
                apply_report["d1"] = sync_rows_to_d1(
                    applier.changed_rows(apply_report["changed_ids"]),
                    required=args.require_d1,
                )
            write_json_atomic(output_dir / "apply_report.json", apply_report)
            summary["apply"] = apply_report

    write_json_atomic(output_dir / "run_summary.json", summary)
    for key, value in summary.items():
        print(f"{key}: {value}")
    print(f"Reports: {output_dir}")
    if not args.apply:
        print("No changes were made to meds.csv, SQLite, or D1.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
