#!/usr/bin/env python3
"""Clean the old hospital blog export and build a D1 seed for MediSwitch.

Source backend (reported to the owner):
  Sanity Content Lake, projectId ``0yg7e2xs``, dataset ``production``.
  Studio: https://elobourhospital.sanity.studio/
  Export: https://0yg7e2xs.api.sanity.io/v2024-07-15/data/export/production
          (needs ``SANITY_API_TOKEN`` from the old repo's .env)

What this script does
  1. Reads the NDJSON export (only ``_type == "article"`` rows are used).
  2. Rewrites hospital-specific promotional copy (``مستشفى العبور`` / clinic
     CTAs) into neutral medical-education wording suitable for a general
     medical site, then verifies no hospital promo survives.
  3. Converts the Portable Text blocks to clean semantic HTML. The old editor
     stored markdown markers (``**bold**``, ``*italic*``, ``### heading``,
     ``* bullet``) inside plain spans, so those are rendered properly too.
  4. Optionally adds native MediSwitch posts from ``mediswitch_posts.json`` (currently empty).
  5. Emits a SQL seed file (``DELETE`` + ``INSERT`` per article) and a small
     ``blog_slugs.json`` (slug/date pairs) for the static sitemap generator.

Usage:
  python scripts/blog/clean_articles.py \\
      --input "$TEMP/sanity_export.ndjson" \\
      --sql-out "$TEMP/blog_seed.sql" \\
      --slugs-out web/../scripts/blog/blog_slugs.json
"""

from __future__ import annotations

import argparse
import html
import json
import re
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent

# ---------------------------------------------------------------------------
# Cleaning patterns
# ---------------------------------------------------------------------------

HOSPITAL_RE = re.compile(r"مستشفى\s*العبور|العبور|الزقازيق")

# Arabic letter range used to anchor word-boundary checks. Arabic words attach
# prefixes/suffixes, so substring checks without boundaries false-positive
# (e.g. "لدينا" inside "الديناميكي").
_AR = "\u0600-\u06FF"


def _word_pattern(phrases: list[str]) -> str:
    # Only anchor the end of the word: Arabic attaches prefixes directly
    # (لأطبائنا، بالعبور...) so a left boundary would miss real matches, while
    # the right boundary still blocks substring false positives such as
    # "لدينا" inside "الديناميكي".
    return "|".join(rf"(?:{p})(?![\u0600-\u06FF])" for p in phrases)


# Broad promo detector for CTAs (after sentence-level filtering).
CTA_PROMO_RE = re.compile(
    r"مستشفى\s*العبور|العبور|الزقازيق|"
    + _word_pattern(
        [
            "مستشفانا",
            "مستشفياتنا",
            "مراكزنا",
            "وحدتنا",
            "قسمنا",
            "مختبرنا",
            "مختبراتنا",
            "أطباؤنا",
            "أطبائنا",
            "أطباءنا",
            "فريقنا",
            "عياداتنا",
            "عيادتنا",
            "اتصل\\s+بنا",
            "اتصل\\s+بفريقنا",
            "تواصل\\s+مع",
            "تحدث\\s+مع",
            "استشرنا",
            "استشر\\s+خبرائنا",
            "خبراؤنا",
            "خبرائنا",
            "خبراءنا",
            "قم\\s+بزيارة",
            "زيارتنا",
            "زيارتك",
            "احجز",
            "احجزي",
            "احجزيه",
            "احجزيها",
            "احجزها",
            "احجزوه",
            "احجزوا",
            "موعدك",
            "موعدًا",
            "موعد\\s+مع",
            "لدينا",
            "إلينا",
            "نحن",
            "أننا",
            "نتعاون",
            "نقدم",
            "نوفر",
            "نستخدم",
            "نساعد",
            "نؤمن",
            "نلتزم",
            "نحرص",
            "نعتمد",
            "نمارس",
            "نقدمها",
            "احصل\\s+على",
            "احصلي\\s+على",
            "خدماتنا",
            "معنا",
            "ابدأ\\s+رحلتك",
            "اتخذ\\s+الخطوة",
        ]
    )
)

