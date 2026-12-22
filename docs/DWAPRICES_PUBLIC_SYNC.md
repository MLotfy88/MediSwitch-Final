# DwaPrices public incremental sync (dry-run)

This toolkit uses only public DwaPrices pages. It does **not** use the old paid login, the removed `signin.php`/`lastmore.php` endpoints, or `/premium/server.php`.

## Safety properties

- No writes to `assets/meds.csv`, SQLite, or D1.
- Every source row is eligible for ingestion, including incomplete and test rows.
- Filtering is intentionally left to the application.
- Newer local values are not rolled back by the historical PDF.
- Requests are sequential, delayed, and retried with backoff.
- Reports and checkpoints are written to the ignored `reports/dwaprices/` directory.

## 1. PDF backfill

The PDF is treated as a **historical candidate list**, not as the current source of truth.

```powershell
python scripts/dwaprices_pdf_backfill.py --pdf "C:\path\to\2026prices.pdf"
```

To verify only differing candidates against their current public pages:

```powershell
python scripts/dwaprices_pdf_backfill.py --pdf "C:\path\to\2026prices.pdf" --fetch-live
```

To download the PDF automatically:

```powershell
python scripts/dwaprices_pdf_backfill.py --fetch-live
```

Outputs:

- `pdf_backfill_report.json`: all matched groups, unmatched rows, and parse errors.
- `pdf_backfill_candidates.csv`: reviewable candidate list.
- `live_verified_updates.json`: live records for differing candidates only.
- `run_summary.json`: counters and run metadata.

The default snapshot date comes from the PDF metadata. Override it only when necessary:

```powershell
python scripts/dwaprices_pdf_backfill.py --snapshot-date 2026-03-23
```

## 2. Latest-changes monitor

The continuous update feed is the public table on `https://dwaprices.com/med.php` titled **“آخر التعديلات في بيانات أسعار الأدوية الجديدة”**. It contains both new medicines and existing medicines with new prices. The parser selects the formatted table with the most `med.php?id=` rows, then fetches each row's full `med.php?id=<ID>` page.

Run one iteration:

```powershell
python scripts/dwaprices_public_sync.py
```

The first run fetches details for all rows currently in the ten-row latest table. Later runs fetch only new IDs or rows whose name/price signature changed. Failed rows stay pending and are not marked as seen.

Continuous adaptive mode:

```powershell
python scripts/dwaprices_public_sync.py --iterations 0
```

Defaults:

- Normal: every 300 seconds.
- Repricing wave: every 60 seconds when at least 8 of 10 records changed.
- Quiet: every 900 seconds after 3 unchanged iterations.
- Three seconds between detail requests.

The state is checkpointed in `reports/dwaprices/public_sync/state.json`. Raw records and failures are appended to `history.jsonl`. Stop with Ctrl+C; the checkpoint is preserved.

To reset discovery state without touching application data:

```powershell
python scripts/dwaprices_public_sync.py --reset-state
```

## Resumable backfill

`dwaprices_backfill.py` scans every local ID, prioritizing the most visited medicines. It checkpoints after every batch and resumes from `reports/dwaprices/backfill/state.json`.

Dry-run the next 50 IDs:

```powershell
python scripts/dwaprices_backfill.py
```

Apply a small batch everywhere:

```powershell
python scripts/dwaprices_backfill.py --max 10 --apply --sync-sqlite --d1
```

Continue through the entire database in resumable batches:

```powershell
python scripts/dwaprices_backfill.py --max 0 --apply --sync-sqlite --d1
```

Use `--priority id` for an ID-ordered full scan, or `--start-index N` to override the checkpoint. The default is visit-prioritized scanning, so frequently used prices are refreshed first.

## Repricing waves

The ten-row table alone cannot guarantee complete coverage during a comprehensive repricing. Use the adaptive monitor for new/changed rows and start the resumable backfill during repricing waves. After the wave, return to incremental monitoring plus weekly age-based verification.

## Production apply

The default remains a dry-run. After reviewing reports, production mode is explicitly enabled:

```powershell
python scripts/dwaprices_public_sync.py --apply --sync-sqlite
```

This performs an atomic, backup-first upsert into `assets/meds.csv`, then mirrors its enriched rows into `assets/database/mediswitch_core.db` and `assets/database/mediswitch.db` without deleting interactions or dosage tables. Empty source fields never erase useful existing metadata.

The app's manual sync button now uses `forceFullDrugs: true`. It requests the drugs table from `since=0`, so it repairs stale checkpoints and missed rows. Background sync remains incremental.

When `assets/database/mediswitch_core.db` changes materially, update the marker name in `DatabaseHelper` (for example `db_core_v28_26364_20261220.txt`). This forces an app upgrade to copy the new bundled database instead of keeping the old local database.

D1 is optional and requires `CF_API_TOKEN` or `CLOUDFLARE_API_TOKEN` in the environment:

