#!/usr/bin/env python3
"""Build the static web data snapshots served from the Pages build output.

Root cause this fixes: every cold SSR render of a public page used to call the
worker API, which scanned thousands of D1 rows (directory COUNT+LIST scans,
home stats, popular list). A crawler walking the 29k-URL sitemap multiplied
those scans across colos and retries and exhausted D1's free tier (5M rows/day),
which turned every uncached page into a 5xx.

This script converts assets/meds.csv (the same source of truth the daily sync
pushes into D1) into small static JSON files under web/public/data/:

  data/home.json                  home stats + recent + popular + specialty categories
  data/dir/index.json             /drugs letter index (counts)
  data/dir/<letter>/<page>.json   one directory page (48 cards)
  data/drugs/<bucket>.json        drug details + alternative ids (bucket = id // 1000)

The Next.js SSR code reads these through the Pages ASSETS binding (zero D1,
zero worker subrequests) and only falls back to the live worker API when a
snapshot file is missing, so the public site keeps working even while D1 is
over its daily quota.

Run before `npm run build` (deploy-web.yml does this automatically).
Self-contained on purpose: stdlib only, no dwaprices_common import, so the
deploy workflow needs no pip install.
"""

from __future__ import annotations

import csv
import json
import math
import re
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MEDS = ROOT / "assets" / "meds.csv"
OUT = ROOT / "web" / "public" / "data"

# ---------------------------------------------------------------------------
# Visibility rules — keep in sync with scripts/dwaprices_common.py and
# cloudflare-worker/src/worker.js (VISIBLE_DRUGS_SQL). Cancelled ("Aaa-<id>" /
# "ششش") rows and the DwaPrices placeholder page stay in storage but are hidden
# from every public surface, so they are excluded from the snapshots too.
# ---------------------------------------------------------------------------
CANCELLED_TRADE_RE = re.compile(r"^Aaa-\d+$")
CANCELLED_ARABIC_PREFIX = "ششش"
PLACEHOLDER_TRADE_NAME = "متابعة تحديثات اسعار الادوية يوميا"
PLACEHOLDER_ARABIC_NAME = "دليل دواء مصر"


def is_cancelled_record(row: dict) -> bool:
    trade = " ".join(str(row.get("trade_name") or "").split())
    arabic = " ".join(str(row.get("arabic_name") or "").split())
    trade_cancelled = bool(trade) and bool(CANCELLED_TRADE_RE.match(trade))
    arabic_cancelled = arabic.startswith(CANCELLED_ARABIC_PREFIX)
    if trade_cancelled and (arabic_cancelled or not arabic):
        return True
    return arabic_cancelled and not trade


def is_placeholder_record(row: dict) -> bool:
    trade = " ".join(str(row.get("trade_name") or "").split())
    arabic = " ".join(str(row.get("arabic_name") or "").split())
    if trade != PLACEHOLDER_TRADE_NAME:
        return False
    if arabic and arabic != PLACEHOLDER_ARABIC_NAME:
        return False
    if str(row.get("price") or "").strip() or str(row.get("old_price") or "").strip():
        return False
    for key in ("company", "category", "last_price_update"):
        if str(row.get(key) or "").strip():
            return False
    return True


# ---------------------------------------------------------------------------
# Field sets — must match cloudflare-worker/src/worker.js WEB_LIST_FIELDS /
# WEB_DRUG_FIELDS so the static payloads are drop-in replacements.
# ---------------------------------------------------------------------------
LIST_FIELDS = (
    "id", "trade_name", "arabic_name", "active", "company", "price", "old_price",
    "last_price_update", "dosage_form", "dosage_form_ar",
    "has_drug_interaction", "has_food_interaction", "has_disease_interaction",
    "category", "visits",
)
DETAIL_EXTRA_FIELDS = ("unit", "barcode", "concentration", "description")

# Must match DIRECTORY_LETTER_KEYS in web/lib/directory.js + worker.js.
DIRECTORY_LETTER_KEYS = ["0-9", *"abcdefghijklmnopqrstuvwxyz", "other"]
DIRECTORY_PAGE_SIZE = 48
BUCKET_SIZE = 1000


