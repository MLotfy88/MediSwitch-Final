#!/usr/bin/env python3
"""Mirror the Sanity-hosted blog images into the MediSwitch web bundle.

The migrated articles hotlink images from ``cdn.sanity.io`` (project
``0yg7e2xs``). The old Sanity project may be deactivated at any time, so this
script downloads every referenced image once, saves it under
``web/public/images/blog/`` and emits:

  * ``--map-out``  JSON mapping ``remote URL -> local path`` (committed)
  * ``--sql-out``  UPDATE statements that switch D1 rows to the local paths

Usage (from repo root):
  python scripts/blog/mirror_images.py \\
      --input "$TEMP/sanity_export.ndjson" \\
      --out-dir web/public/images/blog \\
      --map-out scripts/blog/image_map.json \\
      --sql-out "$TEMP/blog_image_updates.sql"
"""

from __future__ import annotations

import argparse
import json
import re
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
)


def normalize_url(url: str) -> str:
    """Match the URL normalization the blog cleaner applies (w=1200)."""
    return re.sub(r"([?&])w=\d+", r"\1w=1200", url.strip())


def collect_image_urls(export_path: Path) -> set[str]:
    urls: set[str] = set()
    with export_path.open(encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            if row.get("_type") != "article":
                continue
            main_image = row.get("mainImage") or {}
            url = str(main_image.get("thumb") or "").strip()
            if url.startswith("http"):
                urls.add(normalize_url(url))
    return urls


def download(url: str, dest: Path) -> None:
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(request, timeout=60) as response:
        content_type = response.headers.get("Content-Type", "")
        data = response.read()
    if not content_type.startswith("image/") or len(data) < 1000:
        raise RuntimeError(f"bad response for {url}: type={content_type} size={len(data)}")
    dest.write_bytes(data)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Sanity NDJSON export path")
    parser.add_argument("--out-dir", default=str(HERE.parent.parent / "web" / "public" / "images" / "blog"))
    parser.add_argument("--map-out", default=str(HERE / "image_map.json"))
    parser.add_argument("--sql-out", default="")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    urls = collect_image_urls(Path(args.input))
    print(f"Unique Sanity image URLs found: {len(urls)}")

    mapping: dict[str, str] = {}
    failures: list[str] = []
    for url in sorted(urls):
        path_part = url.split("?", 1)[0]
        name = path_part.rsplit("/", 1)[-1]
        safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", name) or "image"
        if "." not in safe_name:
            safe_name += ".jpg"
        dest = out_dir / safe_name
        if dest.exists() and dest.stat().st_size > 1000:
            print(f"  cached: {safe_name} ({dest.stat().st_size:,} bytes)")
        else:
            try:
                download(url, dest)
                print(f"  downloaded: {safe_name} ({dest.stat().st_size:,} bytes)")
            except Exception as exc:  # noqa: BLE001
                failures.append(url)
                print(f"  FAILED: {url} -> {exc}")
                continue
        mapping[url] = f"/images/blog/{safe_name}"

    map_path = Path(args.map_out)
    map_path.write_text(
        json.dumps(mapping, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    print(f"Mapping written: {map_path} ({len(mapping)} entries)")

    if args.sql_out:
        sql_path = Path(args.sql_out)
        with sql_path.open("w", encoding="utf-8", newline="\n") as out:
            for remote, local in sorted(mapping.items()):
                remote_sql = remote.replace("'", "''")
                local_sql = local.replace("'", "''")
                out.write(
                    "UPDATE blog_articles SET image_url = "
                    f"'{local_sql}' WHERE image_url = '{remote_sql}';\n"
                )
        print(f"Update SQL written: {sql_path}")

    if failures:
        print(f"{len(failures)} downloads failed:")
        for url in failures:
            print(f"  {url}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
