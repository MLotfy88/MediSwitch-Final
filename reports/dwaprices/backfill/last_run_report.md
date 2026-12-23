## Full Catalog Backfill Report — 2026-12-23T02:12:09+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (33201 → 33600 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 0
- **Updated in meds.csv:** 400 (real price changes: 33 | metadata enrichment only: 367)
- **Unchanged:** 0
- **Captured total (Excel rows):** 33600
- **Next cursor:** 33601 of 50000 | **Remaining to visit:** 16400 | **Generation:** 1
- **CSV rows:** 34011 | **Core DB:** 34011 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 800)
- **Excel catalog:** written (33600 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| metadata-update | 33201 | Metoject 25 mg/0.5 ml i.m./i.v./s.c. prefilled syringe / ميتوجيكت 25مجم/0.5 مل س | 316 | 316 | 0 | 2026-12-21 |
| metadata-update | 33202 | Metoject 7.5 mg/0.15 ml i.m./i.v./s.c. prefilled syringe / ميتوجيكت 7.5مجم/0.15  | 205 | 205 | 0 | 2026-12-21 |
| metadata-update | 33203 | Metronidazole-mup 250 mg 20 f.c. tabs / ميترونيدازول -المهن 250مجم 20 قرص | 11 | 11 | 7.2 | 2024-12-11 |
| price-change | 33204 | Aaa-33204 / ششش-33204 | 90 | 1 | 90 | 2026-12-23 |
| metadata-update | 33205 | Mica 20 f.c. tabs / ميكا 20 قرص | 120 | 120 | 100 | 2025-08-03 |
| metadata-update | 33206 | Mila 10 sachets / ميلا 10 كيس | 59 | 59 | 0 | 2026-12-21 |
| metadata-update | 33207 | Milkita 30 tab / ميلكيتا 30 قرص | 125 | 125 | 100 | 2026-03-10 |
| metadata-update | 33208 | Aaa-33208 / ششش-33208 | 1 | 1 | 0 | 2026-12-21 |
| price-change | 33209 | Miniro pieces 10 pieces / مينيرو 10 قطع | 88 | 96 | 88 | 2026-12-23 |
| metadata-update | 33210 | Minoxidil-mup 5% foam 150 ml / مينوكسيديل -موب 5% فوم 150 مل | 181 | 181 | 120 | 2024-12-04 |
| metadata-update | 33211 | Mirano trolita 360 ml ors / ميرانو تروليتا 360 مل | 35 | 35 | 0 | 2026-12-21 |
| price-change | 33212 | Mirpresion 30 mg 30 tabs / ميربريشن 30مجم 30 قرص | 152 | 151.5 | 135 | 2026-12-23 |
| metadata-update | 33213 | Misha multivitamins 120 ml / ميشا مالتفيتامينس 120 مل | 44 | 44 | 0 | 2026-12-21 |
| metadata-update | 33214 | Misspino 10 sachets / ميسبينو10 اكياس | 100 | 100 | 0 | 2026-12-21 |
| metadata-update | 33215 | Mobiease cream 60 gm / موبي ايز كريم 60 جم | 80 | 80 | 40 | 2026-03-10 |