# Promo detector for article body sentences. Deliberately narrower than the
# CTA list so ordinary medical prose ("راجع الطبيب", "العيادة الخارجية") stays.
BODY_PROMO_RE = re.compile(
    r"مستشفى\s*العبور|العبور|الزقازيق|"
    + _word_pattern(
        [
            "مستشفانا",
            "اتصل\\s+بنا",
            "اتصل\\s+بفريقنا",
            "تواصل\\s+معنا",
            "فريقنا",
            "أطباؤنا",
            "أطبائنا",
            "أطباءنا",
            "عياداتنا",
            "عيادتنا",
            "احجز\\s+موعد",
            "احجزي\\s+موعد",
            "احجز\\s+استشارة",
            "استشرنا",
            "زيارتنا",
            "تحدث\\s+مع\\s+أطبائنا",
            "تحدث\\s+مع\\s+فريقنا",
            "رحلتك\\s+معنا\\s+آمنة",
            "تواصل\\s+لأي\\s+استفسار",
        ]
    )
)

# Whole-sentence rewrites for the article body. The first block removes the
# hospital from the recurring generator templates; the second turns generic
# clinic CTAs that leaked into body paragraphs into neutral advice.
BODY_REWRITES: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(r"^في هذا الدليل الشامل من مستشفى العبور، نستعرض كل ما تحتاج معرفته\.$"),
        "في هذا الدليل الشامل، نستعرض كل ما تحتاج معرفته.",
    ),
    (
        re.compile(r"^في مستشفى العبور، نقدم نصائح وقائية ودليل عملي للتعامل معه\.$"),
        "يتضمن هذا الدليل نصائح وقائية وخطوات عملية للتعامل معه.",
    ),
    (
        re.compile(
            r"^في مستشفى العبور، نحن هنا لندعمك بخبراتنا ونقدم لك معلومات واضحة تساعدك على التعامل معه\.$"
        ),
        "يوفر هذا الدليل معلومات واضحة تساعدك على التعامل معه.",
    ),
    (
        re.compile(
            r"^هدفنا في مستشفى العبور هو تزويدك بمعلومات واضحة ومباشرة لمساعدتك على فهم هذا العرض، وتقييم مدى خطورته، واتخاذ الخطوات الصحيحة\.$"
        ),
        "هدفنا هو تزويدك بمعلومات واضحة ومباشرة لمساعدتك على فهم هذا العرض، وتقييم مدى خطورته، واتخاذ الخطوات الصحيحة.",
    ),
    (
        re.compile(
            r"^في مستشفى العبور، نركز على توعيتك بكل التفاصيل لمساعدتك في اتخاذ قرارات مستنيرة حول صحتك\.$"
        ),
        "يركز هذا الدليل على تقديم كل التفاصيل لمساعدتك في اتخاذ قرارات مستنيرة حول صحتك.",
    ),
    (
        re.compile(
            r"^في مستشفى العبور، نقدم لك نظرة علمية شاملة لمساعدتك في فهم أصوله وخطوات التعامل\.$"
        ),
        "يقدم هذا الدليل نظرة علمية شاملة لمساعدتك في فهم أصوله وخطوات التعامل.",
    ),
    # Soft clinic "we are here for you" template lines -> neutral guide copy
    (
        re.compile(r"^إذا كنت مقبلاً على (.+)، نحن هنا لندعمك\.$"),
        r"إذا كنت مقبلاً على \1، فهذا الدليل يشرح لك ما تحتاج معرفته.",
    ),
    (
        re.compile(r"^نحن هنا لدعمك في (.+)\.$"),
        r"يقدم هذا الدليل معلومات واضحة حول \1.",
    ),
    (
        re.compile(r"^إذا استمر (.+)، نحن هنا لمساعدتك\.$"),
        r"إذا استمر \1، فاستشر طبيبك المختص.",
    ),
    (
        re.compile(r"^نحن نفهم كم يمكن أن يكون (.+) مزعجاً ومقلقاً\.$"),
        r"قد يكون \1 مزعجاً ومقلقاً، وهو أمر مفهوم.",
    ),
    (
        re.compile(r"^في هذا التقرير العلمي من مستشفى العبور، نغوص في التفاصيل الطبية لـ (.+)\.$"),
        r"في هذا التقرير العلمي، نغوص في التفاصيل الطبية لـ \1.",
    ),
    (
        re.compile(r"^هذا الدليل العملي من مستشفى العبور يساعدك في التعامل مع (.+) بكفاءة\.$"),
        r"هذا الدليل العملي يساعدك في التعامل مع \1 بكفاءة.",
    ),
    (
        re.compile(
            r"^فريقنا في مستشفى العبور مستعد لتقديم الرعاية المتخصصة لعلاج (.+) بأحدث التقنيات\.$"
        ),
        r"يحدد الطبيب المختص خطة علاج \1 بناءً على تقييم شامل لحالتك.",
    ),
    (
        re.compile(r"^نحن في مستشفى العبور نلتزم بأعلى معايير الأمان لضمان نجاح (.+)\.$"),
        r"يتطلب \1 التزامًا دقيقًا بإرشادات الطبيب لضمان نجاحه.",
    ),
    (
        re.compile(r"^إذا كنت تشعر بـ (.+)، نحن جاهزون لمساعدتك في مستشفى العبور\.$"),
        r"إذا كنت تشعر بـ \1، فاستشر طبيبك المختص لتقييم حالتك.",
    ),
    (
        re.compile(r"، والمؤسسات الطبية المعروفة \(مثل مستشفى العبور\)،"),
        "، والمؤسسات الطبية المعروفة،",
    ),
    (
        re.compile(r"التي نتبناها في مستشفى العبور"),
        "",
    ),
    # Non-hospital clinic CTAs found in body paragraphs
    (
        re.compile(r"^تواصل معنا لعلاج (.+)\.$"),
        r"استشر طبيبك المختص لتقييم حالتك ومعرفة الخيارات المناسبة لـ \1.",
    ),
    (
        re.compile(r"^تواصل معنا إذا كان (.+) يقلقك\.$"),
        r"إذا كان \1 يقلقك، فاستشر طبيبك المختص.",
    ),
    (
        re.compile(r"^فريقنا جاهز لـ (.+)\.$"),
        r"استشر طبيبك المختص لتقييم حالتك ومعرفة الخيارات المناسبة لـ \1.",
    ),
    (
        re.compile(
            r"^إذا لاحظت استمرار (.+)، اتصل بفريقنا الطبي للحصول على استشارة فورية\.$"
        ),
        r"إذا لاحظت استمرار \1، فاستشر طبيبك المختص.",
    ),
    (
        re.compile(
            r"^إذا استمر (.+) أو ازداد سوءًا، فإن حجز موعد مع أطبائنا هو القرار الأسلم\.$"
        ),
        r"إذا استمر \1 أو ازداد سوءًا، فاستشر طبيبك المختص.",
    ),
    (
        re.compile(r"^لحسن الحظ، لدينا أدوات قوية لمكافحة هذا الفيروس: (.+)$"),
        r"لحسن الحظ، تتوفر أدوات قوية لمكافحة هذا الفيروس: \1",
    ),
    (
        re.compile(r"^تواصل لأي استفسار حول (.+)\.$"),
        r"لمعرفة المزيد حول \1، استشر طبيبك المختص.",
    ),
    (
        re.compile(r"^لنبدأ رحلتك نحو صحة أفضل\.$"),
        "فلنبدأ خطواتنا نحو صحة أفضل.",
    ),
]

