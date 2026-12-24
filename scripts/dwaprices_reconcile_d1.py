#!/usr/bin/env python3
"""Reconcile D1 with meds.csv: insert missing IDs and update drifted rows.

The full pass reads every D1 drug row (one column set = ~33k rows read, which
is why it is throttled). It compares the dynamic/content columns against the
CSV so changes that happened while D1 was unavailable (e.g. free-tier quota)
are healed in one pass — not only missing IDs. It never deletes remote rows.

Use --throttle-hours N to make the script cheap to call on every run: it checks
a timestamp marker in D1's app_config (1 row read) and skips the full pass
unless the last one is older than N hours. After a successful apply the marker
is refreshed and the single-row ``web_cache`` used by the public web worker is
rebuilt.
"""

from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path
from typing import Any

import requests

from dwaprices_apply import sync_rows_to_d1
from dwaprices_common import load_meds_csv, same_number, utc_now_iso, write_json_atomic
from dwaprices_web_cache import push_web_cache

ROOT = Path(__file__).resolve().parents[1]

MARKER_KEY = "last_full_reconcile_at"

# Columns compared against D1 during the full pass. Selecting more columns is
# free in D1 (billing is per row scanned, not per column), so we cover every
# field the public web/app can show.
STRING_FIELDS = (
    "trade_name",
    "arabic_name",
    "active",
    "category",
    "company",
    "last_price_update",
    "unit",
    "barcode",
    "dosage_form",
    "dosage_form_ar",
    "concentration",
)
NUMBER_FIELDS = ("price", "old_price")
INTEGER_FIELDS = (
    "visits",
    "has_drug_interaction",
    "has_food_interaction",
    "has_disease_interaction",
)
COMPARE_FIELDS = STRING_FIELDS + NUMBER_FIELDS + INTEGER_FIELDS
SELECT_FIELDS = ("id",) + COMPARE_FIELDS

REQUIRED_INDEXES = (
    ("idx_active", "CREATE INDEX IF NOT EXISTS idx_active ON drugs(active)"),
    ("idx_drugs_category_visits", "CREATE INDEX IF NOT EXISTS idx_drugs_category_visits ON drugs(category, visits DESC)"),
    ("idx_drugs_visits", "CREATE INDEX IF NOT EXISTS idx_drugs_visits ON drugs(visits DESC)"),
    ("idx_updated_at", "CREATE INDEX IF NOT EXISTS idx_updated_at ON drugs(updated_at)"),
)


def _env() -> tuple[str, str, str]:
    token = os.getenv("CF_API_TOKEN") or os.getenv("CLOUDFLARE_API_TOKEN")
    if not token:
        raise RuntimeError("Set CF_API_TOKEN or CLOUDFLARE_API_TOKEN")
    account = os.getenv("CF_ACCOUNT_ID") or os.getenv("CLOUDFLARE_ACCOUNT_ID") or "9f7fd7dfef294f26d47d62df34726367"
    database = os.getenv("CF_D1_DB_ID") or "77da23cd-a8cc-40bf-9c0f-f0effe7eeaa0"
    return token, account, database


def d1_query(sql: str, params: list | None = None) -> list[dict]:
    token, account, database = _env()
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
    payload = {"sql": sql}
    if params:
        payload["params"] = params
    response = requests.post(
        url,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json=payload,
        timeout=90,
    )
    data = response.json()
    if response.status_code >= 400 or not data.get("success", False):
        raise RuntimeError(f"D1 query failed: HTTP {response.status_code} {str(data)[:500]}")
    result = data.get("result") or []
    return result[0].get("results", []) if result else []


def d1_ids_and_rows() -> tuple[set[str], dict[str, dict[str, Any]]]:
    rows = d1_query(f"SELECT {', '.join(SELECT_FIELDS)} FROM drugs")
    by_id: dict[str, dict[str, Any]] = {}
    for row in rows:
        by_id[str(row.get("id"))] = row
    return set(by_id), by_id


def _text(value: Any) -> str:
    return "" if value is None else str(value).strip()


