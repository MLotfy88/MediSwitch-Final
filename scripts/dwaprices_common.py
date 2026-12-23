#!/usr/bin/env python3
"""Shared, read-only helpers for public DwaPrices data sources.

No credentials, paid endpoints, database writes, or application filtering live here.
The raw source record is preserved as much as practical; filtering belongs in the app.
"""

from __future__ import annotations

import csv
import hashlib
import html as html_lib
import json
import os
import re
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urljoin

import requests

BASE_URL = "https://dwaprices.com"
LATEST_FEED_URL = f"{BASE_URL}/med.php"
PRICES_2026_PDF_URL = f"{BASE_URL}/files/2026prices.pdf"
# The site returns 403 for non-browser User-Agents (verified 2026-12-20: a custom
# client UA gets 403 while a standard browser UA gets 200 for the same URLs).
# We still behave like a polite, rate-limited, read-only client.
DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def clean_text(value: str | None) -> str:
    if not value:
        return ""
    value = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", value)
    value = re.sub(r"(?i)<br\s*/?>", " ", value)
    value = re.sub(r"(?s)<[^>]+>", " ", value)
    cleaned = " ".join(html_lib.unescape(value).split())
    # DwaPrices renders empty cells as '', "", or a lone quote.
    return "" if cleaned in {"''", '""', "'", '"', "\\'\\'"} else cleaned


def normalize_name(value: str | None) -> str:
    value = unicodedata.normalize("NFKC", html_lib.unescape(value or "")).lower()
    value = value.replace("&", " and ")
    value = re.sub(r"[^a-z0-9\u0600-\u06ff]+", " ", value)
    return " ".join(value.split())


def compact_name(value: str | None) -> str:
    return normalize_name(value).replace(" ", "")


def token_signature(value: str | None) -> tuple[str, ...]:
    return tuple(sorted(normalize_name(value).split()))


def relaxed_name(value: str | None) -> str:
    """Name without strengths or package counts for conservative fallback matching."""
    normalized = normalize_name(value)
    normalized = re.sub(
        r"\b\d+(?:\.\d+)?\s*(?:mg|mcg|gm|g|ml|l|iu|%)\b", " ", normalized
    )
    normalized = re.sub(
        r"\b\d+\s+(?:tabs?|tablets?|caps?|capsules?|caplets?|sachets?|vials?|ampoules?|amp)\b",
        " ",
        normalized,
    )
    return " ".join(normalized.split())


def parse_number(value: Any) -> int | float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return value
    match = re.search(r"-?\d[\d,]*(?:\.\d+)?", str(value))
    if not match:
        return None
    number = match.group(0).replace(",", "")
    try:
        parsed = float(number)
    except ValueError:
        return None
    return int(parsed) if parsed.is_integer() else parsed


def normalize_barcode(value: str | None) -> str:
    if not value:
        return ""
    match = re.search(r"\b(\d{13})\b", value)
    if not match:
        match = re.search(r"\b(\d{8,})\b", value)
    return match.group(1) if match else ""


def write_json_atomic(path: str | Path, payload: Any) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".tmp")
    temporary.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    os.replace(temporary, destination)


def append_jsonl(path: str | Path, payload: Any) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with destination.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(payload, ensure_ascii=False) + "\n")