DEFAULT_CTA = "استشر طبيبك المختص لتقييم حالتك واختيار الخطة العلاجية المناسبة."
CTA_TAIL = " استشر طبيبك المختص لتقييم حالتك."

# Whole-CTA template rewrites (applied before per-sentence filtering).
CTA_TEMPLATES: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(r"^(?:احجز موعدك لعلاج|فريقنا جاهز لـ|تواصل معنا لعلاج)\s+(.+)\.$"),
        r"استشر طبيبك المختص لتقييم حالتك ومعرفة الخيارات المناسبة لـ \1.",
    ),
    (
        re.compile(r"^للاستفسار عن (.+)، اتصل بنا\.$"),
        r"استشر طبيبك المختص لتقييم حالتك ومعرفة الخيارات المناسبة لـ \1.",
    ),
    (
        re.compile(r"^تواصل معنا إذا كان (.+) يقلقك\.$"),
        r"إذا كان \1 يقلقك، فاستشر طبيبك المختص.",
    ),
    (
        re.compile(
            r"^إذا لاحظت استمرار (.+)، اتصل بفريقنا الطبي للحصول على استشارة فورية\.$"
        ),
        r"إذا لاحظت استمرار \1، فاستشر طبيبك المختص.",
    ),
    (
        re.compile(
            r"^إذا استمر (.+) أو ازداد سوءًا، فإن حجز موعد مع أطبائنا هو القرار الأسلم\.$"
        ),
        r"إذا استمر \1 أو ازداد سوءًا، فاستشر طبيبك المختص.",
    ),
]