def _same_number(left: Any, right: Any) -> bool:
    if _text(left) == "" and _text(right) == "":
        return True
    try:
        return same_number(_text(left), _text(right))
    except Exception:
        return _text(left) == _text(right)


def _same_int(left: Any, right: Any) -> bool:
    def _as_int(value: Any) -> int | None:
        text = _text(value)
        if text == "":
            return 0
        try:
            return int(float(text))
        except ValueError:
            return None

    a, b = _as_int(left), _as_int(right)
    if a is None or b is None:
        return _text(left) == _text(right)
    return a == b


def row_differs(remote: dict[str, Any], local: dict[str, Any]) -> list[str]:
    differing: list[str] = []
    for field in STRING_FIELDS:
        if _text(remote.get(field)) != _text(local.get(field)):
            differing.append(field)
    for field in NUMBER_FIELDS:
        if not _same_number(remote.get(field), local.get(field)):
            differing.append(field)
    for field in INTEGER_FIELDS:
        if not _same_int(remote.get(field), local.get(field)):
            differing.append(field)
    return differing


def ensure_indexes() -> list[str]:
    """Create the worker's hot-path indexes only when they are missing."""
    existing = {
        str(row.get("name"))
        for row in d1_query("SELECT name FROM sqlite_master WHERE type = 'index'")
    }
    created: list[str] = []
    for name, sql in REQUIRED_INDEXES:
        if name in existing:
            continue
        try:
            d1_query(sql)
            created.append(name)
        except Exception as error:
            print(f"WARN: could not create index {name}: {error}")
    return created


def reconcile_marker_age_hours() -> tuple[str, float | None]:
    """Read the last-full-reconcile marker (cheap: app_config is tiny).

    Returns ("ok", age_hours), ("none", None) when no marker exists, or
    ("error", None) when D1 itself is unreachable (quota/outage).
    """
    try:
        rows = d1_query("SELECT value FROM app_config WHERE key = ?", [MARKER_KEY])
    except Exception:
        return "error", None
    if not rows:
        return "none", None
    try:
        value = float(rows[0].get("value") or 0)
    except (TypeError, ValueError):
        return "none", None
    if value <= 0:
        return "none", None
    return "ok", (time.time() - value) / 3600.0


def pending_queue_ids(pending_path: Path) -> list[str]:
    """IDs waiting for a D1 upsert from the sweeper (empty when caught up)."""
    if not pending_path.exists():
        return []
    try:
        data = json.loads(pending_path.read_text(encoding="utf-8"))
        return [str(item) for item in (data.get("ids") or [])]
    except Exception:
        return []


