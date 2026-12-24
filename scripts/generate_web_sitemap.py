#!/usr/bin/env python3
"""Generate web/public/sitemap.xml from assets/meds.csv + blog posts.

Serving the sitemap as a static file avoids the worker having to scan all
~33k D1 drug rows (32k rows read per edge cache miss) whenever a crawler
requests /sitemap.xml.
"""

from __future__ import annotations

import csv
import os
import re
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape

from dwaprices_common import is_cancelled_record, is_placeholder_record

ROOT = Path(__file__).resolve().parents[1]
MEDS = ROOT / "assets" / "meds.csv"
POSTS = ROOT / "web" / "lib" / "posts.js"
OUTPUT = ROOT / "web" / "public" / "sitemap.xml"
SITE_URL = (os.getenv("NEXT_PUBLIC_SITE_URL") or "https://mediswitch-web.pages.dev").rstrip("/")


def parse_posts() -> list[tuple[str, str]]:
    if not POSTS.exists():
        return []
    text = POSTS.read_text(encoding="utf-8")
    slugs = re.findall(r'slug:\s*"([^"]+)"', text)
    dates = re.findall(r'date:\s*"([^"]+)"', text)
    return [(slug, dates[index] if index < len(dates) else "") for index, slug in enumerate(slugs)]


def main() -> int:
    today = date.today().isoformat()
    urls: list[tuple[str, str, str, str]] = [
        (f"{SITE_URL}/", today, "daily", "1.0"),
        (f"{SITE_URL}/blog", today, "weekly", "0.6"),
    ]
    for slug, post_date in parse_posts():
        urls.append((f"{SITE_URL}/blog/{slug}", post_date or today, "monthly", "0.5"))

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
            lastmod = str(row.get("last_price_update") or "").strip()
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", lastmod):
                lastmod = today
            urls.append((f"{SITE_URL}/drug/{drug_id}", lastmod, "weekly", "0.7"))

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