# ---------------------------------------------------------------------------
# Prose cleaning
# ---------------------------------------------------------------------------

SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?؟])\s+")
LIST_PREFIX_RE = re.compile(r"^(\s*(?:[*\-•]|\d+[.)])\s+)(.*)$")
HEADING_PREFIX_RE = re.compile(r"^(#{1,6}\s+)(.*)$")
BOLD_WRAP_RE = re.compile(r"^(\*\*|\*|__)(.+?)(\1)$", re.S)


def _rewrite_sentence(sentence: str, rewrites: list[tuple[re.Pattern[str], str]]) -> str:
    """Apply the first matching whole-sentence rewrite, preserving emphasis."""
    if not sentence:
        return ""
    wrap = ""
    m = BOLD_WRAP_RE.match(sentence)
    core = sentence
    if m and len(sentence) > len(m.group(1)) * 2 + 2:
        wrap, core = m.group(1), m.group(2)
    for rx, repl in rewrites:
        new = rx.sub(lambda match: match.expand(repl) if "\\" in repl else repl, core)
        if new != core:
            core = new.strip()
            break
    if not core:
        return ""
    return f"{wrap}{core}{wrap}" if wrap else core


def _clean_line(line: str, rewrites, drop_re) -> str:
    if not line.strip():
        return ""
    prefix = ""
    body = line
    m = LIST_PREFIX_RE.match(line)
    if m:
        prefix, body = m.group(1), m.group(2)
    heading = ""
    hm = HEADING_PREFIX_RE.match(body)
    if hm:
        heading, body = hm.group(1), hm.group(2)
    sentences = SENTENCE_SPLIT_RE.split(body.strip()) if body.strip() else []
    kept: list[str] = []
    for raw_sentence in sentences:
        sentence = raw_sentence.strip()
        if not sentence:
            continue
        cleaned = _rewrite_sentence(sentence, rewrites)
        if not cleaned or drop_re.search(cleaned):
            continue
        kept.append(cleaned)
    joined = " ".join(kept).strip()
    if not joined:
        return ""
    return f"{prefix}{heading}{joined}".rstrip()


def clean_prose(text: str, rewrites, drop_re) -> str:
    """Sentence-aware cleanup that keeps line/paragraph structure intact."""
    if not text:
        return ""
    out_lines: list[str] = []
    for line in str(text).replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if not line.strip():
            out_lines.append("")
            continue
        out_lines.append(_clean_line(line, rewrites, drop_re))
    cleaned = "\n".join(out_lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def clean_cta(cta: str) -> str:
    cta = str(cta or "").strip()
    if not cta:
        return DEFAULT_CTA
    # Strip the hospital tail first so both template families match cleanly.
    stripped = re.sub(r"\s+في\s+مستشفى\s+العبور\.$", ".", cta).strip()
    for rx, repl in CTA_TEMPLATES:
        new = rx.sub(lambda m: m.expand(repl), stripped)
        if new != stripped:
            stripped = new.strip()
            break
    else:
        stripped = None  # type: ignore[assignment]
    if stripped is not None:
        if not CTA_PROMO_RE.search(stripped):
            return stripped
        cta = stripped
    # Hand-written CTA (often a hospital promo paragraph): keep only the
    # neutral sentences, drop anything that promotes a clinic or booking.
    sentences = SENTENCE_SPLIT_RE.split(cta.strip())
    kept = []
    for raw in sentences:
        sentence = raw.strip()
        if not sentence or CTA_PROMO_RE.search(sentence):
            continue
        kept.append(sentence)
    result = " ".join(kept).strip()
    if len(result) < 20:
        return DEFAULT_CTA
    if not re.search(r"طبيب|استشر|استشارة", result):
        result = f"{result}{CTA_TAIL}"
    if CTA_PROMO_RE.search(result):
        return DEFAULT_CTA
    return result


# ---------------------------------------------------------------------------
# Portable Text -> HTML
# ---------------------------------------------------------------------------

HEADING_MD_RE = re.compile(r"^#{1,6}\s+(.*)$")
BULLET_RE = re.compile(r"^\s*(?:[*\-•])\s+(.*)$")
NUMBER_RE = re.compile(r"^\s*(\d+)[.)]\s+(.*)$")


def inline_html(text: str) -> str:
    """Escape HTML and render the stray markdown emphasis the old CMS kept."""
    escaped = html.escape(text, quote=False)
    escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped, flags=re.S)
    escaped = re.sub(
        r"(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)", r"<em>\1</em>", escaped, flags=re.S
    )
    escaped = escaped.replace("**", "")
    return escaped.strip()