def directory_letter_key(trade_name) -> str:
    text = str(trade_name or "").strip()
    if not text:
        return "other"
    first = text[0]
    if "0" <= first <= "9":
        return "0-9"
    if "A" <= first.upper() <= "Z":
        return first.lower()
    return "other"


def parse_update_date(value) -> str:
    """Mirror dwaprices_web_cache._iso_date: ISO or dd/mm/yyyy -> ISO."""
    text = str(value or "").strip()
    if len(text) == 10 and text[4] == "-" and text[7] == "-":
        return text
    for fmt in ("%d/%m/%Y", "%Y/%m/%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            continue
    return ""


def as_int(value) -> int:
    try:
        return int(str(value).strip() or 0)
    except (TypeError, ValueError):
        return 0


def as_real_or_text(value):
    """Mimic SQLite REAL affinity: numeric strings become numbers."""
    text = str(value or "").strip()
    if not text:
        return ""
    try:
        return float(text)
    except ValueError:
        return text


def compact(value):
    return value if value is not None else ""


def list_card(row: dict) -> dict:
    card = {}
    for field in LIST_FIELDS:
        if field == "id":
            card[field] = row["_id"]
        elif field == "visits":
            card[field] = row["_visits"]
        elif field in ("has_drug_interaction", "has_food_interaction", "has_disease_interaction"):
            card[field] = row["_flags"][field]
        else:
            card[field] = compact(row.get(field))
    return card


def detail_entry(row: dict, alt_ids: list[int]) -> dict:
    entry = list_card(row)
    entry["unit"] = compact(row.get("unit"))
    entry["barcode"] = compact(row.get("barcode"))
    entry["concentration"] = as_real_or_text(row.get("concentration"))
    entry["description"] = compact(row.get("description"))
    entry["alt"] = alt_ids
    return entry


def write_json(path: Path, payload) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8", newline="\n")
    return len(text.encode("utf-8"))


def build_specialty_categories(category_counts: dict[str, int]) -> list[dict]:
    """Map raw category counts to specialty tiles via the worker's own mapper.

    Runs scripts/build_web_categories.mjs (Node is available in CI before the
    Next.js build). On any failure the home snapshot simply omits `categories`
    and the web data layer keeps using the bundled fallback.
    """
    helper = ROOT / "scripts" / "build_web_categories.mjs"
    try:
        proc = subprocess.run(
            ["node", str(helper)],
            input=json.dumps({"category_counts": category_counts}, ensure_ascii=False),
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=60,
            check=True,
        )
        parsed = json.loads(proc.stdout)
        if isinstance(parsed, list):
            return parsed
        raise ValueError("unexpected helper output")
    except Exception as exc:  # pragma: no cover - best effort at build time
        print(
            f"WARN: category snapshot skipped ({exc}); home uses bundled fallback categories",
            file=sys.stderr,
        )
        return []


def main() -> int:
    if not MEDS.exists():
        print(f"SKIP: {MEDS} not found; web falls back to the live API")
        return 0

    now = datetime.now(timezone.utc).replace(microsecond=0)
    generated_at = now.isoformat()
    today_iso = now.date().isoformat()
    today_slash = now.strftime("%d/%m/%Y")

    rows: list[dict] = []
    with MEDS.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            if is_cancelled_record(row) or is_placeholder_record(row):
                continue
            drug_id = str(row.get("id") or "").strip()
            if not drug_id:
                continue
            row["_id"] = int(drug_id)
            row["_visits"] = as_int(row.get("visits"))
            row["_flags"] = {
                "has_drug_interaction": 1 if str(row.get("has_drug_interaction") or "").strip() == "1" else 0,
                "has_food_interaction": 1 if str(row.get("has_food_interaction") or "").strip() == "1" else 0,
                "has_disease_interaction": 1 if str(row.get("has_disease_interaction") or "").strip() == "1" else 0,
            }
            rows.append(row)

    if not rows:
        print("SKIP: no visible rows in meds.csv")
        return 0

    # Alternatives: top 12 per active ingredient by visits (mirrors the worker's
    # handleWebDrug alternatives query: active = ? AND id != ? ORDER BY visits DESC LIMIT 12).
    groups: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        active = str(row.get("active") or "").strip()
        if active:
            groups[active].append(row)
    alt_by_id: dict[int, list[int]] = {}
    for members in groups.values():
        if len(members) < 2:
            continue
        ranked = sorted(members, key=lambda r: (-r["_visits"], r["_id"]))
        ranked_ids = [r["_id"] for r in ranked]
        for row in members:
            own = row["_id"]
            alt_by_id[own] = [drug_id for drug_id in ranked_ids if drug_id != own][:12]

    # ------------------------------------------------------------------
    # Drug detail buckets (id // 1000), keyed by stringified id.
    # ------------------------------------------------------------------
    buckets: dict[int, dict[str, dict]] = defaultdict(dict)
    for row in rows:
        buckets[row["_id"] // BUCKET_SIZE][str(row["_id"])] = detail_entry(
            row, alt_by_id.get(row["_id"], [])
        )

    total_bucket_bytes = 0
    for bucket_index in sorted(buckets):
        total_bucket_bytes += write_json(
            OUT / "drugs" / f"{bucket_index}.json",
            {
                "bucket": bucket_index,
                "generated_at": generated_at,
                "drugs": buckets[bucket_index],
            },
        )

    # ------------------------------------------------------------------
    # A-Z directory: letter counts + every page of 48 cards, ordered by
    # trade_name ASC, id ASC (SQLite BINARY order == Python code-point order).
    # ------------------------------------------------------------------
    letter_rows: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        letter_rows[directory_letter_key(row.get("trade_name"))].append(row)

    letters: list[dict] = []
    total_pages = 0
    total_dir_bytes = 0
    for key in DIRECTORY_LETTER_KEYS:
        members = letter_rows.get(key) or []
        if not members:
            continue
        members.sort(key=lambda r: (str(r.get("trade_name") or ""), r["_id"]))
        letters.append({"key": key, "count": len(members)})
        pages = max(1, math.ceil(len(members) / DIRECTORY_PAGE_SIZE))
        total_pages += pages
        for page in range(1, pages + 1):
            chunk = members[(page - 1) * DIRECTORY_PAGE_SIZE : page * DIRECTORY_PAGE_SIZE]
            total_dir_bytes += write_json(
                OUT / "dir" / key / f"{page}.json",
                {
                    "letter": key,
                    "page": page,
                    "limit": DIRECTORY_PAGE_SIZE,
                    "total": len(members),
                    "total_pages": pages,
                    "drugs": [list_card(row) for row in chunk],
                },
            )
    total_dir_bytes += write_json(
        OUT / "dir" / "index.json",
        {"letters": letters, "total": len(rows)},
    )

    # ------------------------------------------------------------------
    # Home snapshot: stats + newest 12 + most visited 12 + specialty tiles.
    # Categories are computed here so the home page has ZERO worker/D1
    # requests; high_risk/food remain static constants bundled in the web app.
    # ------------------------------------------------------------------
    today_updates = 0
    category_counts: Counter[str] = Counter()
    dated: list[tuple[str, int, dict]] = []
    for row in rows:
        updated = str(row.get("last_price_update") or "").strip()
        if updated in (today_iso, today_slash):
            today_updates += 1
        category = str(row.get("category") or "").strip()
        if category:
            category_counts[category] += 1
        iso = parse_update_date(updated)
        if iso:
            dated.append((iso, row["_id"], row))
    dated.sort(key=lambda item: (item[0], item[1]), reverse=True)
    recent = [list_card(row) for _, _, row in dated[:12]]
    popular = [
        list_card(row)
        for row in sorted(rows, key=lambda r: (-r["_visits"], r["_id"]))[:12]
    ]
    categories = build_specialty_categories(dict(category_counts.most_common()))
    home_bytes = write_json(
        OUT / "home.json",
        {
            "generated_at": generated_at,
            "today_updates": today_updates,
            "total_drugs": len(rows),
            "recent": recent,
            "popular": popular,
            "categories": categories,
        },
    )

    print(
        json.dumps(
            {
                "status": "written",
                "visible_drugs": len(rows),
                "letters": len(letters),
                "directory_pages": total_pages,
                "drug_buckets": len(buckets),
                "drugs_with_alternatives": len(alt_by_id),
                "bytes": {
                    "home": home_bytes,
                    "directory": total_dir_bytes,
                    "drugs": total_bucket_bytes,
                },
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
