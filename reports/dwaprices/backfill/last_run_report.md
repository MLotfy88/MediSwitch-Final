## Full Catalog Backfill Report — 2026-12-22T21:59:56+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (29601 → 30000 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 42
- **Updated in meds.csv:** 358 (real price changes: 119 | metadata enrichment only: 239)
- **Unchanged:** 0
- **Captured total (Excel rows):** 30000
- **Next cursor:** 30001 of 50000 | **Remaining to visit:** 20000 | **Generation:** 1
- **CSV rows:** 33254 | **Core DB:** 33254 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 16800)
- **Excel catalog:** written (30000 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| new | 29601 | Aaa-29601 / ششش-29601 |  | 1 | 0 | 2026-12-22 |
| metadata-update | 29602 | Votriaxone 1 gm i.m vial / فوترياكسون 1جرام فيال عضل | 56 | 56 | 39 | 2024-12-08 |
| metadata-update | 29603 | Votriaxone 500 mg i.m vial / فوترياكسون 500مجم حقن عضل فيال | 46 | 46 | 32 | 2025-06-19 |
| metadata-update | 29604 | Votrient 200 mg 30 f.c. tab / فوترينت 200مجم 30 اقراص | 4,641 | 4641 | 2380 | 2024-11-04 |
| metadata-update | 29605 | Votrient 400mg 30 f.c. tab / فوترينت 400مجم 30 قرص | 9,281 | 9281 | 4387 | 2024-11-06 |
| metadata-update | 29606 | Voxazoldin 2mg/ml iv inf. vial 300 ml / فوكسازولدين 2مجم/مل فيال 300 مل حقن وريد | 255 | 255 | 120 | 2024-12-07 |
| metadata-update | 29607 | Voxazoldin 2mg/ml iv inf. vial 100 ml / فوكسازولدين 2مجم/مل فيال حقن وريدي 100 م | 127 | 127 | 88.5 | 2024-12-07 |
| metadata-update | 29608 | Voxazoldin 600 mg 10 f.c. tablets / فوكسازولدين 600مجم 10 قرص | 149 | 149 | 97.5 | 2024-12-07 |
| price-change | 29609 | Aaa-29609 / ششش-29609 | 56 | 1 | 56 | 2026-12-22 |
| price-change | 29610 | Aaa-29610 / ششش-29610 | 48 | 1 | 48 | 2026-12-22 |
| price-change | 29611 | Vucefetax 1 gm i.m./i.v. vial / فوسيفتاكس 1جم فيال | 14 | 13.5 | 14 | 2026-12-22 |
| metadata-update | 29612 | Vudinine 100 mg 10 f.c. tabs / فودينين 100مجم 10 اقراص | 30 | 30 | 0 | 2022-07-15 |
| metadata-update | 29613 | Vulga cream 30 gm / فولجا كريم 30 جرام | 85 | 85 | 75 | 2026-03-04 |
| metadata-update | 29614 | Wakefinate 150 mg 10 tab / واكفينات 150مجم 10 اقراص | 32 | 32 | 0 | 2022-08-02 |
| metadata-update | 29615 | Wakefinate 50 mg 30 tab / واكفينات 50مجم 30 اقراص | 69 | 69 | 0 | 2022-07-28 |
