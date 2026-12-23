#!/usr/bin/env python3
"""Production upsert helpers for verified public DwaPrices records.

CSV is the source of truth. SQLite and optional D1 updates mirror its enriched rows;
source-empty values never erase useful existing metadata.
"""

from __future__ import annotations

import csv
import os
import re
import shutil
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

from dwaprices_common import is_placeholder_record, same_number, utc_now_iso, write_json_atomic

CSV_COLUMNS = [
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
    "qr_code",
    "pharmacology",
    "usage",
    "visits",
    "concentration",
    "dosage_form",
    "dosage_form_ar",
    "updated_at",
    "indication",
    "mechanism_of_action",
    "pharmacodynamics",
    "data_source_pharmacology",
    "has_drug_interaction",
    "has_food_interaction",
    "has_disease_interaction",
    "description",
    "atc_codes",
    "external_links",
]

DOSAGE_FORMS = {
    "syrup": ("Syrup", "شراب"),
    "suspension": ("Suspension", "معلق"),
    "tablet": ("Tablets", "أقراص"),
    "tab": ("Tablets", "أقراص"),
    "capsule": ("Capsules", "كبسولات"),
    "caps": ("Capsules", "كبسولات"),
    "vial": ("Vial", "فيال"),
    "ampoule": ("Ampoules", "أمبولات"),
    "amp": ("Ampoules", "أمبولات"),
    "injection": ("Injection", "حقن"),
    "cream": ("Cream", "كريم"),
    "ointment": ("Ointment", "مرهم"),
    "gel": ("Gel", "جل"),
    "lotion": ("Lotion", "لوشن"),
    "spray": ("Spray", "بخاخ"),
    "drops": ("Drops", "نقط"),
    "drop": ("Drops", "نقط"),
    "sachet": ("Sachets", "أكياس"),
    "suppository": ("Suppositories", "لبوس"),
    "shampoo": ("Shampoo", "شامبو"),
    "soap": ("Soap", "صابون"),
    "cleanser": ("Cleanser", "منظف"),
    "serum": ("Serum", "سيروم"),
    "patch": ("Patch", "لصقة"),
    "film": ("Film", "فيلم"),
}


def infer_dosage_form(trade_name: str) -> tuple[str, str]:
    lowered = trade_name.lower()
    # Longer/more specific terms first.
    for needle, forms in DOSAGE_FORMS.items():
        if needle in lowered:
            return forms
    return "", ""


def infer_concentration(record: dict[str, Any]) -> str:
    if record.get("concentration"):
        return str(record["concentration"])
    if record.get("volume"):
        return str(record["volume"])
    trade_name = record.get("trade_name", "")
    match = re.search(
        r"(\d+(?:\.\d+)?\s*(?:%|mg|gm|mcg|ml|iu)(?:\s*/\s*(?:ml|mg|gm))?)",
        trade_name,
        re.IGNORECASE,
    )
    return match.group(1).strip() if match else ""


def map_record_to_csv_row(
    record: dict[str, Any], existing: dict[str, str] | None, now: datetime
) -> dict[str, Any]:
    previous = existing or {}
    row: dict[str, Any] = {column: previous.get(column, "") for column in CSV_COLUMNS}
    source_id = str(record.get("source_id") or record.get("id") or previous.get("id", ""))
    row["id"] = int(source_id) if source_id.isdigit() else source_id

    for key in (
        "trade_name",
        "active",
        "category",
        "company",
        "pharmacology",
        "usage",
        "qr_code",
    ):
        value = record.get(key)
        if value is not None and str(value).strip():
            row[key] = str(value).strip()
    if record.get("arabic_name"):
        row["arabic_name"] = record["arabic_name"]
    if record.get("barcode"):
        row["barcode"] = record["barcode"]
    if record.get("visits") is not None:
        row["visits"] = record["visits"]

    concentration = infer_concentration(record)
    if concentration:
        row["concentration"] = concentration
    dosage_form, dosage_form_ar = infer_dosage_form(record.get("trade_name", ""))
    if dosage_form:
        row["dosage_form"] = dosage_form
        row["dosage_form_ar"] = dosage_form_ar
    if record.get("units_major") is not None:
        row["unit"] = record["units_major"]

    source_price = record.get("price")
    old_local_price = previous.get("price", "")
    price_changed = source_price is not None and not same_number(source_price, old_local_price)
    if source_price is not None:
        row["price"] = source_price

    source_old_price = record.get("old_price")
    if price_changed:
        if source_old_price is not None and same_number(source_old_price, 0) is False:
            row["old_price"] = source_old_price
        elif old_local_price:
            row["old_price"] = old_local_price
        elif source_old_price is not None:
            row["old_price"] = source_old_price
        row["last_price_update"] = now.date().isoformat()
    else:
        if source_old_price is not None and not row.get("old_price"):
            row["old_price"] = source_old_price
        if not row.get("last_price_update"):
            row["last_price_update"] = previous.get("last_price_update", "")

    row["updated_at"] = int(now.timestamp())
    return row