def touch_reconcile_marker() -> None:
    try:
        now = str(int(time.time()))
        d1_query(
            "INSERT INTO app_config (key, value, updated_at) VALUES (?, ?, unixepoch('now')) "
            "ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = unixepoch('now')",
            [MARKER_KEY, now, now],
        )
    except Exception as error:
        print(f"WARN: could not write reconcile marker: {error}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument(
        "--throttle-hours",
        type=int,
        default=0,
        help="Skip the full reconcile if one ran within this many hours.",
    )
    parser.add_argument(
        "--create-indexes",
        action="store_true",
        help="Create missing hot-path indexes (costs rows written on first build).",
    )
    parser.add_argument(
        "--pending",
        type=Path,
        default=ROOT / "reports" / "dwaprices" / "backfill" / "d1_pending.json",
        help="Sweeper D1 retry queue; while non-empty the full pass is skipped.",
    )
    parser.add_argument("--output", type=Path, default=ROOT / "reports" / "dwaprices" / "d1_reconciliation.json")
    args = parser.parse_args()

    if args.throttle_hours > 0:
        state, age = reconcile_marker_age_hours()
        if state == "error":
            print("reconcile_skipped: D1 is unavailable (quota or outage); will retry later")
            return 0
        if state == "ok" and age is not None and age < args.throttle_hours:
            print(f"reconcile_skipped: last full reconcile was {age:.1f}h ago (< {args.throttle_hours}h)")
            print("local_csv_drugs: (skipped)")
            return 0

    pending_ids = pending_queue_ids(args.pending)
    if pending_ids:
        # Drain the sweeper's retry queue from the CSV (newest data wins) instead
        # of skipping forever: a disabled sweeper used to leave this queue
        # non-empty and block every full reconcile indefinitely.
        rows = load_meds_csv(args.meds)
        by_id = {str(row["id"]): row for row in rows}
        pending_rows = [by_id[source_id] for source_id in pending_ids if source_id in by_id]
        if not args.apply:
            print(f"pending_dry_run: {len(pending_rows)} of {len(pending_ids)} queued IDs found in CSV")
            return 0
        try:
            result = sync_rows_to_d1(pending_rows, required=True)
            result.pop("ids", None)
        except Exception as error:
            print(f"reconcile_skipped: {len(pending_ids)} pending IDs; D1 retry failed ({str(error)[:300]})")
            return 0
        write_json_atomic(
            args.pending,
            {"ids": [], "updated_at": utc_now_iso(), "pending_drained": len(pending_rows)},
        )
        print(f"pending_drained: {len(pending_rows)} rows -> D1 {result}")
        print(f"web_cache: {push_web_cache(rows)}")
        return 0

    rows = load_meds_csv(args.meds)
    local_by_id = {str(row["id"]): row for row in rows}
    try:
        remote_ids, remote_rows = d1_ids_and_rows()
    except Exception as error:
        print(f"reconcile_skipped: D1 is unavailable ({str(error)[:300]})")
        print("local_csv_drugs: (skipped)")
        return 0
    missing = [row for source_id, row in local_by_id.items() if source_id not in remote_ids]

    drifted: list[dict[str, Any]] = []
    drifted_fields: dict[str, int] = {}
    for source_id, local_row in local_by_id.items():
        remote = remote_rows.get(source_id)
        if remote is None:
            continue
        fields = row_differs(remote, local_row)
        if fields:
            drifted.append(local_row)
            for field in fields:
                drifted_fields[field] = drifted_fields.get(field, 0) + 1

    extra = sorted(remote_ids - set(local_by_id), key=lambda value: int(value) if value.isdigit() else value)
    to_sync = missing + drifted

    report: dict[str, Any] = {
        "local_csv_drugs": len(local_by_id),
        "remote_d1_drugs": len(remote_ids),
        "missing_from_d1": len(missing),
        "changed_in_d1": len(drifted),
        "changed_fields": dict(sorted(drifted_fields.items(), key=lambda item: -item[1])),
        "to_sync_total": len(to_sync),
        "extra_in_d1_not_deleted": len(extra),
        "missing_ids": [row["id"] for row in missing[:100]],
        "changed_ids": [row["id"] for row in drifted[:100]],
        "extra_ids": extra,
    }
    write_json_atomic(args.output, report)
    for key, value in report.items():
        if key not in {"missing_ids", "changed_ids", "extra_ids"}:
            print(f"{key}: {value}")
    print(f"missing_ids (first 100): {report['missing_ids']}")
    print(f"changed_ids (first 100): {report['changed_ids']}")
    print(f"extra_ids: {report['extra_ids']}")

    if args.apply:
        indexes: list[str] = []
        if args.create_indexes:
            try:
                indexes = ensure_indexes()
            except Exception as error:
                print(f"WARN: index check failed: {str(error)[:200]}")
        report["indexes_created"] = indexes
        print(f"indexes_created: {indexes}")
        total_after = len(remote_ids | set(local_by_id))
        try:
            result = sync_rows_to_d1(to_sync, required=True)
            result.pop("ids", None)
            print(f"D1 apply: {result}")
            report["apply"] = result
        except Exception as error:
            report["apply"] = {"status": "error", "error": str(error)[:500]}
            print(f"WARN: D1 apply failed: {str(error)[:300]}")
        report["web_cache"] = push_web_cache(rows, total_drugs=total_after)
        report["remote_d1_drugs_after"] = total_after
        print(f"web_cache: {report['web_cache']}")
        write_json_atomic(args.output, report)
        if (report.get("apply") or {}).get("status") != "error":
            touch_reconcile_marker()
    else:
        print("Dry-run only; no D1 changes.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
