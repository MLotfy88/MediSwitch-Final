#!/usr/bin/env python3
"""Clean the old hospital FAQ export and build a D1 seed for MediSwitch.

Source backend (same as the old blog):
  Sanity Content Lake, projectId ``0yg7e2xs``, dataset ``production``.
  Studio: https://elobourhospital.sanity.studio/
  Export: https://0yg7e2xs.api.sanity.io/v2024-07-15/data/export/production
          (needs ``SANITY_API_TOKEN`` from the old repo's .env)

What this script does
  1. Reads the NDJSON export (only published ``_type == "faq"`` docs are used,
     ignoring the single draft copy of an already-published FAQ).
  2. Rewrites hospital-specific promotional copy (``مستشفى العبور`` / clinic
     CTAs / local keywords) into neutral medical-education wording, keeping
     legitimate medical uses such as hospital stay or visiting a clinic.
  3. Converts the markdown stored in the answer field (bold/italic, nested
     bullets and numbered lists, tables, paragraphs) to clean semantic HTML.
  4. Rebuilds SEO fields (title, description, keywords) without hospital copy.
  5. Emits a SQL seed file (``DELETE`` + ``INSERT`` per FAQ) and verifies no
     hospital promo or stray markdown survives.

Usage:
  python scripts/faq/clean_faqs.py \\
      --input "$TEMP/sanity_export.ndjson" \\
      --sql-out "$TEMP/faq_seed.sql"
"""

from __future__ import annotations

import argparse
import html
import json
import re
from collections import Counter
from pathlib import Path

# ---------------------------------------------------------------------------
# Cleaning patterns
# ---------------------------------------------------------------------------

HOSPITAL_RE = re.compile(r"مستشفى\s*العبور|العبور|الزقازيق")

# Broad promo detector applied to the cleaned question/answer/SEO text.
PROMO_RE = re.compile(
    r"مستشفى\s*العبور|العبور|الزقازيق|"
    r"(?:تواصل\s+معنا|اتصل\s+بنا|اتصل\s+بفريقنا|احجز\s+موعد|احجزي\s+موعد|"
    r"فريقنا|أطباؤنا|أطبائنا|أطباءنا|عياداتنا|عيادتنا|مركزنا|مستشفانا|"
    r"أسعار\s+تنافسية|نحن\s+نسعى|استشرنا|زيارتنا|قم\s+بزيارة)(?![\u0600-\u06FF])"
)

QUESTION_REWRITES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\s*في\s+مستشفى\s+العبور(?=\s*[؟?]|\s*$)"), ""),
]

# Phrase-level fixes applied before sentence filtering so the medical sentence
# itself survives when only the hospital name was attached to it.
ANSWER_PHRASE_REWRITES: list[tuple[str, str]] = [
    ("المتخصصين في مستشفى العبور", "المتخصصين"),
]

SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?؟])\s+")


def clean_question(raw: str) -> str:
    text = re.sub(r"\s+", " ", str(raw or "")).strip()
    for pattern, replacement in QUESTION_REWRITES:
        text = pattern.sub(replacement, text)
    text = HOSPITAL_RE.sub("", text)
    text = re.sub(r"\s+([،,.!?؟])", r"\1", text)
    text = re.sub(r"\s{2,}", " ", text).strip()
    return text


def clean_answer(raw: str) -> str:
    text = str(raw or "").replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
    for old, new in ANSWER_PHRASE_REWRITES:
        text = text.replace(old, new)

    cleaned_lines: list[str] = []
    for line in text.split("\n"):
        line = line.rstrip()
        if not line.strip():
            cleaned_lines.append("")
            continue
        if not PROMO_RE.search(line):
            cleaned_lines.append(line)
            continue
        sentences = SENTENCE_SPLIT_RE.split(line.strip())
        kept = [s for s in sentences if s and not PROMO_RE.search(s)]
        if kept:
            cleaned_lines.append(" ".join(kept))
    text = "\n".join(cleaned_lines)
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


# ---------------------------------------------------------------------------
# Markdown -> semantic HTML (answers stored markdown inside a plain text field)
# ---------------------------------------------------------------------------

TABLE_SEP_RE = re.compile(r"^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$")
HEADING_RE = re.compile(r"^#{1,6}\s+(.*)$")
LIST_LINE_RE = re.compile(r"^(\s*)(?:([*\-+•])\s+|(\d+)[.)]\s+)(.*)$")


def inline_html(text: str) -> str:
    escaped = html.escape(text, quote=False)
    escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped, flags=re.S)
    escaped = re.sub(
        r"(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)", r"<em>\1</em>", escaped, flags=re.S
    )
    escaped = escaped.replace("**", "")
    return escaped.strip()


