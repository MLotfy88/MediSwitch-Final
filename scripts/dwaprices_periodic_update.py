#!/usr/bin/env python3
"""Periodic DwaPrices catalog refresh (separate from the full backfill).

Cycles every real catalog ID (1..catalog_end_id) forever, refreshing prices and
metadata and applying only real changes to meds.csv, the bundled SQLite DBs and
D1. Placeholder pages past the real catalog are never ingested.

The implementation lives in dwaprices_gap_backfill.py; this wrapper only forces
--periodic so the dedicated periodic workflow can never accidentally start a
full ID sweep or reset the cursor.
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = str(ROOT / "scripts")
if SCRIPTS not in sys.path:
    sys.path.insert(0, SCRIPTS)

from dwaprices_gap_backfill import main  # noqa: E402


if __name__ == "__main__":
    if "--periodic" not in sys.argv:
        sys.argv.append("--periodic")
    raise SystemExit(main())