def plain_inline(text: str) -> str:
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"\*(.+?)\*", r"\1", text)
    return text.replace("**", "").strip()


def clean_content_blocks(raw_blocks) -> list[dict]:
    cleaned_blocks: list[dict] = []
    for block in raw_blocks or []:
        if not isinstance(block, dict) or block.get("_type") != "block":
            continue
        raw = "".join(
            str(child.get("text") or "") for child in (block.get("children") or [])
        )
        cleaned = clean_prose(raw, BODY_REWRITES, BODY_PROMO_RE)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
        if not cleaned:
            continue
        cleaned_blocks.append(
            {
                "text": cleaned,
                "style": block.get("style") or "normal",
                "listItem": block.get("listItem"),
            }
        )
    return cleaned_blocks


def blocks_to_html(blocks: list[dict]) -> tuple[str, str]:
    html_parts: list[str] = []
    text_parts: list[str] = []
    open_list: str | None = None

    def close_list() -> None:
        nonlocal open_list
        if open_list:
            html_parts.append(f"</{open_list}>")
            open_list = None

    def add_list_items(items: list[str], kind: str) -> None:
        nonlocal open_list
        if not items:
            return
        if open_list != kind:
            close_list()
            html_parts.append(f"<{kind}>")
            open_list = kind
        for item in items:
            if item:
                html_parts.append(f"<li>{inline_html(item)}</li>")

    def heading_html(text: str) -> str:
        return html.escape(plain_inline(text), quote=False)

    for block in blocks:
        raw = block["text"]
        if not raw.strip():
            continue
        text_parts.append(plain_inline(raw))
        style = block.get("style") or "normal"
        list_item = block.get("listItem")
        lines = [line.strip() for line in raw.split("\n") if line.strip()]

        if re.fullmatch(r"h[1-6]", style):
            level = style[1]
            close_list()
            for line in lines:
                m = HEADING_MD_RE.match(line)
                content = m.group(1) if m else line
                html_parts.append(f"<h{level}>{heading_html(content)}</h{level}>")
            continue

        if list_item in ("bullet", "number"):
            items = []
            for line in lines:
                mb = BULLET_RE.match(line)
                mn = NUMBER_RE.match(line)
                if mb:
                    items.append(mb.group(1))
                elif mn:
                    items.append(mn.group(2))
                else:
                    items.append(line)
            add_list_items(items, "ul" if list_item == "bullet" else "ol")
            continue

        # Normal block: may contain headings, bullet/numbered lines, or
        # paragraph lines separated by blank lines / newlines.
        groups: list[tuple[str, list[str]]] = []
        cur_kind: str | None = None
        cur_items: list[str] = []

        def flush() -> None:
            nonlocal cur_kind, cur_items
            if cur_kind is not None and cur_items:
                groups.append((cur_kind, cur_items))
            cur_kind, cur_items = None, []

        for line in lines:
            mh = HEADING_MD_RE.match(line)
            if mh:
                kind, item = "heading", mh.group(1)
            else:
                mb = BULLET_RE.match(line) if not line.startswith("**") else None
                mn = NUMBER_RE.match(line)
                if mb:
                    kind, item = "ul", mb.group(1)
                elif mn:
                    kind, item = "ol", mn.group(2)
                else:
                    kind, item = "p", line
            if kind == cur_kind and kind in ("ul", "ol"):
                cur_items.append(item)
            else:
                flush()
                cur_kind, cur_items = kind, [item]
        flush()

        for kind, items in groups:
            if kind in ("ul", "ol"):
                add_list_items(items, kind)
            elif kind == "heading":
                close_list()
                for item in items:
                    html_parts.append(f"<h3>{heading_html(item)}</h3>")
            else:
                close_list()
                for item in items:
                    html_parts.append(f"<p>{inline_html(item)}</p>")

    close_list()
    html_out = "\n".join(html_parts)
    text_out = re.sub(r"\s+", " ", " ".join(text_parts)).strip()
    return html_out, text_out


