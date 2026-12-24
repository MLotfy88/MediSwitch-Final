# MediSwitch Blog (migrated from the old hospital Sanity blog)

## Where the old blog lived

- **Backend / CMS:** Sanity Content Lake — project `0yg7e2xs`, dataset `production`
- **Studio editor URL:** <https://elobourhospital.sanity.studio/>
- **Old frontend:** Lovable/Vite React app `MLotfy88/el-obour-hospital-onepage` on Cloudflare Pages,
  with Pages Functions proxying Sanity. The old site domain is no longer live.
- **Content exported:** 897 published articles (0 drafts). The FAQ documents in the same export
  were migrated separately into the `faqs` table / `/faq` page (see
  [`scripts/faq/`](../faq/README.md)). Image assets, doctors and other documents were not in scope.

The Sanity export is read with the old project's `SANITY_API_TOKEN` (kept in the old untracked
`External_source` folder, **never commit it**):

```bash
curl --compressed \
  -H "Authorization: Bearer $SANITY_API_TOKEN" \
  "https://0yg7e2xs.api.sanity.io/v2024-07-15/data/export/production" \
  -o "$TEMP/sanity_export.ndjson"
```

## What was migrated

All blog content now lives in the main D1 database `mediswitsh-db` in the `blog_articles` table
(schema: [`schema.sql`](./schema.sql)) and is served by the existing API worker:

- `GET /api/web/blog?q=&category=&page=&limit=` — paginated listing, search and category counts
- `GET /api/web/blog/:slug` — article detail + up to 3 related articles

The web pages `/blog` and `/blog/<slug>` consume those endpoints, and
[`scripts/generate_web_sitemap.py`](../generate_web_sitemap.py) reads
[`blog_slugs.json`](./blog_slugs.json) to include every article in `web/public/sitemap.xml`.

The two native MediSwitch guides (originally in `web/lib/posts.js`) are seeded from
[`mediswitch_posts.json`](./mediswitch_posts.json) so their old URLs keep working. Total: **899 rows**.

## Cleaning applied by `clean_articles.py`

The old articles were written for a hospital and plugged into a hospital generator, so the cleaner
rewrites hospital/clinic promo copy into neutral medical-education wording while preserving
legitimate medical uses of hospital/clinic concepts:

- Strips hospital identity from every field: `مستشفى العبور`, `العبور`, `الزقازيق` (all 897 `seoTitle`
  suffixes, 456 body articles, 452 CTAs, plus generator template sentences).
- Rewrites generic clinic CTAs and first-person promo templates (`تواصل معنا لعلاج ...`,
  `احجز موعدك ...`, `فريقنا جاهز ...`, `نحن هنا لدعمك ...`, `رحلتك معنا آمنة`, etc.) to
  `استشر طبيبك المختص ...` / neutral guide phrasing. Hand-written CTAs keep only neutral sentences
  and fall back to a standard medical-advice CTA if nothing neutral remains.
- Drops body sentences that remain hospital/clinic promotional after rewriting.
- Regenerates `seoTitle` as `title | category`.
- Regenerates broken hospital keyword lists (all 897 were the same local-clinic keywords) as
  `[title, category, "MediSwitch", "معلومات طبية", "دليل صحي"]`.
- Converts Sanity Portable Text to clean semantic HTML (`<p>`, `<h3>`, `<ul>/<ol>`, `<li>`,
  `<strong>`, `<em>`), handling markdown markers the old editor stored as literal text
  (`**bold**`, `*italic*`, `### heading`, `* bullet`, numbered lines).
- Keeps the old `mainImage` alt, external source links (`externalLinks`), and `publishedAt`.
- Since the export was migrated, article images have been **mirrored into the repo**
  (`web/public/images/blog/`, 14 files) and `image_url` in D1 points at the local copies.
  [`mirror_images.py`](./mirror_images.py) regenerates the mirror and
  [`image_map.json`](./image_map.json) remaps URLs; the cleaner applies the same map
  automatically when re-importing.

The script runs an audit after cleaning and exits non-zero if any hospital/clinic promo term or
stray markdown marker survives. Current run: **0 residual issues**.

## Regenerate / re-import

```bash
# 1. Build seed SQL + slug index from the Sanity export
python scripts/blog/clean_articles.py \
  --input "$TEMP/sanity_export.ndjson" \
  --sql-out "$TEMP/blog_seed.sql" \
  --slugs-out scripts/blog/blog_slugs.json

# 2. Apply schema and seed to remote D1 (from cloudflare-worker/)
cd cloudflare-worker
npx.cmd wrangler d1 execute mediswitsh-db --remote --file=../scripts/blog/schema.sql
npx.cmd wrangler d1 execute mediswitsh-db --remote --file="$TEMP/blog_seed.sql"

# 3. Deploy the worker API if handler code changed
npx.cmd wrangler deploy

# 4. Regenerate the static sitemap (from repo root)
python scripts/generate_web_sitemap.py
```

On PowerShell use `npm.cmd` / `npx.cmd` (the `.ps1` shims are blocked by the execution policy).
The seed SQL starts with `DELETE FROM blog_articles;` and inserts all rows with `INSERT OR REPLACE`,
so re-importing is idempotent.
