#!/usr/bin/env python3
"""Compatibility entry point for the existing daily-update workflow.

Replaces the removed paid login flow with the public, incremental DwaPrices sync.
Credentials are read only from environment secrets by the D1 helper when enabled.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "dwaprices_public_sync.py"


def main() -> int:
    command = [
        sys.executable,
        str(SCRIPT),
        "--iterations",
        os.getenv("DWAPRICES_ITERATIONS", "1"),
        "--base-interval",
        os.getenv("DWAPRICES_BASE_INTERVAL", "300"),
        "--surge-interval",
        os.getenv("DWAPRICES_SURGE_INTERVAL", "60"),
        "--idle-interval",
        os.getenv("DWAPRICES_IDLE_INTERVAL", "900"),
        "--detail-delay",
        os.getenv("DWAPRICES_DETAIL_DELAY", "3"),
        "--apply",
        "--sync-sqlite",
    ]
    if os.getenv("CF_API_TOKEN") or os.getenv("CLOUDFLARE_API_TOKEN"):
        command.append("--d1")
    if os.getenv("DWAPRICES_REQUIRE_D1") == "1":
        command.append("--require-d1")
    return subprocess.run(command, cwd=ROOT, check=False).returncode


if __name__ == "__main__":
    raise SystemExit(main())