def normalized_comparable(row: dict[str, Any]) -> dict[str, str]:
    return {column: str(row.get(column, "") or "") for column in CSV_COLUMNS}


class ProductionApplier:
    def __init__(
        self,
        meds_path: str | Path,
        sqlite_paths: list[Path] | None = None,
        backup: bool = True,
    ) -> None:
        self.meds_path = Path(meds_path)
        self.sqlite_paths = sqlite_paths or []
        self.backup_enabled = backup
        self._backup_done = False
        self.rows = self._load_rows()
        self.index = {str(row["id"]): row for row in self.rows}

    def _load_rows(self) -> list[dict[str, Any]]:
        if not self.meds_path.exists():
            raise FileNotFoundError(self.meds_path)
        with self.meds_path.open(encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            self.fieldnames = list(reader.fieldnames or CSV_COLUMNS)
            for column in CSV_COLUMNS:
                if column not in self.fieldnames:
                    self.fieldnames.append(column)
            # Never keep DwaPrices' repeated placeholder page as a drug row.
            return [row for row in reader if not is_placeholder_record(row)]

    def _backup(self) -> None:
        if self._backup_done or not self.backup_enabled:
            return
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_dir = self.meds_path.parent / "backups"
        backup_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(self.meds_path, backup_dir / f"meds_{stamp}.csv")
        for database in self.sqlite_paths:
            if database.exists():
                shutil.copy2(database, backup_dir / f"{database.stem}_{stamp}{database.suffix}")
        self._backup_done = True

    def apply_records(self, records: list[dict[str, Any]]) -> dict[str, Any]:
        before_count = len(self.index)
        if not records:
            return {
                "before_count": before_count,
                "after_count": before_count,
                "inserted": 0,
                "updated": 0,
                "updated_price": 0,
                "updated_metadata": 0,
                "unchanged": 0,
                "changed_ids": [],
                "details": [],
            }
        self._backup()
        inserted = updated = unchanged = 0
        updated_price = updated_metadata = 0
        changed_ids: list[str] = []
        details: list[dict[str, Any]] = []
        now = datetime.now(timezone.utc)

        for record in records:
            if is_placeholder_record(record):
                continue
            source_id = str(record.get("source_id") or record.get("id") or "").strip()
            if not source_id:
                continue
            existing = self.index.get(source_id)
            previous = dict(existing) if existing is not None else None
            mapped = map_record_to_csv_row(record, existing, now)
            if existing is None:
                inserted += 1
                status = "new"
            else:
                # updated_at is a change marker, not a reason to mark every row changed.
                mapped["updated_at"] = existing.get("updated_at", 0)
                if normalized_comparable(mapped) == normalized_comparable(existing):
                    unchanged += 1
                    continue
                mapped["updated_at"] = int(now.timestamp())
                updated += 1
                # Distinguish a real price change from metadata-only enrichment
                # (filling previously-empty fields like old_price/unit/barcode).
                price_moved = not same_number(
                    str(previous.get("price", "") or ""),
                    str(mapped.get("price", "") or ""),
                )
                status = "price-change" if price_moved else "metadata-update"
                if price_moved:
                    updated_price += 1
                else:
                    updated_metadata += 1
            self.index[source_id] = mapped
            changed_ids.append(source_id)
            details.append(
                {
                    "status": status,
                    "id": source_id,
                    "trade_name": mapped.get("trade_name", ""),
                    "arabic_name": mapped.get("arabic_name", ""),
                    "previous_price": (previous or {}).get("price", ""),
                    "new_price": mapped.get("price", ""),
                    "previous_old_price": (previous or {}).get("old_price", ""),
                    "new_old_price": mapped.get("old_price", ""),
                    "previous_last_price_update": (previous or {}).get(
                        "last_price_update", ""
                    ),
                    "new_last_price_update": mapped.get("last_price_update", ""),
                    "source_price": record.get("price"),
                    "source_old_price": record.get("old_price"),
                    "source_url": record.get("source_url", ""),
                }
            )

        self.rows = list(self.index.values())
        self.rows.sort(key=lambda row: int(row["id"]) if str(row["id"]).isdigit() else str(row["id"]))
        self._write_csv_atomic()
        return {
            "before_count": before_count,
            "after_count": len(self.index),
            "inserted": inserted,
            "updated": updated,
            "updated_price": updated_price,
            "updated_metadata": updated_metadata,
            "unchanged": unchanged,
            "changed_ids": changed_ids,
            "details": details,
        }

    def _write_csv_atomic(self) -> None:
        temporary = self.meds_path.with_suffix(self.meds_path.suffix + ".tmp")
        with temporary.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=self.fieldnames, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(self.rows)
        os.replace(temporary, self.meds_path)

    def sync_sqlite(self, ids: list[str] | None = None) -> list[dict[str, Any]]:
        """Mirror rows into the bundled SQLite DBs.

        When ``ids`` is given only those rows are upserted, so an unchanged
        refresh does not rewrite the whole database file.
        """
        reports: list[dict[str, Any]] = []
        self._backup()
        target_rows = self.rows if ids is None else self.changed_rows(ids)
        for database in self.sqlite_paths:
            if not database.exists():
                reports.append({"database": str(database), "status": "missing"})
                continue
            connection = sqlite3.connect(database)
            try:
                placeholders = ",".join("?" for _ in CSV_COLUMNS)
                updates = ",".join(
                    f"{column}=excluded.{column}" for column in CSV_COLUMNS if column != "id"
                )
                sql = (
                    f"INSERT INTO drugs ({','.join(CSV_COLUMNS)}) VALUES ({placeholders}) "
                    f"ON CONFLICT(id) DO UPDATE SET {updates}"
                )
                with connection:
                    if target_rows:
                        connection.executemany(
                            sql,
                            [
                                tuple(row.get(column, "") for column in CSV_COLUMNS)
                                for row in target_rows
                            ],
                        )
                    count = connection.execute("SELECT COUNT(*) FROM drugs").fetchone()[0]
                reports.append(
                    {
                        "database": str(database),
                        "status": "synced",
                        "drugs": count,
                        "rows_updated": len(target_rows),
                    }
                )
            finally:
                connection.close()
        return reports

    def changed_rows(self, changed_ids: list[str]) -> list[dict[str, Any]]:
        return [self.index[source_id] for source_id in changed_ids if source_id in self.index]


def _sql_value(value: Any) -> str:
    if value is None or value == "":
        return "NULL"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def sync_rows_to_d1(
    rows: list[dict[str, Any]],
    required: bool = False,
    batch_size: int = 20,
) -> dict[str, Any]:
    """Optional D1 upsert using environment secrets, never source-code credentials."""
    token = os.getenv("CF_API_TOKEN") or os.getenv("CLOUDFLARE_API_TOKEN")
    account = os.getenv("CF_ACCOUNT_ID") or os.getenv("CLOUDFLARE_ACCOUNT_ID") or "9f7fd7dfef294f26d47d62df34726367"
    database = os.getenv("CF_D1_DB_ID") or "77da23cd-a8cc-40bf-9c0f-f0effe7eeaa0"
    if not token:
        if required:
            raise RuntimeError("Set CF_API_TOKEN or CLOUDFLARE_API_TOKEN before --d1")
        return {"status": "skipped_missing_api_token", "batches": 0}
    if not rows:
        return {"status": "no_changes", "batches": 0}

    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    updates = ",".join(f"{column}=excluded.{column}" for column in CSV_COLUMNS if column != "id")
    batches = 0
    for start in range(0, len(rows), batch_size):
        statements: list[str] = []
        for row in rows[start : start + batch_size]:
            values = ",".join(_sql_value(row.get(column)) for column in CSV_COLUMNS)
            statements.append(
                f"INSERT INTO drugs ({','.join(CSV_COLUMNS)}) VALUES ({values}) "
                f"ON CONFLICT(id) DO UPDATE SET {updates};"
            )
        response = requests.post(url, headers=headers, json={"sql": "\n".join(statements)}, timeout=60)
        payload = response.json() if response.content else {}
        if response.status_code >= 400 or not payload.get("success", False):
            raise RuntimeError(f"D1 batch {batches + 1} failed: HTTP {response.status_code} {str(payload)[:800]}")
        batches += 1
        time.sleep(0.2)
    return {
        "status": "synced",
        "batches": batches,
        "records": len(rows),
        "ids": [str(row.get("id")) for row in rows],
    }


def write_apply_report(path: str | Path, report: dict[str, Any]) -> None:
    report = dict(report)
    report.setdefault("generated_at", utc_now_iso())
    write_json_atomic(path, report)
