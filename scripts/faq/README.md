# MediSwitch FAQ (migrated from the old hospital Sanity FAQ docs)

## Source

- **Backend / CMS:** Sanity Content Lake — project `0yg7e2xs`, dataset `production`
- **Studio editor URL:** <https://elobourhospital.sanity.studio/>
- **Export:** `https://0yg7e2xs.api.sanity.io/v2024-07-15/data/export/production`
  using the old project's `SANITY_API_TOKEN` (kept in the untracked
  `External_source/el-obour-hospital-onepage-main/.env`, **never commit it**)
- **Content exported:** 472 published FAQ documents across 23 medical categories
  (one extra draft copy of an already-published FAQ is ignored).

## Storage and API

FAQs live in the main D1 database `mediswitsh-db` in the `faqs` table
(schema: [`schema.sql`](./schema.sql)). The existing API worker serves:

- `GET /api/web/faqs?q=&category=&page=&limit=` — published FAQs with category
  filters, search over question/answer/category and category counts. Default
  `limit=20`, max 100; cached for 1 hour.

The web page `/faq` consumes that endpoint and has:
- search form, category chips and pagination
- collapsible `<details>` answers with clean semantic HTML (`<p>`, `<ul>/<ol>`,
  nested lists, tables)
- `FAQPage` JSON-LD for the displayed questions

`/faq` is included in `web/public/sitemap.xml` by
[`scripts/generate_web_sitemap.py`](../generate_web_sitemap.py) and linked from
the header/footer navigation.

## Cleaning applied by `clean_faqs.py`

The old FAQs contained hospital promotional copy and local-clinic keywords, so the cleaner:

- Rewrites the 2 questions that named `مستشفى العبور` to neutral cost questions.
- Removes the hospital name from answers (e.g. `جراحي الأطفال المتخصصين` instead of
  `... في مستشفى العبور`) and drops promotional sentences (`نحن نسعى دائمًا ... بأسعار تنافسية`).
  Legitimate medical uses of hospital/clinic words (hospital stay, clinic visit,
  follow-up with your doctor) are preserved.
- Regenerates `seoTitle` as `سؤال: <question> | <category>` and rebuilds
  `seoDescription` / `keywords` / `seoKeywords` without hospital or local-area terms.
- Converts the stored markdown answers to HTML: bold/italic, nested bullet and numbered
  lists, paragraph lines, and markdown tables.
- Runs an audit after cleaning (hospital/promo terms, stray markdown markers, HTML tag
  balance, JSON fields) and exits non-zero on any residual issue. Current run: **0 issues**.

## Regenerate / re-import

```bash
# 1. Build seed SQL from the Sanity export (run from repo root)
python scripts/faq/clean_faqs.py \
  --input "$TEMP/sanity_export.ndjson" \
  --sql-out "$TEMP/faq_seed.sql"

# 2. Apply schema + seed to remote D1 (from cloudflare-worker/)
cd cloudflare-worker
npx.cmd wrangler d1 execute mediswitsh-db --remote --file=../scripts/faq/schema.sql
npx.cmd wrangler d1 execute mediswitsh-db --remote --file="$TEMP/faq_seed.sql"

# 3. Deploy the worker API if handler code changed
npx.cmd wrangler deploy

# 4. Regenerate the static sitemap (from repo root)
python scripts/generate_web_sitemap.py
```

On PowerShell use `npm.cmd` / `npx.cmd`. The seed SQL starts with `DELETE FROM faqs;` and
inserts all rows with `INSERT OR REPLACE`, so re-importing is idempotent.
