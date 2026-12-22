## Full Catalog Backfill Report — 2026-12-22T23:21:24+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (30801 → 31200 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 182
- **Updated in meds.csv:** 218 (real price changes: 46 | metadata enrichment only: 172)
- **Unchanged:** 0
- **Captured total (Excel rows):** 31200
- **Next cursor:** 31201 of 50000 | **Remaining to visit:** 18800 | **Generation:** 1
- **CSV rows:** 33754 | **Core DB:** 33754 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 18000)
- **Excel catalog:** written (31200 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| new | 30801 | Aaa-30801 / ششش-30801 |  | 1 | 0 | 2026-12-22 |
| new | 30802 | Aaa-30802 / ششش-30802 |  | 1 | 0 | 2026-12-22 |
| metadata-update | 30803 | Lasodream topical cream 50 gm / لاسودريم كريم 50 جم | 75 | 75 | 70 | 2025-08-13 |
| new | 30804 | Lavage clear face soap 100gm / لافاج كلير صابونة للوجة 80 جم |  | 38 | 0 | 2026-12-22 |
| new | 30805 | Lavino 24 tabs / لافينو 24 قرص |  | 48 | 0 | 2026-12-22 |
| metadata-update | 30806 | Lavy 20 sachet / لافي 20 كيس | 170 | 170 | 150 | 2023-11-22 |
| new | 30807 | Lc naturals for acne prone skin gel / ال سي جل للحبوب |  | 139 | 0 | 2026-12-22 |
| metadata-update | 30808 | Lc naturals hair tonic spray / ال سي ناتشورالز سبراي مقوي للشعر | 450 | 450 | 380 | 2025-11-02 |
| new | 30809 | Leapogen collagen+colostrum 10sachet / ليبوجين كولاجين + كولوسترم 10 اكياس |  | 110 | 0 | 2026-12-22 |
| new | 30810 | Ledeno skryt cream 50 gm / ليندرو كريم 50 جم |  | 52 | 0 | 2026-12-22 |
| new | 30811 | Lendro massage cream 75gm / ليندرو مساج كريم 75 جم |  | 45 | 0 | 2026-12-22 |
| new | 30812 | Lenzo gel 50gm / لينزو جل 50 جم |  | 65 | 0 | 2026-12-22 |
| price-change | 30813 | Lenzy contact lenses solution 120 ml / لينزي محلول عدسات العين 120 مل | 180 | 220 | 180 | 2026-12-22 |
| new | 30814 | Lepsiramp 4 mg 14 f.c.tabs / ليبسيرامب 4مجم 14 قرص |  | 439.5 | 0 | 2026-12-22 |
| new | 30815 | Lepsiramp 6 mg 14 f.c.tabs / ليبسبرامب 6مجم 14 قرص |  | 439.5 | 0 | 2026-12-22 |