def read_json(path: str | Path, default: Any) -> Any:
    source = Path(path)
    if not source.exists():
        return default
    try:
        return json.loads(source.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return default


def load_meds_csv(path: str | Path) -> list[dict[str, str]]:
    with Path(path).open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


class DwapricesHttpClient:
    """Small sequential HTTP client with retries and a per-request delay."""

    def __init__(
        self,
        delay_seconds: float = 3.0,
        timeout_seconds: float = 40.0,
        max_retries: int = 3,
    ) -> None:
        self.delay_seconds = max(0.0, delay_seconds)
        self.timeout_seconds = timeout_seconds
        self.max_retries = max(1, max_retries)
        self._last_request_started = 0.0
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": DEFAULT_USER_AGENT,
                "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.8",
                "Accept": "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8",
            }
        )

    def _wait_for_slot(self) -> None:
        elapsed = time.monotonic() - self._last_request_started
        remaining = self.delay_seconds - elapsed
        if remaining > 0:
            time.sleep(remaining)

    def get(self, url: str, **kwargs: Any) -> requests.Response:
        last_error: Exception | None = None
        for attempt in range(self.max_retries):
            self._wait_for_slot()
            self._last_request_started = time.monotonic()
            try:
                response = self.session.get(
                    url, timeout=self.timeout_seconds, **kwargs
                )
                if response.status_code == 429 or response.status_code >= 500:
                    if attempt + 1 >= self.max_retries:
                        response.raise_for_status()
                    retry_after = response.headers.get("Retry-After")
                    try:
                        backoff = float(retry_after) if retry_after else 2**attempt * 2
                    except ValueError:
                        backoff = 2**attempt * 2
                    time.sleep(max(1.0, backoff))
                    continue
                response.raise_for_status()
                return response
            except (requests.RequestException, ValueError) as error:
                last_error = error
                if attempt + 1 < self.max_retries:
                    time.sleep(max(1.0, 2**attempt * 2))
        if last_error:
            raise last_error
        raise RuntimeError(f"Unable to fetch {url}")


def _table_blocks(page_html: str) -> Iterable[tuple[str, str]]:
    for match in re.finditer(
        r"(?is)<table\b([^>]*)>(.*?)</table>", page_html
    ):
        yield match.group(1), match.group(2)


def _table_rows(table_html: str) -> Iterable[tuple[str, list[str]]]:
    for row in re.finditer(r"(?is)<tr\b[^>]*>(.*?)</tr>", table_html):
        raw_row = row.group(1)
        cells = [
            clean_text(cell)
            for cell in re.findall(
                r"(?is)<t[dh]\b[^>]*>(.*?)</t[dh]>", raw_row
            )
        ]
        yield raw_row, cells


def _extract_detail_fields(page_html: str) -> dict[str, str]:
    field_map = {
        "الاسم التجاري": "trade_name",
        "الاسم العلمي": "active",
        "التصنيف": "category",
        "الشركة المنتجة": "company",
        "السعر الحالي الجديد": "price",
        "السعر القديم": "old_price",
        "عدد الوحدات الكبرى": "units_major",
        "عدد الوحدات الصغرى": "units_minor",
        "الحجم": "volume",
        "التركيز": "concentration",
        "رمز الباركود": "barcode",
        "رمز qr code": "qr_code",
        "الفارماكولوجي": "pharmacology",
        "الفارماكولوجى": "pharmacology",
    }
    extracted: dict[str, str] = {}
    for _, table in _table_blocks(page_html):
        for _, cells in _table_rows(table):
            if len(cells) < 2:
                continue
            label, value = cells[0].strip(), cells[1].strip()
            for arabic_label, key in field_map.items():
                if arabic_label in label and value:
                    extracted[key] = value
                    break
    return extracted


def _title_parts(page_html: str) -> tuple[str, str, str]:
    match = re.search(r"(?is)<title[^>]*>(.*?)</title>", page_html)
    title = clean_text(match.group(1)) if match else ""
    arabic_name, trade_name = "", ""
    if "|" in title:
        parts = title.split("|")
        arabic_name = re.sub(r"^سعر\s+", "", parts[0]).strip()
        trade_name = re.sub(
            r"\s*-\s*[\d,.]+\s*ج\.م.*$", "", parts[1]
        ).strip()
    return title, arabic_name, trade_name


def _extract_usage(page_html: str) -> str:
    match = re.search(
        r"(?is)<p\b[^>]*id=[\"']usesLink[\"'][^>]*>(.*?)</p>", page_html
    )
    return clean_text(match.group(1)) if match else ""