def plain_inline(text: str) -> str:
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text, flags=re.S)
    text = re.sub(r"(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)", r"\1", text, flags=re.S)
    return text.replace("**", "").strip()


def split_table_row(line: str) -> list[str]:
    row = line.strip()
    if row.startswith("|"):
        row = row[1:]
    if row.endswith("|"):
        row = row[:-1]
    return [cell.strip() for cell in row.split("|")]


def match_list_line(line: str) -> tuple[int, str, str] | None:
    match = LIST_LINE_RE.match(line.expandtabs(4))
    if not match:
        return None
    indent = len(match.group(1))
    kind = "ul" if match.group(2) else "ol"
    return indent, kind, match.group(4).strip()


def render_list(lines: list[str], start: int) -> tuple[str, int]:
    first = match_list_line(lines[start])
    assert first is not None
    base_indent, base_kind, _ = first
    parts: list[str] = [f"<{base_kind}>"]
    i = start
    while i < len(lines):
        if not lines[i].strip():
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            nxt = match_list_line(lines[j]) if j < len(lines) else None
            if nxt and (
                nxt[0] > base_indent or (nxt[0] == base_indent and nxt[1] == base_kind)
            ):
                i = j
                continue
            break
        item = match_list_line(lines[i])
        if not item:
            break
        indent, kind, text = item
        if indent < base_indent or indent > base_indent or kind != base_kind:
            break
        i += 1
        nested_html = ""
        if i < len(lines) and match_list_line(lines[i]):
            next_item = match_list_line(lines[i])
            if next_item and next_item[0] > base_indent:
                nested_html, i = render_list(lines, i)
        parts.append(f"<li>{inline_html(text)}{nested_html}</li>")
    parts.append(f"</{base_kind}>")
    return "".join(parts), i


def markdown_to_html(text: str) -> str:
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    html_parts: list[str] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if not stripped:
            i += 1
            continue

        if stripped.startswith("|") and i + 1 < len(lines) and TABLE_SEP_RE.match(lines[i + 1]):
            header = split_table_row(line)
            i += 2
            rows: list[list[str]] = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(split_table_row(lines[i]))
                i += 1
            head_html = "".join(f"<th>{inline_html(cell)}</th>" for cell in header)
            body_html = "".join(
                "<tr>" + "".join(f"<td>{inline_html(cell)}</td>" for cell in row) + "</tr>"
                for row in rows
            )
            html_parts.append(
                '<div class="faq-table-wrap"><table>'
                f"<thead><tr>{head_html}</tr></thead>"
                f"<tbody>{body_html}</tbody>"
                "</table></div>"
            )
            continue

        heading = HEADING_RE.match(stripped)
        if heading:
            html_parts.append(f"<h3>{inline_html(heading.group(1).strip())}</h3>")
            i += 1
            continue

        if match_list_line(line):
            list_html, i = render_list(lines, i)
            html_parts.append(list_html)
            continue

        html_parts.append(f"<p>{inline_html(stripped)}</p>")
        i += 1
    return "\n".join(html_parts)


def markdown_to_plain(text: str) -> str:
    lines: list[str] = []
    for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        stripped = line.strip()
        if not stripped:
            continue
        if TABLE_SEP_RE.match(stripped):
            continue
        if stripped.startswith("|"):
            cells = split_table_row(stripped)
            lines.append(" ".join(plain_inline(cell) for cell in cells))
            continue
        heading = HEADING_RE.match(stripped)
        if heading:
            stripped = heading.group(1).strip()
        else:
            item = match_list_line(line)
            if item:
                stripped = item[2]
        lines.append(plain_inline(stripped))
    return re.sub(r"\s+", " ", " ".join(lines)).strip()


def truncate_text(text: str, limit: int = 155) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[: limit - 1]
    if " " in cut:
        cut = cut.rsplit(" ", 1)[0]
    return cut.rstrip("،,.;") + "…"


# ---------------------------------------------------------------------------
# FAQ cleaning
# ---------------------------------------------------------------------------


