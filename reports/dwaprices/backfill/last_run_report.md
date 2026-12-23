## Full Catalog Backfill Report — 2026-12-23T00:22:47+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (31601 → 32000 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 41
- **Updated in meds.csv:** 359 (real price changes: 122 | metadata enrichment only: 237)
- **Unchanged:** 0
- **Captured total (Excel rows):** 32000
- **Next cursor:** 32001 of 50000 | **Remaining to visit:** 18000 | **Generation:** 1
- **CSV rows:** 34009 | **Core DB:** 34009 | **D1:** 34009
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `ok` (400 rows)
- **D1 sync:** `synced` (retried pending: 18400, queued for retry: 0)
- **Excel catalog:** written (32000 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| new | 31601 | Vivanta mix hair lotion 5 vials x 10 ml / فيفانتا ميكس لوسيون 5 فيال 10 مل |  | 350 | 0 | 2026-12-23 |
| new | 31602 | Vivanta mix hair shampoo 250 ml / فيفانتا ميكس شامبو للشعر 250 مل |  | 180 | 0 | 2026-12-23 |
| price-change | 31603 | Aaa-31603 / ششش-31603 | 180 | 1 | 180 | 2026-12-23 |
| metadata-update | 31604 | Vivanta mix plus hair serum 100 ml / فيفانتا ميكس بلس سيرم للشعر 100 مل | 325 | 325 | 250 | 2024-03-04 |
| new | 31605 | Vivofer 24 chew. tabs / فيفوفير 24 قرص مضغ |  | 60 | 0 | 2026-12-23 |
| price-change | 31606 | Vivolat 10 sachets / فيفولات 10 اكياس | 100 | 119 | 109 | 2026-12-23 |
| metadata-update | 31607 | Vonacidan 10 mg 20 f.c.tabs / فوناسيدان 10مجم 20 قرص | 72 | 72 | 64 | 2024-07-29 |
| metadata-update | 31608 | Vonacidan 20 mg 28 f.c.tabs / فوناسيدان 20مجم 28 قرص | 192 | 192 | 138 | 2025-05-24 |
| new | 31609 | Wadybaby cream 60 gm / وادي بيبي كريم 60 جم |  | 34 | 0 | 2026-12-23 |
| new | 31610 | Weedobon massage gel 60 gm / ويدوبون مساج جل 60 جم |  | 48 | 0 | 2026-12-23 |
| new | 31611 | Weedobon baby cream 100 gm / ويدوبون كريم 100 جم |  | 55 | 0 | 2026-12-23 |
| new | 31612 | Weedobon hair serum 100 ml / ويدوبون سيرم للشعر 100 مل |  | 150 | 0 | 2026-12-23 |
| new | 31613 | Weedobon hair shampoo 200 ml / ويدوبون شامبو للشعر 200 مل |  | 120 | 0 | 2026-12-23 |
| metadata-update | 31614 | Wega 20 sachet / ويجا 20 كيس | 170 | 170 | 135 | 2023-11-22 |
| metadata-update | 31615 | Well femme intimate feminine wash 200 ml / ويل فيم غسول منظف للسيدات 200 مل | 75 | 75 | 55 | 2025-08-08 |