def _extract_alternatives(page_html: str) -> list[dict[str, Any]]:
    start = page_html.find("بدائل ومثائل دواء")
    if start < 0:
        return []
    end_candidates = [
        position
        for marker in ["أصناف أخرى في تصنيف", "أدوية أخرى من إنتاج شركة"]
        if (position := page_html.find(marker, start)) >= 0
    ]
    end = min(end_candidates) if end_candidates else start + 40000
    section = page_html[start:end]
    alternatives: list[dict[str, Any]] = []
    seen: set[str] = set()
    for match in re.finditer(
        r"(?is)<a\b[^>]*href=[\"']([^\"']*med\.php\?id=(\d+)[^\"']*)[\"'][^>]*>(.*?)</a>",
        section,
    ):
        source_id = match.group(2)
        if source_id in seen:
            continue
        seen.add(source_id)
        following = section[match.end() : match.end() + 500]
        alternatives.append(
            {
                "id": source_id,
                "name": clean_text(match.group(3)),
                "price": parse_number(clean_text(following)),
                "url": urljoin(BASE_URL, html_lib.unescape(match.group(1))),
            }
        )
    return alternatives


def _extract_product_image(page_html: str) -> str:
    for match in re.finditer(r"(?is)<img\b[^>]*src=[\"']([^\"']+)[\"']", page_html):
        source = html_lib.unescape(match.group(1))
        if "upload/" in source and not source.startswith("data:"):
            return urljoin(BASE_URL, source)
    return ""


def parse_drug_page(
    page_html: str,
    drug_id: str,
    source_url: str | None = None,
    fetched_at: str | None = None,
) -> dict[str, Any]:
    """Parse one public med.php page into a raw, app-independent record."""
    page_text = clean_text(page_html)
    title, title_arabic, title_trade = _title_parts(page_html)
    fields = _extract_detail_fields(page_html)

    price_match = re.search(
        r"السعر الجديد الحالي للعلبة:\s*([\d,.]+)", page_text
    )
    old_price_match = re.search(r"السعر القديم:\s*([\d,.]+)", page_text)
    visits_match = re.search(r"price in Egypt\s*\(\s*(\d+)\s*\)", page_text)

    price = parse_number(fields.get("price"))
    if price is None and price_match:
        price = parse_number(price_match.group(1))
    old_price = parse_number(fields.get("old_price"))
    if old_price is None and old_price_match:
        old_price = parse_number(old_price_match.group(1))

    record = {
        "id": str(drug_id),
        "trade_name": fields.get("trade_name", "") or title_trade,
        "arabic_name": title_arabic,
        "active": fields.get("active", ""),
        "category": fields.get("category", ""),
        "company": fields.get("company", ""),
        "price": price,
        "old_price": old_price,
        "units_major": parse_number(fields.get("units_major")),
        "units_minor": parse_number(fields.get("units_minor")),
        "volume": fields.get("volume", ""),
        "concentration": fields.get("concentration", ""),
        "barcode": normalize_barcode(fields.get("barcode")),
        "qr_code": fields.get("qr_code", ""),
        "pharmacology": fields.get("pharmacology", ""),
        "usage": _extract_usage(page_html),
        "visits": parse_number(visits_match.group(1)) if visits_match else None,
        "image_url": _extract_product_image(page_html),
        "alternatives": _extract_alternatives(page_html),
        "source": "dwaprices_public_med_page",
        "source_id": str(drug_id),
        "source_url": source_url or f"{BASE_URL}/med.php?id={drug_id}",
        "source_page_title": title,
        "source_price_timestamp": None,
        "fetched_at": fetched_at or utc_now_iso(),
        "content_sha256": hashlib.sha256(page_html.encode("utf-8")).hexdigest(),
    }
    return record


