## Full Catalog Backfill Report — 2026-12-23T01:45:03+00:00

- **Mode:** `production`
- **Swept IDs this run:** 400 (32801 → 33200 priority)
- **Fetched OK:** 400
- **Not found (404, skipped permanently):** 0
- **Failed (will retry):** 0
- **Inserted into meds.csv:** 0
- **Updated in meds.csv:** 400 (real price changes: 61 | metadata enrichment only: 339)
- **Unchanged:** 0
- **Captured total (Excel rows):** 33200
- **Next cursor:** 33201 of 50000 | **Remaining to visit:** 16800 | **Generation:** 1
- **CSV rows:** 34011 | **Core DB:** 34011 | **D1:** None
- **CSV round-trip verify:** `ok` (400 rows)
- **D1 round-trip verify:** `error: D1 query failed: HTTP 400 {'messages': [], 'result': [], 'success': False, 'errors': [{'code': 7500, 'message': "Your account has exceeded D1's free tier daily row read limit. Upgrade to a paid plan or wait until tomorrow (midnight UTC) to continue. See https://developers.cloudflare.com/d1/platform/limits/ for more details."}]}` (0 rows)
- **D1 sync:** `error` (retried pending: 0, queued for retry: 400)
- **Excel catalog:** deferred (run 43 % 4; 400 captures in JSONL)

### Sample of this run (15 of 400)

| Status | ID | Name | Price before | Price after | Old price | Last update |
|---|---:|---|---:|---:|---:|---|
| metadata-update | 32801 | Epicopentin 100 mg 30 caps / ابيكوبنتين 100 مجم 30 قرص | 51 | 51 | 34.5 | 2025-05-02 |
| metadata-update | 32802 | Epicopentin 300 mg 30 caps / ابيكوبنتين 300 مجم 30 قرص | 96 | 96 | 69 | 2024-11-17 |
| metadata-update | 32803 | Epicopentin 400 mg 30 caps / ابيكوبنتين 400 مجم 30 قرص | 126 | 126 | 93 | 2024-12-20 |
| metadata-update | 32804 | Epifluver 200 mg 40 f.c.tabs / ابيفلوفير 200مجم 40 قرص | 812 | 812 | 0 | 2026-12-21 |
| metadata-update | 32805 | Aaa-32805 / ششش-32805 | 1 | 1 | 0 | 2026-12-21 |
| metadata-update | 32806 | Erectalis 5 mg 30 tabs / اريكتاليس 5مجم 2 قرص | 252 | 252 | 187.5 | 2025-04-10 |
| metadata-update | 32807 | Erelzi 25 mg 4 pref. syringes / ايريلزي 25مجم 4 سرنجة | 3277 | 3277 | 0 | 2026-12-21 |
| metadata-update | 32808 | Erelzi 50 mg 4 pref. syringes / ايريلزي 50مجم 4 سرنجة | 5409 | 5409 | 0 | 2026-12-21 |
| metadata-update | 32809 | Ergopreno 600.000 i.u./1.5ml 3 i.m./oral amp / ايرجوبرينو 600.000 وحدة دولية 1.5 | 120 | 120 | 63 | 2026-01-15 |
| price-change | 32810 | Escanor vit 20 tabs / ايسكانور فيت 20 قرص | 89 | 88.5 | 70 | 2026-12-23 |
| metadata-update | 32811 | Aaa-32811 / ششش-32811 | 1 | 1 | 0 | 2026-12-21 |
| metadata-update | 32812 | Esctikana 10 mg 14 f.c.tabs / استيكانا 10مجم 20 قرص | 17 | 17 | 0 | 2026-12-21 |
| metadata-update | 32813 | Esomeprazole-eva 20mg 20 e.c. tabs / ايزوميبرازول -ايفا 20مجم 20 قرص | 82 | 82 | 0 | 2026-12-21 |
| metadata-update | 32814 | Esomeprazole-eva 40mg 20 e.c. tabs / ايزوميبرازول -ايفا 40 مجم 20 قرص | 116 | 116 | 96 | 2024-06-27 |
| metadata-update | 32815 | Ethyl alcohol 70% (adco) bottle 110 ml / ايثيل الكوهول 70% 110 مل | 16 | 16 | 0 | 2026-12-21 |
