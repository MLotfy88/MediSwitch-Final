## Full Catalog Backfill Report — 2026-12-22T21:32:25+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (29201 → 29600 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 48
- **Updated in meds.csv:** 352 (real price changes: 110 | metadata enrichment only: 242)
- **Unchanged:** 0
- **Captured total (Excel rows):** 29600
- **Next cursor:** 29601 of 50000 | **Remaining to visit:** 20400 | **Generation:** 1
- **CSV rows:** 33212 | **Core DB:** 33212 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 16400)
- **Excel catalog:** written (29600 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| price-change | 29201 | Vetomikacin 500mg/2ml i.m./i.v. vial / فيتوميكاسين 500مجم/2مل فيال | 17 | 16.5 | 14.25 | 2026-12-22 |
| metadata-update | 29202 | Vetosimvameb 10/20mg 10 tabs / فيتوسيمفاميب 10/20مجم 10 اقراص | 24 | 24 | 0 | 2022-07-09 |
| price-change | 29203 | Vetosimvameb 10/40mg 10 tabs / فيتوسيمفاميب 10/40مجم 10 اقراص | 27 | 26.83 | 27 | 2026-12-22 |
| metadata-update | 29204 | Vetovancin 1 gm i.v. vial / فيتوفانسين 1جم فيال | 176 | 176 | 123 | 2024-12-15 |
| price-change | 29205 | Vetovate-c cream 15 gm / فيتوفيت سي كريم15 جم | 7 | 6.75 | 7 | 2026-12-22 |
| price-change | 29206 | Vetovate-n cream 15 gm / فيتوفيت ان كريم 15 جم | 7 | 6.75 | 7 | 2026-12-22 |
| price-change | 29207 | Vetovate-n oint 15 gm / فيتوفيت ان مرهم 15 جم | 7 | 6.75 | 7 | 2026-12-22 |
| price-change | 29208 | Vetoyagra 100 mg 15 f.c. tabs / فيتوياجرا 100مجم 15 اقراص | 56 | 56.25 | 56.25 | 2026-12-22 |
| metadata-update | 29209 | Vetoyagra 100mg 6 f.c. tabs / فيتوياجرا 100مجم 6 اقراص | 33 | 33 | 18.75 | 2024-04-30 |
| metadata-update | 29210 | Vetoyagra 50 mg 5 f.c. tabs / فيتوياجرا 50مجم 5 اقراص | 15 | 15 | 0 | 2022-06-28 |
| metadata-update | 29211 | Vevtex massage gel 50 gm / فيفتكس جل مساج 50جم | 26 | 26 | 0 | 2022-07-12 |
| metadata-update | 29212 | Vexamod 150mg sr 10 caps / فيكسامود 150مجم 10 كبسولات | 39 | 39 | 0 | 2022-07-20 |
| metadata-update | 29213 | Vexamod 37.5mg 10 s.r. caps / فيكسامود 37.5مجم 10 كبسولات | 20 | 20 | 0 | 2022-07-16 |
| metadata-update | 29214 | Vexamod 75mg sr 10 caps / فيكسامود 75مجم 10 كبسولات | 30 | 30 | 0 | 2022-07-08 |
| new | 29215 | Vexidogrel 75 mg 30 f.c. tab / فيكسيدوجريل 75مجم 30 قرص |  | 87 | 0 | 2026-12-22 |