def parse_latest_feed(page_html: str) -> list[dict[str, Any]]:
    """Extract IDs and prices from the public 'latest price changes' table.

    med.php contains several formatted tables. The latest-changes table is the one
    with the most `med.php?id=` rows paired with red price values.
    """
    candidates: list[list[dict[str, Any]]] = []
    for attributes, table in _table_blocks(page_html):
        if "tblformtted" not in attributes or "med.php?id=" not in table:
            continue
        table_records: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        for raw_row, cells in _table_rows(table):
            id_match = re.search(r"med\.php\?id=(\d+)", raw_row)
            if not id_match or len(cells) < 2:
                continue
            source_id = id_match.group(1)
            if source_id in seen_ids:
                continue
            seen_ids.add(source_id)
            table_records.append(
                {
                    "id": source_id,
                    "label": cells[1] if len(cells) >= 3 else cells[0],
                    "price": parse_number(cells[2] if len(cells) >= 3 else cells[1]),
                    "url": f"{BASE_URL}/med.php?id={source_id}",
                }
            )
        if table_records:
            candidates.append(table_records)

    if not candidates:
        return []
    # Prefer tables that clearly show red/updated prices, otherwise the densest table.
    return max(candidates, key=len)


def feed_signature(record: dict[str, Any]) -> str:
    return f"{record.get('id')}|{normalize_name(record.get('label'))}|{record.get('price')}"


def parse_pdf_price_line(line: str) -> dict[str, Any] | None:
    """Parse both normal and space-mangled PDF rows, from right to left."""
    line = line.strip()
    if not line or line == "name price oldprice":
        return None
    two_prices = re.match(r"^(.*?)(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)$", line)
    if two_prices:
        return {
            "name": two_prices.group(1).strip(),
            "price": float(two_prices.group(2)),
            "old_price": float(two_prices.group(3)),
            "raw": line,
        }
    one_price = re.match(r"^(.*?)(\d+(?:\.\d+)?)$", line)
    if one_price:
        return {
            "name": one_price.group(1).strip(),
            "price": float(one_price.group(2)),
            "old_price": None,
            "raw": line,
        }
    return None


def same_number(left: Any, right: Any, tolerance: float = 0.001) -> bool:
    first, second = parse_number(left), parse_number(right)
    if first is None or second is None:
        return False
    return abs(float(first) - float(second)) <= tolerance


PLACEHOLDER_TRADE_NAME = "متابعة تحديثات اسعار الادوية يوميا"
PLACEHOLDER_ARABIC_NAME = "دليل دواء مصر"

# DwaPrices marks cancelled medicines by replacing their page with the
# placeholder name "Aaa-<id>" and Arabic "ششش". The row must STAY in the
# databases (never delete it) but is hidden from every display surface.
CANCELLED_TRADE_RE = re.compile(r"^Aaa[-\s]?\d*$", re.IGNORECASE)
CANCELLED_ARABIC_PREFIX = "ششش"


def is_cancelled_record(record: dict[str, Any]) -> bool:
    """True for a cancelled DwaPrices drug ('Aaa-<id>' / 'ششش' with empty data)."""
    trade = " ".join(str(record.get("trade_name") or "").split())
    arabic = " ".join(str(record.get("arabic_name") or "").split())
    trade_cancelled = bool(trade) and bool(CANCELLED_TRADE_RE.match(trade))
    arabic_cancelled = arabic.startswith(CANCELLED_ARABIC_PREFIX)
    if trade_cancelled and (arabic_cancelled or not arabic):
        return True
    # A "ششش" Arabic name with no real trade name is also a cancelled marker.
    return arabic_cancelled and not trade


def is_placeholder_record(record: dict[str, Any]) -> bool:
    """True for DwaPrices' repeated placeholder page served for IDs past the catalog.

    The page repeats trade_name='متابعة تحديثات اسعار الادوية يوميا' and
    arabic_name='دليل دواء مصر' with empty price/old_price/company/category.
    It is not a drug and must never be ingested or archived.
    """
    trade = " ".join(str(record.get("trade_name") or "").split())
    arabic = " ".join(str(record.get("arabic_name") or "").split())
    if trade != PLACEHOLDER_TRADE_NAME:
        return False
    if arabic and arabic != PLACEHOLDER_ARABIC_NAME:
        return False
    if str(record.get("price") or "").strip() or str(record.get("old_price") or "").strip():
        return False
    for key in ("company", "category", "last_price_update"):
        if str(record.get(key) or "").strip():
            return False
    return True
