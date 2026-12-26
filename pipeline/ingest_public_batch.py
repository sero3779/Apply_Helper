#!/usr/bin/env python3
"""
Apply Helper · 공기업 공개채용(공채) 전용 배치 반영 & 검증 도구

안티그래비티 정기 자동화 에이전트가 수집/판독한 공고 JSON 배열을 검증한 뒤
data/apply_helper.db 에 멱등(upsert) 반영하고 site/data/ 정적 JSON 을 재생성합니다.

엄격 필터 규칙:
  - 공기업·공공기관·금융공기업(PUBLIC, FINANCE, HOSPITAL_RESEARCH)만 허용
  - 제외: 수시채용, 무기계약직(공무직), 기간제·계약직·임시직·위촉직, 체험형 인턴
  - 포함: 정규직 / 채용형(채용연계형) 인턴 공개채용(공채), 확정 날짜 일정 2건 이상 권장

사용법:
  python3 pipeline/ingest_public_batch.py --input /tmp/new_postings.json
  python3 pipeline/ingest_public_batch.py --input /tmp/new_postings.json --dry-run
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

from db_upsert import open_db, upsert_posting
from export_static import export_static

ALLOWED_ORG_TYPES = {"PUBLIC", "FINANCE", "HOSPITAL_RESEARCH"}

EXCLUDE_KEYWORDS = (
    "수시채용",
    "수시모집",
    "상시채용",
    "상시모집",
    "무기계약",
    "공무직",
    "업무직",
    "실무직",
    "기간제",
    "계약직",
    "촉탁",
    "위촉직",
    "임시직",
    "단기",
    "체험형",
    "휴직대체",
    "대체인력",
    "아르바이트",
    "별정직",
)

ALLOWED_EMPLOYMENT_TYPES = {"FULL_TIME", "INTERN_CONVERSION"}
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def validate_public_open_recruitment(rec: dict[str, Any], min_dated_events: int = 2) -> tuple[bool, str]:
    org = (rec.get("organizationName") or "").strip()
    title = (rec.get("title") or "").strip()
    if not org or not title:
        return False, "기관명 또는 공고 제목 누락"

    org_type = rec.get("orgType") or "PUBLIC"
    if org_type not in ALLOWED_ORG_TYPES:
        return False, f"공기업/공공기관 외 제외 (orgType={org_type})"

    # 채용형 인턴은 허용하되, 순수 제외 키워드가 제목에 들어가면 차단
    title_compact = re.sub(r"\s+", "", title)
    for kw in EXCLUDE_KEYWORDS:
        if kw in title_compact:
            # 예: "정규직 및 별정직"처럼 정규직 공채가 함께 명시된 경우 예외 허용 여부 검사
            if kw == "별정직" and ("정규직" in title_compact or "신입사원" in title_compact):
                continue
            return False, f"제외 키워드 포함: '{kw}'"

    emp_types = rec.get("employmentTypes") or ["FULL_TIME"]
    if not any(et in ALLOWED_EMPLOYMENT_TYPES for et in emp_types):
        return False, f"허용되지 않는 채용형태: {emp_types}"

    events = rec.get("events") or []
    dated_events = [e for e in events if e.get("startDate") and ISO_DATE_RE.match(str(e["startDate"]))]
    has_application = any(e.get("eventType") == "APPLICATION" and e.get("startDate") for e in events)
    if not has_application:
        return False, "지원서 접수(APPLICATION) 확정 일정 없음"
    if len(dated_events) < min_dated_events:
        return False, f"확정 전형 일정 부족 ({len(dated_events)}건 < 최소 {min_dated_events}건)"

    return True, "OK"


def ingest_batch(input_path: Path, db_path: Path, out_dir: Path, dry_run: bool = False, min_events: int = 2) -> None:
    raw = json.loads(input_path.read_text(encoding="utf-8"))
    records = raw if isinstance(raw, list) else raw.get("items") or []

    accepted: list[dict[str, Any]] = []
    rejected: list[tuple[str, str]] = []

    for rec in records:
        ok, reason = validate_public_open_recruitment(rec, min_dated_events=min_events)
        label = f"{rec.get('organizationName', '?')} - {rec.get('title', '?')}"
        if ok:
            accepted.append(rec)
        else:
            rejected.append((label, reason))

    print(f"검증 결과: 통과 {len(accepted)}건 / 제외 {len(rejected)}건")
    for label, reason in rejected:
        print(f"  [제외] {label} ({reason})")

    if dry_run or not accepted:
        return

    schema_path = Path(__file__).resolve().parent / "schema_v2.sql"
    conn = open_db(db_path, schema_path)
    upserted_ids = []
    for rec in accepted:
        rec.setdefault("orgType", "PUBLIC")
        rec.setdefault("sourceType", "ALIO")
        pid = upsert_posting(conn, rec)
        upserted_ids.append((pid, rec["organizationName"], rec["title"]))
    conn.commit()
    conn.close()

    export_static(db_path, out_dir)
    for pid, org, title in upserted_ids:
        print(f"  [반영] #{pid} {org} · {title}")


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Validate and ingest 공기업 공채 JSON batch")
    parser.add_argument("--input", type=Path, required=True, help="JSON file with postings array")
    parser.add_argument("--db", type=Path, default=root / "data" / "apply_helper.db")
    parser.add_argument("--out", type=Path, default=root / "site" / "data")
    parser.add_argument("--min-events", type=int, default=2, help="Minimum dated recruitment events required")
    parser.add_argument("--dry-run", action="store_true", help="Validate only without writing DB")
    args = parser.parse_args()
    ingest_batch(args.input, args.db, args.out, dry_run=args.dry_run, min_events=args.min_events)
