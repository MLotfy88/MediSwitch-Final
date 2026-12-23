## Full Catalog Backfill Report — 2026-12-23T02:39:36+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (33601 → 34000 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 0
- **Updated in meds.csv:** 400 (real price changes: 45 | metadata enrichment only: 355)
- **Unchanged:** 0
- **Captured total (Excel rows):** 34000
- **Next cursor:** 34001 of 50000 | **Remaining to visit:** 16000 | **Generation:** 1
- **CSV rows:** 34011 | **Core DB:** 34011 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 1200)
- **Excel catalog:** deferred (run 45 % 4; 400 captures in JSONL)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| metadata-update | 33601 | Scarderm silicon gel / سكارديرم سيليكون جل | 590 | 590 | 490 | 2024-11-17 |
| metadata-update | 33602 | Scarend gel 50 gm / سكاريند جل 50 جم | 300 | 300 | 200 | 2024-09-10 |
| metadata-update | 33603 | Scaromash cream 30 gm / سكاروماش كريم 30 جم | 140 | 140 | 70 | 2024-11-11 |
| price-change | 33604 | Seam-lite scar gel 50 gm / سيم-لايت سكار جل 50 جم | 550 | 590 | 550 | 2026-12-23 |
| metadata-update | 33605 | See-lit hyaluronic vitamin b plumping skin serum 30 ml / سي -لايت هيالورينك فيتا | 479 | 479 | 399 | 2026-04-06 |
| metadata-update | 33606 | See-lit lip balm 5 gm / سي-لايت مرطب شفاه 5 جم | 89 | 89 | 80 | 2023-12-23 |
| price-change | 33607 | See-lit vitamiin c skin serum 30 ml / سي-لايت فيتامين سي سكين سيروم 30مل | 299 | 320 | 299 | 2026-12-23 |
| price-change | 33608 | Sekem laxi herbs 15 filter bags / سكيم لاكسي اعشاب 15 كيس فلتر | 28 | 35 | 28 | 2026-12-23 |
| metadata-update | 33609 | Selby exfol. & whiten. cream 50 gm / سيلبي اكسفول & كريم تفتيح 50 جم | 75 | 75 | 0 | 2026-12-20 |
| metadata-update | 33610 | Aaa-33610 / ششش-33610 | 1 | 1 | 0 | 2026-12-20 |
| metadata-update | 33611 | Seler hair mask cream / سيلير كريم ماسك للشعر | 120 | 120 | 0 | 2026-12-20 |
| metadata-update | 33612 | Semabella syrup 125 ml / سيمابيلا شراب 125 مل | 95 | 95 | 60 | 2025-07-29 |
| metadata-update | 33613 | Semahemo 20 tablets / سيماهيمو 20 قرص | 130 | 130 | 90 | 2026-03-22 |
| metadata-update | 33614 | Sendoben 30 tab / سيندوبين 30 قرص | 150 | 150 | 128 | 2026-01-22 |
| metadata-update | 33615 | Sensibio h2o 100 ml / سينسيبيو اتش 2 اوه100 مل | 399 | 399 | 125 | 2026-12-20 |