def clean_faq(row: dict) -> dict:
    faq_id = str(row.get("faqId") or "").strip()
    question = clean_question(row.get("question") or "")
    answer_md = clean_answer(row.get("answer") or "")
    answer_html = markdown_to_html(answer_md)
    answer_text = markdown_to_plain(answer_md)
    category = str(row.get("category") or "").strip()
    specialty_slug = str(row.get("specialtySlug") or "").strip()

    keywords = []
    for item in (category, "أسئلة شائعة", "معلومات طبية"):
        if item and item not in keywords:
            keywords.append(item)
    seo_keywords = []
    for item in (question, category, "أسئلة شائعة", "معلومات طبية", "MediSwitch"):
        if item and item not in seo_keywords:
            seo_keywords.append(item)

    seo_title = f"سؤال: {question} | {category}".strip(" |")
    seo_description = truncate_text(answer_text, 155)

    return {
        "faq_id": faq_id,
        "question": question,
        "answer_html": answer_html,
        "answer_text": answer_text,
        "category": category,
        "specialty_slug": specialty_slug,
        "keywords": json.dumps(keywords, ensure_ascii=False),
        "seo_title": seo_title,
        "seo_description": seo_description,
        "seo_keywords": json.dumps(seo_keywords, ensure_ascii=False),
        "created_at": str(row.get("_createdAt") or "").strip(),
        "updated_at": str(row.get("_updatedAt") or "").strip(),
        "source": "elobour-hospital",
    }


# ---------------------------------------------------------------------------
# SQL output
# ---------------------------------------------------------------------------

COLUMNS = [
    "faq_id",
    "question",
    "answer_html",
    "answer_text",
    "category",
    "specialty_slug",
    "keywords",
    "seo_title",
    "seo_description",
    "seo_keywords",
    "created_at",
    "updated_at",
    "source",
]

ALLOWED_TAGS = {
    "p",
    "strong",
    "em",
    "ul",
    "ol",
    "li",
    "h3",
    "div",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
}
TAG_RE = re.compile(r"<(/?)([a-z0-9]+)(?:\s[^>]*)?>")


def sql_literal(value) -> str:
    text = "" if value is None else str(value)
    text = text.replace("\x00", "")
    return "'" + text.replace("'", "''") + "'"


def faq_to_sql(faq: dict) -> str:
    values = ", ".join(sql_literal(faq.get(col, "")) for col in COLUMNS)
    return f"INSERT OR REPLACE INTO faqs ({', '.join(COLUMNS)}) VALUES ({values});"


