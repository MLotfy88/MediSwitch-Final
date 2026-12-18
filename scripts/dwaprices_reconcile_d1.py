#!/usr/bin/env python3
"""Add only CSV IDs missing from D1; never delete remote records."""

from __future__ import annotations

import argparse
import os
from pathlib import Path

import requests

from dwaprices_apply import sync_rows_to_d1
from dwaprices_common import load_meds_csv, write_json_atomic

ROOT = Path(__file__).resolve().parents[1]


def d1_ids() -> set[str]:
    token = os.getenv("CF_API_TOKEN") or os.getenv("CLOUDFLARE_API_TOKEN")
    if not token:
        raise RuntimeError("Set CF_API_TOKEN or CLOUDFLARE_API_TOKEN")
    account = os.getenv("CF_ACCOUNT_ID") or os.getenv("CLOUDFLARE_ACCOUNT_ID") or "9f7fd7dfef294f26d47d62df34726367"
    database = os.getenv("CF_D1_DB_ID") or "77da23cd-a8cc-40bf-9c0f-f0effe7eeaa0"
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
    response = requests.post(
        url,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json={"sql": "SELECT id FROM drugs"},
        timeout=90,
    )
    payload = response.json()
    if response.status_code >= 400 or not payload.get("success", False):
        raise RuntimeError(f"Unable to read D1 IDs: HTTP {response.status_code} {str(payload)[:800]}")
    result = payload.get("result") or []
    rows = result[0].get("results", []) if result else []
    return {str(row["id"]) for row in rows}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--meds", type=Path, default=ROOT / "assets" / "meds.csv")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--output", type=Path, default=ROOT / "reports" / "dwaprices" / "d1_reconciliation.json")
    args = parser.parse_args()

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
    else:
        print("Dry-run only; no D1 changes.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
