## Full Catalog Backfill Report — 2026-12-22T22:54:14+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (30401 → 30800 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 186
- **Updated in meds.csv:** 214 (real price changes: 44 | metadata enrichment only: 170)
- **Unchanged:** 0
- **Captured total (Excel rows):** 30800
- **Next cursor:** 30801 of 50000 | **Remaining to visit:** 19200 | **Generation:** 1
- **CSV rows:** 33572 | **Core DB:** 33572 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 17600)
- **Excel catalog:** written (30800 rows)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| new | 30401 | Destina baby cream 60 gm / ديستينا بيبي كريم 60 جم |  | 49 | 0 | 2026-12-22 |
| new | 30402 | Destina lotion 120 ml / ديستينا لوشن 120 مل |  | 85 | 0 | 2026-12-22 |
| metadata-update | 30403 | Devinio cream 30 gm / ديفينيو كريم 30 جم | 225 | 225 | 159 | 2026-02-26 |
| new | 30404 | Devinio gel 30 gm / ديفينيو جل 30 جم |  | 495 | 289 | 2026-12-22 |
| new | 30405 | Diaxnol 200mg 20 caps / دياكسنول 200مجم 20 كبسولة |  | 18 | 0 | 2026-12-22 |
| new | 30406 | Diaxnol 220mg/5ml 60ml susp / دياكسنول 220مجم5مل 60 مل معلق |  | 10.5 | 0 | 2026-12-22 |
| metadata-update | 30407 | Digenorm 20 enteric coated tab. (now digestozyme) / دايجنورم 20 قرص | 62 | 62 | 0 | 2023-05-26 |
| new | 30408 | Digeplore 10 sachets / ديجيبلور 10 اكياس |  | 175 | 165 | 2026-12-22 |
| price-change | 30409 | Aaa-30409 / ششش-30409 | 19 | 1 | 19 | 2026-12-22 |
| price-change | 30410 | Aaa-30410 / ششش-30410 | 13 | 1 | 13 | 2026-12-22 |
| new | 30411 | Diomacte 1000mg/5ml susp. 90 ml / ديوماكت 1000مجم/5مل معلق 90 مل |  | 11 | 0 | 2026-12-22 |
| new | 30412 | Aaa-30412 / ششش-30412 |  | 1 | 0 | 2026-12-22 |
| metadata-update | 30413 | District hair lotion 100 ml / ديستريكت لوسيون للشعر 100 مل | 150 | 150 | 85 | 2025-02-18 |
| metadata-update | 30414 | Diviton-d 200 i.u./drop oral drops 10 ml / ديفيتون د 200 وحدة دولية نقط للفم 10  | 60 | 60 | 50 | 2026-04-15 |
| metadata-update | 30415 | Dolzinc-c strips 30 caps / دولزنك سي 30 كبسولة | 130 | 130 | 68 | 2025-04-10 |