def audit_faqs(faqs: list[dict]) -> Counter:
    stats: Counter = Counter()
    for faq in faqs:
        faq_id = faq["faq_id"]
        fields = {
            "question": faq["question"],
            "answer_html": faq["answer_html"],
            "answer_text": faq["answer_text"],
            "seo_title": faq["seo_title"],
            "seo_description": faq["seo_description"],
            "keywords": faq["keywords"],
            "seo_keywords": faq["seo_keywords"],
        }
        for name, value in fields.items():
            if HOSPITAL_RE.search(value):
                stats[f"residual_hospital:{name}"] += 1
                print(f"[AUDIT] hospital residue in {faq_id}.{name}")
            if PROMO_RE.search(value):
                stats[f"residual_promo:{name}"] += 1
                print(f"[AUDIT] promo residue in {faq_id}.{name}: {value[:160]}")
        for name in ("answer_html", "answer_text"):
            value = faq[name]
            if "**" in value:
                stats[f"residual_markdown:{name}"] += 1
                print(f"[AUDIT] markdown bold marker left in {faq_id}.{name}")
            if "\n#" in value or value.startswith("#"):
                stats[f"residual_heading:{name}"] += 1
                print(f"[AUDIT] markdown heading left in {faq_id}.{name}")
            if TABLE_SEP_RE.search(value) or "|---" in value:
                stats[f"residual_table:{name}"] += 1
                print(f"[AUDIT] markdown table left in {faq_id}.{name}")
            if len(value.strip()) < 20:
                stats[f"too_short:{name}"] += 1
                print(f"[AUDIT] too short {faq_id}.{name}: {value!r}")

        # Validate HTML tags are generated-only and balanced.
        stack: list[str] = []
        for match in TAG_RE.finditer(faq["answer_html"]):
            closing, tag = match.group(1) == "/", match.group(2)
            if tag not in ALLOWED_TAGS:
                stats["html:unexpected_tag"] += 1
                print(f"[AUDIT] unexpected tag <{tag}> in {faq_id}")
                continue
            if closing:
                if not stack or stack.pop() != tag:
                    stats["html:unbalanced"] += 1
                    print(f"[AUDIT] unbalanced closing </{tag}> in {faq_id}")
                    break
            else:
                stack.append(tag)
        if stack:
            stats["html:unbalanced"] += 1
            print(f"[AUDIT] unclosed tags {stack} in {faq_id}")

        for key in ("keywords", "seo_keywords"):
            try:
                parsed = json.loads(faq[key])
                if not isinstance(parsed, list) or not parsed:
                    raise ValueError("empty")
            except (ValueError, TypeError):
                stats[f"json_invalid:{key}"] += 1
                print(f"[AUDIT] invalid JSON in {faq_id}.{key}")

        if "|" in faq["question"]:
            stats["question_has_pipe"] += 1
            print(f"[AUDIT] pipe in question {faq_id}")

    return stats


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Sanity NDJSON export path")
    parser.add_argument("--sql-out", required=True, help="Output D1 seed SQL path")
    args = parser.parse_args()

    export_path = Path(args.input)
    raw_faqs: list[dict] = []
    draft_rows: list[dict] = []
    with export_path.open(encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            if row.get("_type") != "faq":
                continue
            if str(row.get("_id") or "").startswith("drafts."):
                draft_rows.append(row)
                continue
            if row.get("status") != "published":
                continue
            raw_faqs.append(row)

    printed_ids = {str(row.get("faqId") or row.get("_id") or "") for row in raw_faqs}
    orphan_drafts = [
        row
        for row in draft_rows
        if str(row.get("faqId") or row.get("_id") or "").removeprefix("drafts.")
        not in printed_ids
    ]
    if orphan_drafts:
        raise SystemExit(
            f"Found {len(orphan_drafts)} draft FAQ without published copy; migrate explicitly."
        )

    promo_fields = Counter()
    for row in raw_faqs:
        for field in ("question", "answer", "seoTitle", "seoDescription"):
            if HOSPITAL_RE.search(str(row.get(field) or "")):
                promo_fields[field] += 1
        if any(HOSPITAL_RE.search(str(k)) for k in (row.get("keywords") or [])):
            promo_fields["keywords"] += 1
        if any(HOSPITAL_RE.search(str(k)) for k in (row.get("seoKeywords") or [])):
            promo_fields["seoKeywords"] += 1
    print(f"Sanity FAQ docs read: {len(raw_faqs)} published (+ {len(draft_rows)} draft ignored)")
    print("Original hospital references by field:", dict(promo_fields))

    faqs: list[dict] = []
    seen_ids: set[str] = set()
    for row in raw_faqs:
        faq = clean_faq(row)
        faq_id = faq["faq_id"]
        if not faq_id:
            raise SystemExit("Missing faqId in FAQ export")
        if faq_id in seen_ids:
            raise SystemExit(f"Duplicate published faqId: {faq_id}")
        if not faq["question"] or not faq["answer_html"] or not faq["answer_text"]:
            raise SystemExit(f"Empty question/answer after cleaning for {faq_id}")
        seen_ids.add(faq_id)
        faqs.append(faq)

    faqs.sort(key=lambda item: (item["category"], item["faq_id"]))

    audit_stats = audit_faqs(faqs)
    residual = {key: value for key, value in audit_stats.items() if value}

    sql_path = Path(args.sql_out)
    sql_path.parent.mkdir(parents=True, exist_ok=True)
    with sql_path.open("w", encoding="utf-8", newline="\n") as out:
        out.write("DELETE FROM faqs;\n")
        for faq in faqs:
            out.write(faq_to_sql(faq) + "\n")

    cat_counter = Counter(faq["category"] for faq in faqs)
    table_faqs = sum(1 for faq in faqs if "<table>" in faq["answer_html"])
    nested_lists = sum(
        1
        for faq in faqs
        if re.search(r"<li>(?:(?!</li>).)*?<(?:ul|ol)>", faq["answer_html"], re.S)
    )
    print(f"FAQs cleaned: {len(faqs)}")
    print(f"SQL written: {sql_path} ({sql_path.stat().st_size:,} bytes)")
    print(f"Categories: {len(cat_counter)}; top: {cat_counter.most_common(5)}")
    print(f"Answers with tables: {table_faqs}; with nested lists: {nested_lists}")
    print(f"Total answer HTML chars: {sum(len(f['answer_html']) for f in faqs):,}")
    print("Audit residual issues:", residual or "none")
    if faqs:
        sample = next(
            (faq for faq in faqs if faq["faq_id"] == "cardiac-surgery-faq-cardiac-surgery-faq-003"),
            faqs[0],
        )
        print("\nSample cleaned FAQ:")
        print("  Q:", sample["question"])
        print("  A top:", sample["answer_html"][:240].replace("\n", " "))
        print("  seo:", sample["seo_title"])
        print("  seoDescription:", sample["seo_description"])
    return 0 if not residual else 1


if __name__ == "__main__":
    raise SystemExit(main())
