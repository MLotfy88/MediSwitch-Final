## Full Catalog Backfill Report — 2026-12-22T22:27:09+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (30001 → 30400 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 132
- **Updated in meds.csv:** 268 (real price changes: 72 | metadata enrichment only: 196)
- **Unchanged:** 0
- **Captured total (Excel rows):** 30400
- **Next cursor:** 30401 of 50000 | **Remaining to visit:** 19600 | **Generation:** 1
- **CSV rows:** 33386 | **Core DB:** 33386 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 17200)
- **Excel catalog:** written (30400 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| price-change | 30001 | Zolapar 0.25mg 10 tab / زولابار 0.25مجم 10 اقراص | 5 | 4.5 | 5 | 2026-12-22 |
| metadata-update | 30002 | Zolapar 0.5mg 20 tab / زولابار 0.5مجم 20 اقراص | 12 | 12 | 0 | 2022-07-17 |
| metadata-update | 30003 | Zolapar 2mg 20 tab / زولابار 2 مجم 20 قرص | 15 | 15 | 0 | 2022-07-10 |
| metadata-update | 30004 | Zolapar xr 0.5mg 20 tab / زولابار اكس ار 0.5مجم 20 اقراص | 12 | 12 | 0 | 2022-07-24 |
| price-change | 30005 | Bonefit 5000 i.u. 30 tabs / بونفيت 5000 وحدة دولية 30 قرص | 90 | 120 | 90 | 2026-12-22 |
| new | 30006 | Zolapar xr 3mg 10 tablets / زولابار اكس ار 3مجم 10 اقراص |  | 12.6 | 0 | 2026-12-22 |
| metadata-update | 30007 | Zolatilol ophthalmic sol. 5 ml / زولاتيلول قطرة للعين 5مل | 50 | 50 | 0 | 2022-07-15 |
| metadata-update | 30008 | Zolguard 500mg 20 tab / زولجارد 500مجم 20 اقراص | 9 | 9 | 0 | 2022-07-10 |
| metadata-update | 30009 | Zolidocyrl 200mg 6 tabs / زوليدوكيرل 200مجم 6 اقراص | 299 | 299 | 208 | 2025-06-29 |
| price-change | 30010 | Zolifutal 100mg/5ml susp. 60 ml / زوليفوتال 100مجم/5مل معلق 60 مل | 14 | 13.5 | 14 | 2026-12-22 |
| metadata-update | 30011 | Zolifutal 500 mg 12 f.c. tablets / زوليفيوتال 500مجم 12 قرص | 37 | 37 | 0 | 2023-02-04 |
| price-change | 30012 | Zollipak 15mg 10 caps / زوليباك 15مجم 10 كبسول | 22 | 22.2 | 22 | 2026-12-22 |
| price-change | 30013 | Zollipak 30mg 10 caps / زوليباك 30مجم 10 كبسول | 34 | 33.6 | 34 | 2026-12-22 |
| metadata-update | 30014 | Zomegipral 40mg powder for i.v. inf. vial / زوميجيبرال 40مجم فيال وريدي | 48 | 48 | 32.5 | 2024-09-19 |
| price-change | 30015 | Azemibe 10/20mg 30 f.c. tabs / ازيميب 10/20 مجم 30 قرص | 33 | 198 | 33 | 2026-12-22 |
