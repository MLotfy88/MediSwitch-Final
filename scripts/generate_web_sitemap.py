#!/usr/bin/env python3
"""Generate web/public/sitemap.xml from assets/meds.csv + migrated blog articles.

Serving the sitemap as a static file avoids the worker having to scan the whole
D1 drug table whenever a crawler requests /sitemap.xml. Includes static pages,
tool pages, content archives, A-Z directory pages, blog articles, FAQ answer
pages and all visible drug pages. Hub pages are listed before the detail URLs
they link to.
"""

from __future__ import annotations

import csv
import json
import math
import os
import re
from collections import Counter
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape

from dwaprices_common import is_cancelled_record, is_placeholder_record

ROOT = Path(__file__).resolve().parents[1]
MEDS = ROOT / "assets" / "meds.csv"
BLOG_SLUGS = ROOT / "scripts" / "blog" / "blog_slugs.json"
FAQ_SLUGS = ROOT / "scripts" / "faqs" / "faq_slugs.json"
POSTS = ROOT / "web" / "lib" / "posts.js"  # legacy fallback if the migration index is absent
OUTPUT = ROOT / "web" / "public" / "sitemap.xml"
SITE_URL = (os.getenv("NEXT_PUBLIC_SITE_URL") or "https://mediswitch-web.pages.dev").rstrip("/")
SLUG_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")
# Must match DIRECTORY_PAGE_SIZE in cloudflare-worker/src/worker.js and
# DIRECTORY_LETTER_KEYS / directoryLetterKey in both worker.js and web/lib/directory.js.
DIRECTORY_PAGE_SIZE = 48
DIRECTORY_LETTER_KEYS = ["0-9", *"abcdefghijklmnopqrstuvwxyz", "other"]


def directory_letter_key(trade_name: object) -> str:
    text = str(trade_name or "").strip()
    if not text:
        return "other"
    first = text[0]
    if "0" <= first <= "9":
        return "0-9"
    if "A" <= first.upper() <= "Z":
        return first.lower()
    return "other"


def parse_legacy_posts() -> list[tuple[str, str]]:
    if not POSTS.exists():
        return []
    text = POSTS.read_text(encoding="utf-8")
    slugs = re.findall(r'slug:\s*"([^"]+)"', text)
    dates = re.findall(r'date:\s*"([^"]+)"', text)
    return [(slug, dates[index] if index < len(dates) else "") for index, slug in enumerate(slugs)]


