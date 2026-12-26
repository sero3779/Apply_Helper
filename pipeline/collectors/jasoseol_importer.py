#!/usr/bin/env python3
"""
Collector 3: Universal Multi-Sector / Jasoseol-format JSON Importer.

Note on jasoseol.com:
  jasoseol.com applies Cloudflare bot protection on datacenter IPs (such as
  GitHub Actions runners) and restricts unauthorized automated scraping in its
  Terms of Service. Instead of attempting to bypass anti-bot controls, this
  adapter cleanly ingests standardized recruitment JSON feeds (e.g., exported
  company feeds, authorized APIs, or locally curated JSON files) covering
  대기업, 중견기업, 스타트업, 금융권, 공기업, 병원·연구기관 across all job families.

Usage:
  python3 pipeline/collectors/jasoseol_importer.py --input data/pending/universal-postings.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from db_upsert import open_db, upsert_posting  # noqa: E402
from export_static import export_static  # noqa: E402


def import_json_feed(input_path: Path, db_path: Path, out_dir: Path) -> int:
    data = json.loads(input_path.read_text(encoding="utf-8"))
    records = data if isinstance(data, list) else data.get("items") or []

    schema_path = Path(__file__).resolve().parent.parent / "schema_v2.sql"
    conn = open_db(db_path, schema_path)
    count = 0
    for rec in records:
        rec.setdefault("sourceType", "JASOSEOL")
        upsert_posting(conn, rec)
        count += 1

    conn.commit()
    conn.close()
    if count > 0:
        export_static(db_path, out_dir)
    print(f"Imported {count} postings from {input_path}")
    return count


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent.parent
    parser = argparse.ArgumentParser(description="Import standardized multi-sector JSON feed into v2 DB")
    parser.add_argument("--input", type=Path, required=True, help="JSON feed file path")
    parser.add_argument("--db", type=Path, default=root / "data" / "apply_helper.db")
    parser.add_argument("--out", type=Path, default=root / "site" / "data")
    args = parser.parse_args()
    import_json_feed(args.input, args.db, args.out)
