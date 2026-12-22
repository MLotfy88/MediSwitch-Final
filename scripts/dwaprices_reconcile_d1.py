#!/usr/bin/env python3
"""Add only CSV IDs missing from D1; never delete remote records.

Full reconciliation reads every D1 id (~30k row reads), which is expensive on
the free tier. Use --throttle-hours N to make the script cheap to call on every
run: it checks a timestamp marker in D1's app_config (1 row read) and skips the
full pass unless the last one is older than N hours. After a successful apply
the marker is refreshed.
"""

from __future__ import annotations

import argparse
import os
import time
from pathlib import Path

import requests

from dwaprices_apply import sync_rows_to_d1
from dwaprices_common import load_meds_csv, write_json_atomic

ROOT = Path(__file__).resolve().parents[1]

MARKER_KEY = "last_full_reconcile_at"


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


def d1_ids() -> set[str]:
    rows = d1_query("SELECT id FROM drugs")
    return {str(row["id"]) for row in rows}


def reconcile_marker_age_hours() -> float | None:
    """Read the last-full-reconcile marker (cheap: app_config is tiny)."""
    try:
        rows = d1_query("SELECT value FROM app_config WHERE key = ?", [MARKER_KEY])
        if not rows:
            return None
        value = float(rows[0].get("value") or 0)
        if value <= 0:
            return None
        return (time.time() - value) / 3600.0
    except Exception:
        return None  # fail open: run the full reconcile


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
    parser.add_argument("--output", type=Path, default=ROOT / "reports" / "dwaprices" / "d1_reconciliation.json")
    args = parser.parse_args()

    if args.throttle_hours > 0:
        age = reconcile_marker_age_hours()
        if age is not None and age < args.throttle_hours:
            print(f"reconcile_skipped: last full reconcile was {age:.1f}h ago (< {args.throttle_hours}h)")
            print("local_csv_drugs: (skipped)")
            return 0

    rows = load_meds_csv(args.meds)
    local_by_id = {str(row["id"]): row for row in rows}
    remote_ids = d1_ids()
    missing = [row for source_id, row in local_by_id.items() if source_id not in remote_ids]
    extra = sorted(remote_ids - set(local_by_id), key=lambda value: int(value) if value.isdigit() else value)

    report = {
        "local_csv_drugs": len(local_by_id),
        "remote_d1_drugs": len(remote_ids),
        "missing_from_d1": len(missing),
        "extra_in_d1_not_deleted": len(extra),
        "missing_ids": [row["id"] for row in missing],
        "extra_ids": extra,
    }
    write_json_atomic(args.output, report)
    for key, value in report.items():
        if key not in {"missing_ids", "extra_ids"}:
            print(f"{key}: {value}")
    print(f"missing_ids: {report['missing_ids']}")
    print(f"extra_ids: {report['extra_ids']}")

    if args.apply:
        result = sync_rows_to_d1(missing, required=True)
        print(f"D1 apply: {result}")
        report["apply"] = result
        write_json_atomic(args.output, report)
        touch_reconcile_marker()
    else:
        print("Dry-run only; no D1 changes.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