def parse_blog_slugs() -> list[tuple[str, str]]:
    entries: list[tuple[object, object]] = []
    if BLOG_SLUGS.exists():
        try:
            raw = json.loads(BLOG_SLUGS.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            raw = []
        if isinstance(raw, list):
            for item in raw:
                if isinstance(item, (list, tuple)) and len(item) >= 2:
                    entries.append((item[0], item[1]))
                elif isinstance(item, dict):
                    entries.append((item.get("slug"), item.get("date") or item.get("published_at")))
    if not entries:
        entries = parse_legacy_posts()

    today = date.today().isoformat()
    seen: set[str] = set()
    result: list[tuple[str, str]] = []
    for raw_slug, raw_date in entries:
        slug = str(raw_slug or "").strip()
        if not SLUG_RE.fullmatch(slug) or slug in seen:
            continue
        seen.add(slug)
        lastmod = str(raw_date or "").strip()[:10]
        if not DATE_RE.fullmatch(lastmod):
            lastmod = today
        result.append((slug, lastmod))
    return result


def parse_faq_slugs() -> list[tuple[str, str]]:
    entries: list[tuple[object, object]] = []
    if FAQ_SLUGS.exists():
        try:
            raw = json.loads(FAQ_SLUGS.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            raw = []
        if isinstance(raw, list):
            for item in raw:
                if isinstance(item, dict):
                    entries.append((item.get("slug"), item.get("date") or item.get("updated_at")))

    today = date.today().isoformat()
    seen: set[str] = set()
    result: list[tuple[str, str]] = []
    for raw_slug, raw_date in entries:
        slug = str(raw_slug or "").strip()
        if not SLUG_RE.fullmatch(slug) or slug in seen:
            continue
        seen.add(slug)
        lastmod = str(raw_date or "").strip()[:10]
        if not DATE_RE.fullmatch(lastmod):
            lastmod = today
        result.append((slug, lastmod))
    return result


def main() -> int:
    today = date.today().isoformat()
    # Hub pages come first, detail URLs after them. The archive pages and the
    # A-Z directory pages link every article / FAQ / drug with plain <a href>
    # tags, so a crawler working through the sitemap top-down has already seen
    # an incoming link for each detail URL before it reaches that URL (detail
    # URLs listed before their hub are reported as orphans mid-crawl).
    urls: list[tuple[str, str, str, str]] = [
        (f"{SITE_URL}/", today, "daily", "1.0"),
        (f"{SITE_URL}/calculator", today, "monthly", "0.8"),
        (f"{SITE_URL}/interactions", today, "monthly", "0.8"),
        (f"{SITE_URL}/blog/archive", today, "weekly", "0.7"),
        (f"{SITE_URL}/faq/archive", today, "weekly", "0.8"),
        (f"{SITE_URL}/drugs", today, "weekly", "0.8"),
    ]

    directory_counts: Counter[str] = Counter()
    drug_urls: list[tuple[str, str, str, str]] = []
    with MEDS.open(encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            # Cancelled ("Aaa-<id>") and placeholder rows stay in storage but
            # are hidden from every display surface, so keep them out of the
            # sitemap too (their detail pages intentionally return 404).
            if is_placeholder_record(row) or is_cancelled_record(row):
                continue
            drug_id = str(row.get("id") or "").strip()
            if not drug_id:
                continue
            directory_counts[directory_letter_key(row.get("trade_name"))] += 1
            lastmod = str(row.get("last_price_update") or "").strip()
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", lastmod):
                lastmod = today
            drug_urls.append((f"{SITE_URL}/drug/{drug_id}", lastmod, "weekly", "0.7"))

    # A-Z directory pages: every visible drug is linked from exactly one of
    # these listings (the directory index links every letter). Keep the page
    # math identical to the directory route + worker endpoint.
    for key in DIRECTORY_LETTER_KEYS:
        count = directory_counts.get(key, 0)
        if count <= 0:
            continue
        pages = max(1, math.ceil(count / DIRECTORY_PAGE_SIZE))
        urls.append((f"{SITE_URL}/drugs/{key}", today, "weekly", "0.5"))
        for page in range(2, pages + 1):
            urls.append((f"{SITE_URL}/drugs/{key}/{page}", today, "weekly", "0.4"))

    urls.extend(
        [
            (f"{SITE_URL}/blog", today, "weekly", "0.6"),
            (f"{SITE_URL}/faq", today, "weekly", "0.7"),
            (f"{SITE_URL}/about", today, "monthly", "0.3"),
            (f"{SITE_URL}/contact", today, "monthly", "0.3"),
            (f"{SITE_URL}/privacy", today, "monthly", "0.3"),
            (f"{SITE_URL}/terms", today, "monthly", "0.2"),
            (f"{SITE_URL}/disclaimer", today, "monthly", "0.2"),
            (f"{SITE_URL}/editorial-policy", today, "monthly", "0.2"),
        ]
    )

    # Detail URLs go last, after every hub that links them.
    for slug, post_date in parse_blog_slugs():
        urls.append((f"{SITE_URL}/blog/{slug}", post_date or today, "monthly", "0.5"))
    for slug, faq_date in parse_faq_slugs():
        urls.append((f"{SITE_URL}/faq/{slug}", faq_date or today, "monthly", "0.6"))
    urls.extend(drug_urls)

    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for loc, lastmod, freq, priority in urls:
        lines.append(
            "  <url>"
            f"<loc>{escape(loc)}</loc>"
            f"<lastmod>{escape(lastmod)}</lastmod>"
            f"<changefreq>{freq}</changefreq>"
            f"<priority>{priority}</priority>"
            "</url>"
        )
    lines.append("</urlset>")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"sitemap written: {OUTPUT} ({len(urls)} urls)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