# ---------------------------------------------------------------------------
# Article cleaning
# ---------------------------------------------------------------------------


def clean_sanity_article(row: dict) -> dict:
    slug = str((row.get("slug") or {}).get("current") or "").strip()
    title = clean_prose(str(row.get("title") or ""), [], HOSPITAL_RE) or str(row.get("title") or "").strip()
    category = str(row.get("category") or "").strip()
    article_type = str(row.get("articleType") or "").strip()
    excerpt = clean_prose(str(row.get("excerpt") or ""), BODY_REWRITES, BODY_PROMO_RE)
    seo_desc = clean_prose(
        str(row.get("seoDescription") or ""), BODY_REWRITES, BODY_PROMO_RE
    )
    blocks = clean_content_blocks(row.get("content"))
    content_html, content_text = blocks_to_html(blocks)
    if not excerpt:
        excerpt = content_text[:180].rsplit(" ", 1)[0] + "…" if content_text else title
    if not seo_desc:
        seo_desc = excerpt
    cta = clean_cta(row.get("cta") or "")

    seo_title = f"{title} | {category}".strip(" |")

    keywords = [title, category, "MediSwitch", "معلومات طبية", "دليل صحي"]
    keywords = [k for k in keywords if k]
    seo_keywords = json.dumps(keywords, ensure_ascii=False)

    main_image = row.get("mainImage") or {}
    image_url = str(main_image.get("thumb") or "").strip()
    if image_url:
        image_url = re.sub(r"([?&])w=\d+", r"\1w=1200", image_url)
    image_alt = str(main_image.get("alt") or "").strip()

    links = []
    for link in row.get("externalLinks") or []:
        if not isinstance(link, dict):
            continue
        url = str(link.get("url") or "").strip()
        if not re.match(r"^https?://", url):
            continue
        links.append({"title": str(link.get("title") or "").strip(), "url": url})
    external_links = json.dumps(links, ensure_ascii=False)

    return {
        "slug": slug,
        "title": title,
        "category": category,
        "article_type": article_type,
        "excerpt": excerpt,
        "content_html": content_html,
        "content_text": content_text,
        "cta": cta,
        "seo_title": seo_title,
        "seo_description": seo_desc,
        "seo_keywords": seo_keywords,
        "image_url": image_url,
        "image_alt": image_alt,
        "external_links": external_links,
        "published_at": str(row.get("publishedAt") or "").strip(),
        "created_at": str(row.get("_createdAt") or "").strip(),
        "updated_at": str(row.get("_updatedAt") or "").strip(),
        "source": "elobour-hospital",
    }


def load_mediswitch_posts(path: Path) -> list[dict]:
    posts = json.loads(path.read_text(encoding="utf-8"))
    articles = []
    for post in posts:
        paragraphs = [str(p).strip() for p in post.get("body") or [] if str(p).strip()]
        content_html = "\n".join(f"<p>{inline_html(p)}</p>" for p in paragraphs)
        content_text = re.sub(r"\s+", " ", " ".join(plain_inline(p) for p in paragraphs)).strip()
        title = post["title"]
        category = post.get("category") or "صحة عامة"
        excerpt = post.get("excerpt") or content_text[:180]
        date = post["date"]
        published_at = date if "T" in date else f"{date}T00:00:00.000Z"
        articles.append(
            {
                "slug": post["slug"],
                "title": title,
                "category": category,
                "article_type": post.get("article_type") or "Guide",
                "excerpt": excerpt,
                "content_html": content_html,
                "content_text": content_text,
                "cta": post.get("cta")
                or "ابحث عن دوائك وقارن أسعار البدائل على MediSwitch.",
                "seo_title": f"{title} | {category}",
                "seo_description": excerpt,
                "seo_keywords": json.dumps(
                    [title, category, "MediSwitch", "أسعار الأدوية", "بدائل دوائية"],
                    ensure_ascii=False,
                ),
                "image_url": "",
                "image_alt": "",
                "external_links": "[]",
                "published_at": published_at,
                "created_at": published_at,
                "updated_at": published_at,
                "source": "mediswitch",
            }
        )
    return articles