```powershell
python scripts/dwaprices_public_sync.py --apply --sync-sqlite --d1
```

The existing workflow entry point `scripts/bridge_daily_update.py` now delegates to this public sync. It enables D1 only when an API token exists. `DWAPRICES_REQUIRE_D1=1` makes D1 failure fatal instead of optional.

The PDF has a matching guarded production path:

```powershell
python scripts/dwaprices_pdf_backfill.py --pdf "C:\path\to\2026prices.pdf" --fetch-live --apply --sync-sqlite
```

`--apply` is rejected without `--fetch-live`; stale PDF prices are never applied directly.

## Verify explicit IDs and reconcile D1

Verify one or more IDs without changing data:

```powershell
python scripts/dwaprices_verify_ids.py 9428 9426
```

Apply their current live values to CSV, both SQLite databases, and D1:

```powershell
python scripts/dwaprices_verify_ids.py 9428 9426 --apply --sync-sqlite --d1
```

If D1 has older missing IDs, add only the missing rows and never delete remote extras:

```powershell
python scripts/dwaprices_reconcile_d1.py
python scripts/dwaprices_reconcile_d1.py --apply
```

`Osteocare liquid syrup 120 ml` is `id=9428`; it was an existing local ID with stale metadata, not a new duplicate. Its verified live values are 65 current / 100 old.

## Tests

```powershell
python -m unittest test.test_dwaprices_sync -v
python -m py_compile scripts/dwaprices_common.py scripts/dwaprices_pdf_backfill.py scripts/dwaprices_public_sync.py
```

## Automated workflows

Two GitHub Actions workflows, exactly one job each. Both share the
`dwaprices-data-pipeline` concurrency group so only one runner ever writes the
databases at a time.

### Full Catalog Backfill (`.github/workflows/gap-backfill.yml`)

The gap-closing workflow. It fetches EVERY DwaPrices ID sequentially — 1 up to
50,000 — one medicine at a time, and archives the complete result in ONE Excel
file with exactly the same columns as `assets/meds.csv`:

- `reports/dwaprices/backfill/dwaprices_full_catalog.xlsx` — one `Drugs` sheet,
  28 columns identical to meds.csv, one row per fetched ID, id-sorted.
- `reports/dwaprices/backfill/captured_records.jsonl` — append-only patch log of
  every captured record, committed every run (this is the durable archive).
- A committed cursor (`catalog_state.json`) resumes the sweep after any stop;
  404 IDs are remembered and never re-requested; transient errors retry on
  later runs and an ID is skipped only after 3 failed attempts.
- Every fetched record is also upserted into `meds.csv`, the core SQLite DB and
  D1, so the databases close their gap (and stale prices get corrected) while
  the Excel archive grows.
- The Excel snapshot is committed every 12th run and at completion; regenerate
  it anytime: `python scripts/dwaprices_gap_backfill.py --rebuild-excel`.
- Full sweep ≈ 50,000 requests; at 400 IDs per 30-minute run it completes in
  roughly 2–3 days, then stops (`--restart` starts a fresh verification pass).

### Daily Drug Price Update (`.github/workflows/daily-update.yml`)

The continuous-update workflow. Runs every 20 minutes because the "latest
changes" table on `med.php` rotates on every refresh. Each run reads the table,
fetches every listed medicine page, verifies table price == page price, upserts
into `meds.csv` + core SQLite + D1, reconciles D1 against meds.csv, and posts a
report with records before/after, new/updated counts, and the D1↔CSV match.

Note: the site returns 403 to non-browser User-Agents; `DwapricesHttpClient`
sends a standard browser UA and stays a polite, rate-limited, read-only client.

## Source survey (2026-12-22) — no public "latest updates" feed exists

Exhaustive probing of dwaprices.com for a dependable latest-changes source:

- `med.php` rotating table: random 10 drugs per refresh, many with stale
  `last_price_update` dates — useful only as a cheap opportunistic catcher.
- `lastprices.php` / `lastprices_api.php`: their PAID product (phone + admin
  token login; CSRF endpoint returns empty for the public; client JS is
  commented out). Serves 1000 latest changes with unix-timestamp dates —
  unavailable without a subscription; we do not use paid credentials.
- `database.php`: sells the full database as an Excel file via WhatsApp
  (+201028102056); the free `sample.xlsx` is a static 2026-10-01 snapshot of
  the top-100 popular drugs (structure confirms our field set, plus a
  local/imported flag we could derive).
- `ause.php?id=N` (active-substance listings): ~100 drug links each, no prices
  or dates. `phsearch.php`: pharmacy directory. Guessed update endpoints: 404.

Conclusion: the ID sweep (this repo's gap-backfill) is the only legitimate
freshness mechanism; there is no public feed to replace it.

## Rights and operation

Public accessibility and `robots.txt` permission are not a redistribution license. Before commercial, full-scale synchronization, obtain written permission covering periodic fetching, republishing, attribution, and allowed request rates. Never reuse an expired subscription token.
