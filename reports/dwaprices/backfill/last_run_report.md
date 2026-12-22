## Full Catalog Backfill Report — 2026-12-22T21:05:14+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (28801 → 29200 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 65
- **Updated in meds.csv:** 335 (real price changes: 100 | metadata enrichment only: 235)
- **Unchanged:** 0
- **Captured total (Excel rows):** 29200
- **Next cursor:** 29201 of 50000 | **Remaining to visit:** 20800 | **Generation:** 1
- **CSV rows:** 33164 | **Core DB:** 33164 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 16000)
- **Excel catalog:** written (29200 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| metadata-update | 28801 | Uptravi 200 mcg 140 f.c.tabs / اوبترافي 200 مكجم 140 قرص | 51693 | 51693 | 25846 | 2026-02-11 |
| metadata-update | 28802 | Uptravi 200 mcg 60 f.c.tabs / اوبترافي 200 مكجم 60 قرص | 51,693 | 51693 | 0 | 2022-08-05 |
| metadata-update | 28803 | Uptravi 400 mcg 60 f.c.tabs / اوبترافي 400 مكجم 60 قرص | 41014 | 41014 | 31000 | 2026-02-11 |
| price-change | 28804 | Uptravi 600 mcg 60 f.c.tabs / اوبترافي 600 مكجم 60 قرص | 41014 | 51693 | 41014 | 2026-12-22 |
| metadata-update | 28805 | Uptravi 800 mcg 60 f.c.tabs / اوبترافي 800 مكجم 60 قرص | 51693 | 51693 | 0 | 2026-02-11 |
| metadata-update | 28806 | Decanerve 30 caps / ديكانيرف 30 كبسولة | 210 | 210 | 165 | 2025-07-30 |
| metadata-update | 28807 | Ural eff. granules 6 sachets / يورال 6 كيس فوار | 11 | 11 | 0 | 2022-07-13 |
| new | 28808 | Dr.oxygen vitamin d oral drops 10 ml / د اوكسجين فيتامين د نقط فم 10 مل |  | 60 | 256 | 2026-12-22 |
| price-change | 28809 | Urbason retard 4mg 10 tab. / اوربازون ريتارد 4مجم 10 أقراص | 7 | 6.5 | 7 | 2026-12-22 |
| metadata-update | 28810 | Hpg ginkgo 40mg 20 tabs / اتش بي جي جينكجو 40مجم 20 قرص | 90 | 90 | 0 | 2024-07-21 |
| new | 28811 | Aaa-28811 / ششش-28811 |  | 1 | 0 | 2026-12-22 |
| metadata-update | 28812 | Ure-glycerin cream 50 gm / يور جليسرين كريم 50جم | 25 | 25 | 0 | 2022-07-17 |
| metadata-update | 28813 | Urelia 10 cream 150ml / يوريليا 10 كريم 150مل | 700 | 700 | 0 | 2022-08-05 |
| metadata-update | 28814 | Urelia 50 balm 40 ml / يوريليا 50بالم 40مل | 249 | 249 | 0 | 2022-08-06 |
| metadata-update | 28815 | Urelia gel 200 ml / يوريليا جل 200مل | 199 | 199 | 0 | 2022-08-06 |
