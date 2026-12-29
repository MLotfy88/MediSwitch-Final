#!/usr/bin/env python3
"""Precomputed web cache stored in D1 app_config (key: web_cache).

D1's free tier bills every row scanned by a query. The public web home page
needs stats, the newest medicines, category counts and interaction highlights;
computing those live would scan the whole drugs table per edge cache miss.
Instead the sweeper/reconciler writes one small JSON document into
``app_config`` and the worker serves every home endpoint from that single row.

Everything here is best-effort: a failed cache write must never fail a sweep.
"""

from __future__ import annotations

import json
import os
from collections import Counter
from datetime import datetime, timezone
from typing import Any

import requests

from dwaprices_common import is_cancelled_record, is_placeholder_record

WEB_CACHE_KEY = "web_cache"
WEB_RECENT_LIMIT = 12
# Complete "other" (non-Latin-named) list is tiny and stored in web_cache so
# /drugs/other never needs a full-table GLOB scan; cap only as a safety net.
WEB_OTHER_DRUGS_LIMIT = 100
# Must match DIRECTORY_LETTER_KEYS in cloudflare-worker/src/worker.js and the
# public /drugs directory pages (so the sitemap lists exactly the real pages).
DIRECTORY_LETTER_KEYS = ["0-9", *"abcdefghijklmnopqrstuvwxyz", "other"]


def directory_letter_key(trade_name: Any) -> str:
    text = str(trade_name or "").strip()
    if not text:
        return "other"
    first = text[0]
    if "0" <= first <= "9":
        return "0-9"
    if "A" <= first.upper() <= "Z":
        return first.lower()
    return "other"

RECENT_FIELDS = (
    "id",
    "trade_name",
    "arabic_name",
    "active",
    "company",
    "price",
    "old_price",
    "last_price_update",
    "dosage_form",
    "dosage_form_ar",
    "category",
    "visits",
    "has_drug_interaction",
    "has_food_interaction",
    "has_disease_interaction",
)


def _env() -> tuple[str, str, str] | None:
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


def _iso_date(value: Any) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    if len(text) == 10 and text[4] == "-" and text[7] == "-":
        return text
    for fmt in ("%d/%m/%Y", "%Y/%m/%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    return ""


def _id_int(value: Any) -> int:
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return 0


def build_web_cache(
    rows: list[dict[str, Any]],
    total_drugs: int | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Build the compact home payload from the full CSV rows.

    Cancelled drugs ("Aaa-<id>" / "ششش") stay in the databases but are hidden
    from every displayed number and list.
    """
    now = now or datetime.now(timezone.utc)
    today_iso = now.date().isoformat()
    today_slash = now.strftime("%d/%m/%Y")

    rows = [
        row
        for row in rows
        if not is_cancelled_record(row) and not is_placeholder_record(row)
    ]
    today_updates = 0
    category_counts: Counter[str] = Counter()
    letter_counts: Counter[str] = Counter()
    other_rows: list[dict[str, Any]] = []
    dated: list[tuple[str, int, dict[str, Any]]] = []
    max_updated_at = 0

    for row in rows:
        updated = str(row.get("last_price_update") or "").strip()
        if updated in (today_iso, today_slash):
            today_updates += 1
        letter_key = directory_letter_key(row.get("trade_name"))
        letter_counts[letter_key] += 1
        if letter_key == "other":
            other_rows.append(row)
        category = str(row.get("category") or "").strip()
        if category:
            category_counts[category] += 1
        try:
            stamp = int(float(str(row.get("updated_at") or "0").strip() or 0))
            if stamp > max_updated_at:
                max_updated_at = stamp
        except (TypeError, ValueError):
            pass
        iso = _iso_date(updated)
        if iso:
            dated.append((iso, _id_int(row.get("id")), row))

    dated.sort(key=lambda item: (item[0], item[1]), reverse=True)
    recent = [
        {field: (row.get(field) if row.get(field) is not None else "") for field in RECENT_FIELDS}
        for _, _, row in dated[:WEB_RECENT_LIMIT]
    ]
    # Sorted the same way as the directory listing (trade_name ASC, id ASC).
    other_rows.sort(key=lambda row: (str(row.get("trade_name") or ""), _id_int(row.get("id"))))
    other_drugs = [
        {field: (row.get(field) if row.get(field) is not None else "") for field in RECENT_FIELDS}
        for row in other_rows[:WEB_OTHER_DRUGS_LIMIT]
    ]

    return {
        "generated_at": now.replace(microsecond=0).isoformat(),
        "stats": {
            "today_updates": today_updates,
            # Visible drugs only (cancelled "Aaa" rows are excluded above).
            "total_drugs": len(rows),
        },
        # Cheap server-side answer for /api/sync/version (1 row read, no scan).
        "sync_version": max_updated_at,
        "recent": recent,
        "category_counts": dict(category_counts.most_common()),
        # Letter counts for the public /drugs A-Z directory pages.
        "letter_counts": {
            key: letter_counts[key]
            for key in DIRECTORY_LETTER_KEYS
            if letter_counts.get(key)
        },
        # Complete "other" listing (Arabic-named items). Without this the
        # worker's GLOB "[^A-Za-z0-9]*" filter scans the whole drugs table on
        # every cache miss; the daily sync keeps this list fresh.
        "other_drugs": other_drugs,
    }


def push_web_cache(
    rows: list[dict[str, Any]],
    total_drugs: int | None = None,
    timeout: int = 60,
) -> dict[str, Any]:
    """Write the precomputed cache into D1 app_config (1 row write, 0 scans)."""
    env = _env()
    if env is None:
        return {"status": "skipped_missing_api_token"}
    token, account, database = env
    cache = build_web_cache(rows, total_drugs=total_drugs)
    value = json.dumps(cache, ensure_ascii=False, separators=(",", ":"))
    url = f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
    payload = {
        "sql": (
            "INSERT INTO app_config (key, value, updated_at) VALUES (?, ?, unixepoch('now')) "
            "ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = unixepoch('now')"
        ),
        "params": [WEB_CACHE_KEY, value, value],
    }
    try:
        response = requests.post(
            url,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json=payload,
            timeout=timeout,
        )
        data = response.json() if response.content else {}
        if response.status_code >= 400 or not data.get("success", False):
            return {
                "status": "error",
                "error": f"HTTP {response.status_code} {str(data)[:300]}",
            }
        return {
            "status": "written",
            "total_drugs": cache["stats"]["total_drugs"],
            "today_updates": cache["stats"]["today_updates"],
            "recent": len(cache["recent"]),
            "categories": len(cache["category_counts"]),
            "bytes": len(value.encode("utf-8")),
        }
    except Exception as error:  # pragma: no cover - network/best-effort
        return {"status": "error", "error": str(error)[:300]}
