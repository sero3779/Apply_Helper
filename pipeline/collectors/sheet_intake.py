#!/usr/bin/env python3
"""
Collector 2: Google Sheets Report Intake -> Automated Schedule Extraction.

Reads newly submitted job posting URLs from the published CSV export of the
user's Google Sheet (created via apps-script/Code.gs), runs extract_schedule.py
(Gemini Vision/PDF/HTML parser), and upserts them into data/apply_helper.db.

Required GitHub Secret:
  REPORT_SHEET_CSV_URL (Google Sheets > 파일 > 공유 > 웹에 게시 > CSV 링크)
Optional GitHub Secret:
  GEMINI_API_KEY (for high-accuracy Korean PDF/Image/HTML schedule extraction)
"""

from __future__ import annotations

import csv
import io
import os
import sys
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from db_upsert import open_db, upsert_posting  # noqa: E402
from export_static import export_static  # noqa: E402
from extract_schedule import run_extraction  # noqa: E402


def sync_sheet_reports(db_path: Path, out_dir: Path, limit: int = 10) -> int:
    csv_url = os.environ.get("REPORT_SHEET_CSV_URL", "").strip()
    if not csv_url:
        print("REPORT_SHEET_CSV_URL not set; skipping sheet intake collector.")
        return 0

    resp = requests.get(csv_url, timeout=20)
    resp.raise_for_status()
    resp.encoding = "utf-8"

    reader = csv.DictReader(io.StringIO(resp.text))
    schema_path = Path(__file__).resolve().parent.parent / "schema_v2.sql"
    conn = open_db(db_path, schema_path)

    processed = 0
    for row in reader:
        if processed >= limit:
            break
        status = (row.get("상태") or "").strip().upper()
        url = (row.get("공고URL") or "").strip()
        if status != "PENDING" or not url:
            continue

        org_hint = (row.get("기업/기관명") or "").strip() or None
        try:
            extracted = run_extraction(file_path=None, url=url, org_hint=org_hint)
            extracted["sourceType"] = "SHEET_REPORT"
            upsert_posting(conn, extracted)
            processed += 1
            print(f"Processed reported URL: {url}")
        except Exception as exc:
            print(f"Failed to process {url}: {exc}", file=sys.stderr)

    conn.commit()
    conn.close()
    if processed > 0:
        export_static(db_path, out_dir)
    print(f"Sheet intake finished: processed {processed} pending URLs.")
    return processed


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent.parent
    sync_sheet_reports(root / "data" / "apply_helper.db", root / "site" / "data")
