#!/usr/bin/env python3
"""Build the static blog/FAQ content snapshots under web/public/content/.

Part of the zero-D1 web architecture (see scripts/build_web_static_data.py):
the public blog and FAQ pages read these committed files through the Pages
ASSETS binding and never touch D1, so they keep serving while D1 is over its
daily quota. Unlike the drug snapshots (regenerated from meds.csv on every
build), blog/FAQ content changes rarely, so the generated files are COMMITTED
and this script is only re-run when the content source changes.

Source: the old Sanity hospital export (NDJSON, one JSON object per line),
cleaned with the exact same cleaners that seeded D1:
  - scripts/blog/clean_articles.py  (_type == "article")
  - scripts/faq/clean_faqs.py       (_type == "faq")

Only slugs present in web/data/blog-index.json / web/data/faq-index.json are
emitted, which keeps the deleted "أدوية وأسعار" category and its two articles
out of the snapshots (mirroring the live D1 rows).

Usage:
  python scripts/build_content_snapshots.py --input "$TEMP/sanity_export.ndjson"
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts" / "blog"))
sys.path.insert(0, str(ROOT / "scripts" / "faq"))

from clean_articles import clean_sanity_article  # noqa: E402
from clean_faqs import clean_faq  # noqa: E402

BLOG_INDEX = ROOT / "web" / "data" / "blog-index.json"
FAQ_INDEX = ROOT / "web" / "data" / "faq-index.json"
OUT = ROOT / "web" / "public" / "content"

# Must match WEB_BLOG_LIST_FIELDS / WEB_FAQ_LIST_FIELDS in
# cloudflare-worker/src/worker.js so the payloads are drop-in replacements.
BLOG_LIST_FIELDS = (
    "slug", "title", "category", "article_type", "excerpt",
    "image_url", "image_alt", "published_at", "source",
)
FAQ_LIST_FIELDS = ("faq_id", "question", "answer_html", "answer_text", "category", "updated_at")


def parse_json_array(value) -> list:
    try:
        parsed = json.loads(value or "[]")
        return parsed if isinstance(parsed, list) else []
    except (TypeError, ValueError):
        return []


def list_view(row: dict, fields) -> dict:
    return {field: (row.get(field) if row.get(field) is not None else "") for field in fields}


def write_json(path: Path, payload) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8", newline="\n")
    return len(text.encode("utf-8"))


def load_source(path: Path) -> list[dict]:
    rows: list[dict] = []
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if isinstance(row, dict):
                rows.append(row)
    return rows


def dedupe_by_slug(rows: list[dict], slug_of) -> dict[str, dict]:
    """One row per slug: prefer published docs / the newest _updatedAt."""
    best: dict[str, dict] = {}
    for row in rows:
        slug = slug_of(row)
        if not slug:
            continue
        current = best.get(slug)
        if current is None:
            best[slug] = row
            continue
        # Prefer published over draft, then the newest updated timestamp.
        def rank(item):
            draft = str(item.get("_id") or "").startswith("drafts.")
            return (0 if not draft else 1, str(item.get("_updatedAt") or ""))
        if rank(row) < rank(current):
            best[slug] = row
    return best


def build_blog(rows: list[dict], allowed: set[str]) -> dict:
    by_slug = dedupe_by_slug(
        [row for row in rows if str(row.get("_type") or "") == "article"],
        lambda row: str((row.get("slug") or {}).get("current") or "").strip(),
    )
    articles = []
    for slug, row in by_slug.items():
        if slug not in allowed:
            continue
        article = clean_sanity_article(row)
        article["seo_keywords"] = parse_json_array(article.get("seo_keywords"))
        article["external_links"] = parse_json_array(article.get("external_links"))
        articles.append(article)

    # Worker order: published_at DESC, slug ASC.
    articles.sort(key=lambda a: (str(a.get("published_at") or ""),), reverse=True)
    articles.sort(key=lambda a: str(a.get("slug") or ""), reverse=False)
    articles.sort(key=lambda a: (str(a.get("published_at") or ""), str(a.get("slug") or "")), reverse=True)

    counts: dict[str, int] = {}
    for article in articles:
        category = str(article.get("category") or "").strip()
        if category:
            counts[category] = counts.get(category, 0) + 1
    categories = [
        {"name": name, "count": counts[name]}
        for name in sorted(counts, key=lambda name: (-counts[name], name))
    ]

    # Related: same category, newest first (worker: published_at DESC, slug ASC
    # LIMIT 3), filled from the global order when the category is small.
    global_order = [a["slug"] for a in articles]
    for article in articles:
        same = [
            a for a in articles
            if a.get("category") and a["category"] == article.get("category") and a["slug"] != article["slug"]
        ]
        related = same[:3]
        if len(related) < 3:
            taken = {article["slug"], *(r["slug"] for r in related)}
            for slug in global_order:
                if len(related) >= 3:
                    break
                if slug in taken:
                    continue
                match = next((a for a in articles if a["slug"] == slug), None)
                if match:
                    related.append(match)
                    taken.add(slug)
        article["related"] = [list_view(r, BLOG_LIST_FIELDS) for r in related]

    list_bytes = write_json(
        OUT / "blog" / "articles.json",
        {
            "total": len(articles),
            "categories": categories,
            "articles": [list_view(a, BLOG_LIST_FIELDS) for a in articles],
        },
    )
    detail_bytes = 0
    for article in articles:
        payload = {
            # Same shape as the worker: { article: {...}, related: [...] }
            "article": {key: value for key, value in article.items() if key != "related"},
            "related": article["related"],
        }
        detail_bytes += write_json(OUT / "blog" / f"{article['slug']}.json", payload)
    return {"count": len(articles), "list_bytes": list_bytes, "detail_bytes": detail_bytes}


def build_faq(rows: list[dict], allowed: set[str]) -> dict:
    by_id = dedupe_by_slug(
        [row for row in rows if str(row.get("_type") or "") == "faq"],
        lambda row: str(row.get("faqId") or "").strip(),
    )
    faqs = []
    for faq_id, row in by_id.items():
        if faq_id not in allowed:
            continue
        faqs.append(clean_faq(row))

    # Worker order: category ASC, faq_id ASC.
    faqs.sort(key=lambda f: (str(f.get("category") or ""), str(f.get("faq_id") or "")))

    counts: dict[str, int] = {}
    for faq in faqs:
        category = str(faq.get("category") or "").strip()
        if category:
            counts[category] = counts.get(category, 0) + 1
    categories = [
        {"name": name, "count": counts[name]}
        for name in sorted(counts, key=lambda name: (-counts[name], name))
    ]

    for faq in faqs:
        related = [
            list_view(f, FAQ_LIST_FIELDS)
            for f in faqs
            if f.get("category") and f["category"] == faq.get("category") and f["faq_id"] != faq["faq_id"]
        ][:6]
        faq["related"] = related

    list_bytes = write_json(
        OUT / "faq" / "faqs.json",
        {
            "total": len(faqs),
            "categories": categories,
            "faqs": [list_view(f, FAQ_LIST_FIELDS) for f in faqs],
        },
    )
    detail_bytes = 0
    for faq in faqs:
        payload = {
            # Same shape as the worker: { faq: {...}, related: [...] }
            "faq": {key: value for key, value in faq.items() if key != "related"},
            "related": faq["related"],
        }
        detail_bytes += write_json(OUT / "faq" / f"{faq['faq_id']}.json", payload)
    return {"count": len(faqs), "list_bytes": list_bytes, "detail_bytes": detail_bytes}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        default=str(Path(__import__("os").environ.get("TEMP", "/tmp")) / "sanity_export.ndjson"),
        help="Path to the Sanity NDJSON export (default: %%TEMP%%/sanity_export.ndjson)",
    )
    args = parser.parse_args()

    source = Path(args.input)
    if not source.exists():
        print(f"SKIP: source export not found: {source}")
        return 0

    blog_allowed = {str(row.get("slug") or "") for row in json.loads(BLOG_INDEX.read_text(encoding="utf-8"))}
    faq_allowed = {str(row.get("faq_id") or "") for row in json.loads(FAQ_INDEX.read_text(encoding="utf-8"))}

    rows = load_source(source)
    blog_stats = build_blog(rows, blog_allowed)
    faq_stats = build_faq(rows, faq_allowed)

    print(json.dumps({
        "status": "written",
        "blog": blog_stats,
        "faq": faq_stats,
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