# ---------------------------------------------------------------------------
# SQL output
# ---------------------------------------------------------------------------

COLUMNS = [
    "slug",
    "title",
    "category",
    "article_type",
    "excerpt",
    "content_html",
    "content_text",
    "cta",
    "seo_title",
    "seo_description",
    "seo_keywords",
    "image_url",
    "image_alt",
    "external_links",
    "published_at",
    "created_at",
    "updated_at",
    "source",
]


def sql_literal(value) -> str:
    text = "" if value is None else str(value)
    text = text.replace("\x00", "")
    return "'" + text.replace("'", "''") + "'"


def article_to_sql(article: dict) -> str:
    values = ", ".join(sql_literal(article.get(col, "")) for col in COLUMNS)
    return f"INSERT OR REPLACE INTO blog_articles ({', '.join(COLUMNS)}) VALUES ({values});"


def audit_articles(articles: list[dict]) -> Counter:
    stats = Counter()
    cta_forbidden = re.compile(
        r"مستشفى\s*العبور|العبور|الزقازيق|اتصل\s+بنا|اتصل\s+بفريقنا|تواصل\s+مع|"
        r"فريقنا|أطباؤنا|أطبائنا|عياداتنا|عيادتنا|احجز|احجزي|استشرنا|مستشفانا|"
        r"لدينا|موعدك|موعدًا|قم\s+بزيارة|تحدث\s+مع"
    )
    body_forbidden = re.compile(
        r"مستشفى\s*العبور|العبور|الزقازيق|اتصل\s+بنا|تواصل\s+معنا|فريقنا|"
        r"أطباؤنا|أطبائنا|عياداتنا|احجز\s+موعد|احجز\s+استشارة|استشرنا|مستشفانا"
    )
    for article in articles:
        slug = article["slug"]
        fields = {
            "title": article["title"],
            "excerpt": article["excerpt"],
            "cta": article["cta"],
            "seo_title": article["seo_title"],
            "seo_description": article["seo_description"],
            "content_html": article["content_html"],
            "content_text": article["content_text"],
        }
        for name, value in fields.items():
            if HOSPITAL_RE.search(value):
                stats[f"residual_hospital:{name}"] += 1
                print(f"[AUDIT] hospital residue in {slug}.{name}")
        if cta_forbidden.search(article["cta"]):
            stats["residual_promo:cta"] += 1
            print(f"[AUDIT] promo residue in CTA {slug}: {article['cta'][:160]}")
        for name in ("content_html", "content_text"):
            if body_forbidden.search(article[name]):
                stats[f"residual_promo:{name}"] += 1
                m = body_forbidden.search(article[name])
                lo = max(0, (m.start() if m else 0) - 60)
                print(
                    f"[AUDIT] promo residue in {slug}.{name}: ...{article[name][lo:lo+160]}..."
                )
    return stats


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Sanity NDJSON export path")
    parser.add_argument("--sql-out", required=True, help="Output D1 seed SQL path")
    parser.add_argument("--slugs-out", default=str(HERE / "blog_slugs.json"))
    parser.add_argument("--rewrites-out", default="")
    parser.add_argument(
        "--image-map",
        default=str(HERE / "image_map.json"),
        help="JSON mapping remote Sanity image URLs to bundled local paths",
    )
    args = parser.parse_args()

    image_map: dict[str, str] = {}
    image_map_path = Path(args.image_map)
    if image_map_path.exists():
        try:
            loaded = json.loads(image_map_path.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                image_map = {str(k): str(v) for k, v in loaded.items() if v}
        except (OSError, ValueError):
            image_map = {}
        if image_map:
            print(f"Image map loaded: {image_map_path} ({len(image_map)} entries)")

    export_path = Path(args.input)
    raw_rows = []
    with export_path.open(encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            if row.get("_type") == "article":
                raw_rows.append(row)

    print(f"Sanity articles read: {len(raw_rows)}")
    original_hospital = Counter()
    for row in raw_rows:
        for field in ("title", "excerpt", "cta", "seoTitle", "seoDescription"):
            text = str(row.get(field) or "")
            if "العبور" in text:
                original_hospital[field] += 1
        content_text = " ".join(
            "".join(str(c.get("text") or "") for c in b.get("children") or [])
            for b in row.get("content") or []
            if isinstance(b, dict) and b.get("_type") == "block"
        )
        if "العبور" in content_text:
            original_hospital["content"] += 1
    print("Original hospital references by field:", dict(original_hospital))

    articles: list[dict] = []
    seen_slugs: set[str] = set()
    for row in raw_rows:
        article = clean_sanity_article(row)
        slug = article["slug"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            raise SystemExit(f"Invalid slug in export: {slug!r}")
        if slug in seen_slugs:
            raise SystemExit(f"Duplicate slug in export: {slug}")
        if not article["published_at"]:
            raise SystemExit(f"Missing publishedAt for {slug}")
        if not article["content_html"].strip():
            raise SystemExit(f"Empty content after cleaning for {slug}")
        seen_slugs.add(slug)
        articles.append(article)

    for article in load_mediswitch_posts(HERE / "mediswitch_posts.json"):
        slug = article["slug"]
        if slug in seen_slugs:
            raise SystemExit(f"Duplicate slug with MediSwitch posts: {slug}")
        seen_slugs.add(slug)
        articles.append(article)

    # Point images at the bundled mirror instead of the (possibly deactivated)
    # Sanity CDN. See scripts/blog/mirror_images.py.
    remapped = 0
    for article in articles:
        local = image_map.get(article["image_url"])
        if local:
            article["image_url"] = local
            remapped += 1
    if image_map:
        print(f"Image URLs remapped to the local mirror: {remapped}")

    articles.sort(key=lambda a: (a["published_at"], a["slug"]), reverse=True)

    audit_stats = audit_articles(articles)
    residual = {k: v for k, v in audit_stats.items() if v}

    sql_path = Path(args.sql_out)
    sql_path.parent.mkdir(parents=True, exist_ok=True)
    with sql_path.open("w", encoding="utf-8", newline="\n") as out:
        out.write("DELETE FROM blog_articles;\n")
        for article in articles:
            out.write(article_to_sql(article) + "\n")

    slugs_path = Path(args.slugs_out)
    slugs_path.parent.mkdir(parents=True, exist_ok=True)
    slug_pairs = [
        [article["slug"], article["published_at"][:10]] for article in articles
    ]
    slugs_path.write_text(
        json.dumps(slug_pairs, ensure_ascii=False, indent=0) + "\n", encoding="utf-8"
    )

    if args.rewrites_out:
        with Path(args.rewrites_out).open("w", encoding="utf-8") as out:
            for article in articles:
                out.write(f"## {article['slug']}\nCTA: {article['cta']}\n\n")

    cta_counter = Counter(a["cta"] for a in articles)
    cat_counter = Counter(a["category"] for a in articles)
    total_html = sum(len(a["content_html"]) for a in articles)
    total_text = sum(len(a["content_text"]) for a in articles)
    print(f"Articles cleaned: {len(articles)} (with 2 MediSwitch posts)")
    print(f"SQL written: {sql_path} ({sql_path.stat().st_size:,} bytes)")
    print(f"Slug index written: {slugs_path} ({len(slug_pairs)} entries)")
    print(f"HTML chars: {total_html:,}; plain text chars: {total_text:,}")
    print(f"Unique CTAs: {len(cta_counter)}; sample: {list(cta_counter.items())[:3]}")
    print("Top categories:", cat_counter.most_common(8))
    print("Audit residual issues:", residual or "none")
    return 0 if not residual else 1


if __name__ == "__main__":
    raise SystemExit(main())
