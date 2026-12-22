## Full Catalog Backfill Report — 2026-12-22T23:48:59+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (31201 → 31600 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 214
- **Updated in meds.csv:** 186 (real price changes: 42 | metadata enrichment only: 144)
- **Unchanged:** 0
- **Captured total (Excel rows):** 31600
- **Next cursor:** 31601 of 50000 | **Remaining to visit:** 18400 | **Generation:** 1
- **CSV rows:** 33968 | **Core DB:** 33968 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 18400)
- **Excel catalog:** written (31600 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| metadata-update | 31201 | Renosta cream 50 gm / رينوستا كريم 50 جم | 180 | 180 | 100 | 2024-06-01 |
| metadata-update | 31202 | Renovo d3 tab / رينوفو دي3 اقراص | 139 | 139 | 110 | 2025-06-21 |
| new | 31203 | Repatoxaban 15 mg 30 tabs / ريباتوكسابان 15مجم 30 قرص |  | 360 | 0 | 2026-12-22 |
| new | 31204 | Repatoxaban 2.5 mg 30 tabs / ريباتوكسابان 2.5مجم 30 قرص |  | 96.75 | 0 | 2026-12-22 |
| new | 31205 | Repatoxaban 20 mg 30 tabs / ريباتوكسابان 20مجم 30 قرص |  | 375 | 0 | 2026-12-22 |
| new | 31206 | Repoula mouth spray 60 ml / ريبولا سبراي للفم 60 مل |  | 39 | 0 | 2026-12-22 |
| price-change | 31207 | Resource diabetes powder 400 gm / ريسورس باودر لمرضى السكر 400 جم | 163 | 162.65 | 163 | 2026-12-22 |
| metadata-update | 31208 | Resource optimum powder 400 gm / ريسورس اوبتيموم باودر 400 جم | 145 | 145 | 0 | 2022-12-08 |
| metadata-update | 31209 | Respiflox 750 mg 10 f.c.tabs / ريسبيفلوكس 750مجم 10 اقراص | 134 | 134 | 55.2 | 2026-02-06 |
| metadata-update | 31210 | Respipect syrup 120 ml / ريسبيبكت شراب 120 مل | 32 | 32 | 15.5 | 2023-11-26 |
| price-change | 31211 | Aaa-31211 / ششش-31211 | 75 | 1 | 75 | 2026-12-22 |
| new | 31212 | Revazox cream 30 gm / ريفازوكس كريم 30 جرام |  | 45 | 0 | 2026-12-22 |
| metadata-update | 31213 | Reverten facial cleanser 200 ml / ريفرتين منظف للوجه 200 مل | 165 | 165 | 150 | 2026-02-13 |
| metadata-update | 31214 | Revota 20 pills / ريفوتا 20 قرص | 110 | 110 | 90 | 2026-03-18 |
| new | 31215 | Revoza 10gm 10 sachets / ريفوزا 10جم 10 اكياس |  | 70 | 0 | 2026-12-22 |
