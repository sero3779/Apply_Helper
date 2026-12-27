#!/usr/bin/env python3
"""
Shared idempotent upsert helper for the Apply Helper v2 SQLite database.
Accepts normalized posting dictionaries from any collector or OCR extractor.
"""

from __future__ import annotations

import json
import re
import sqlite3
from pathlib import Path
from typing import Any

FAMILY_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("IT_DEVELOPMENT", ("개발", "백엔드", "프론트", "소프트웨어", "sw", "ai", "데이터", "보안", "클라우드", "전산", "ict", "it", "시스템", "네트워크")),
    ("ELECTRICAL_ELECTRONICS", ("전기", "전자", "반도체", "회로", "제어", "통신", "배전", "송전", "발전")),
    ("MECHANICAL_MANUFACTURING", ("기계", "설비", "생산", "제조", "공정", "품질", "qa", "qc", "차량", "원자력", "금속", "화공기계")),
    ("CONSTRUCTION_CIVIL", ("토목", "건축", "건설", "조경", "도시", "측량", "플랜트", "시공")),
    ("MEDICAL_HEALTH", ("간호", "의료", "병원", "약사", "약무", "방사선", "임상병리", "치위생", "보건")),
    ("CHEMICAL_BIO", ("화학", "화공", "바이오", "제약", "임상시험", "임상개발", "생명", "신약")),
    ("ENV_ENERGY_SAFETY", ("환경", "에너지", "안전", "방재", "기후", "탄소", "보건안전")),
    ("FINANCE_ACCOUNTING", ("금융", "은행", "보험", "증권", "재무", "회계", "세무", "투자", "여신", "심사", "경제")),
    ("LAW_ADMIN", ("법률", "법무", "행정", "인사", "hr", "노무", "총무", "감사", "윤리")),
    ("MARKETING_PR", ("마케팅", "홍보", "pr", "광고", "브랜드", "퍼포먼스", "그로스")),
    ("SALES_CS", ("영업", "세일즈", "제휴", "사업개발", "bd", "cs", "cx", "고객")),
    ("DESIGN_MEDIA", ("디자인", "디자이너", "ux", "ui", "영상", "pd", "콘텐츠", "미디어", "방송")),
    ("LOGISTICS_TRADE", ("물류", "유통", "무역", "구매", "소싱", "scm", "md", "해운")),
    ("RESEARCH_RND", ("연구", "r&d", "석사", "박사", "연구원", "애널리스트")),
    ("BUSINESS_STRATEGY", ("경영", "기획", "사무", "전략", "pm", "po", "운영", "일반직", "종합직")),
]


def normalize_org_name(name: str) -> str:
    return re.sub(r"\(주\)|주식회사|\(사\)|\(재\)|재단법인|\s+", "", name or "").lower()


def classify_job_family(role_name: str) -> str:
    lower = (role_name or "").lower()
    for code, keywords in FAMILY_KEYWORDS:
        if any(k in lower for k in keywords):
            return code
    return "OTHER"


def upsert_posting(conn: sqlite3.Connection, payload: dict[str, Any]) -> int:
    """Upsert organization, posting, roles, events, and optional attachment metadata."""
    org_name = (payload.get("organizationName") or "").strip()
    if not org_name:
        raise ValueError("organizationName is required")

    norm = normalize_org_name(org_name)
    org_type = payload.get("orgType") or "OTHER"

    row = conn.execute(
        "SELECT id FROM organization WHERE normalized_name = ? OR name = ? LIMIT 1",
        (norm, org_name),
    ).fetchone()
    if row:
        org_id = row[0]
    else:
        cur = conn.execute(
            """
            INSERT INTO organization (name, normalized_name, org_type, industry, homepage_url)
            VALUES (?, ?, ?, ?, ?)
            """,
            (org_name, norm, org_type, payload.get("industry"), payload.get("homepageUrl")),
        )
        org_id = cur.lastrowid

    source_type = payload.get("sourceType") or "MANUAL"
    external_id = payload.get("externalId")
    title = (payload.get("title") or "").strip()
    if not title:
        raise ValueError("title is required")

    existing = None
    if external_id:
        existing = conn.execute(
            "SELECT id FROM job_posting WHERE source_type = ? AND external_id = ?",
            (source_type, str(external_id)),
        ).fetchone()

    emp_json = json.dumps(payload.get("employmentTypes") or ["FULL_TIME"], ensure_ascii=False)
    career_json = json.dumps(payload.get("careerLevels") or ["ENTRY"], ensure_ascii=False)
    edu_json = json.dumps(payload.get("educationLevels") or ["ANY"], ensure_ascii=False)
    special_json = json.dumps(payload.get("specialTracks") or ["GENERAL"], ensure_ascii=False)
    regions_json = json.dumps(payload.get("workRegions") or [], ensure_ascii=False)

    if existing:
        posting_id = existing[0]
        conn.execute(
            """
            UPDATE job_posting
            SET organization_id = ?, title = ?, source_url = ?, application_url = ?,
                published_date = COALESCE(?, published_date),
                employment_types_json = ?, career_levels_json = ?,
                education_levels_json = ?, special_tracks_json = ?,
                work_regions_json = ?, summary = COALESCE(?, summary),
                parse_confidence = COALESCE(?, parse_confidence),
                needs_review = ?, updated_at = datetime('now')
            WHERE id = ?
            """,
            (
                org_id,
                title,
                payload.get("sourceUrl"),
                payload.get("applicationUrl") or payload.get("sourceUrl"),
                payload.get("publishedDate"),
                emp_json,
                career_json,
                edu_json,
                special_json,
                regions_json,
                payload.get("summary"),
                payload.get("parseConfidence"),
                1 if payload.get("needsReview") else 0,
                posting_id,
            ),
        )
        conn.execute("DELETE FROM job_posting_role WHERE job_posting_id = ?", (posting_id,))
        conn.execute("DELETE FROM job_posting_track WHERE job_posting_id = ?", (posting_id,))
        conn.execute("DELETE FROM recruitment_event WHERE job_posting_id = ?", (posting_id,))
    else:
        cur = conn.execute(
            """
            INSERT INTO job_posting (
                organization_id, title, source_type, external_id,
                source_url, application_url, published_date,
                employment_types_json, career_levels_json,
                education_levels_json, special_tracks_json, work_regions_json,
                summary, parse_confidence, needs_review, hidden
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                org_id,
                title,
                source_type,
                str(external_id) if external_id else None,
                payload.get("sourceUrl"),
                payload.get("applicationUrl") or payload.get("sourceUrl"),
                payload.get("publishedDate"),
                emp_json,
                career_json,
                edu_json,
                special_json,
                regions_json,
                payload.get("summary"),
                payload.get("parseConfidence"),
                1 if payload.get("needsReview") else 0,
                1 if payload.get("hidden") else 0,
            ),
        )
        posting_id = cur.lastrowid

    # Upsert roles
    for role in payload.get("roles") or []:
        role_name = (role.get("name") or "").strip()
        if not role_name:
            continue
        family_code = role.get("jobFamilyCode") or classify_job_family(role_name)
        r_row = conn.execute(
            "SELECT id FROM job_role WHERE name = ? AND job_family_code = ?",
            (role_name, family_code),
        ).fetchone()
        if r_row:
            role_id = r_row[0]
        else:
            r_cur = conn.execute(
                "INSERT INTO job_role (name, job_family_code) VALUES (?, ?)",
                (role_name, family_code),
            )
            role_id = r_cur.lastrowid
        conn.execute(
            """
            INSERT OR REPLACE INTO job_posting_role (job_posting_id, job_role_id, recruitment_count)
            VALUES (?, ?, ?)
            """,
            (posting_id, role_id, role.get("recruitmentCount")),
        )

    # Insert events
    for idx, ev in enumerate(payload.get("events") or [], start=1):
        conn.execute(
            """
            INSERT INTO recruitment_event (
                job_posting_id, event_type, stage_name, stage_number,
                display_order, start_date, start_time, end_date, end_time, schedule_text
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                posting_id,
                ev.get("eventType") or "OTHER",
                ev.get("stageName"),
                ev.get("stageNumber"),
                ev.get("displayOrder") or idx,
                ev.get("startDate"),
                ev.get("startTime"),
                ev.get("endDate"),
                ev.get("endTime"),
                ev.get("scheduleText"),
            ),
        )

    # Upsert normalized recruitment tracks (GENERAL, VETERAN, DISABILITY, HIGH_SCHOOL, REGIONAL, TRANSFER)
    valid_tracks = {"GENERAL", "VETERAN", "DISABILITY", "HIGH_SCHOOL", "REGIONAL", "TRANSFER"}
    track_map: dict[str, tuple[int | None, str | None]] = {}
    for code in payload.get("specialTracks") or ["GENERAL"]:
        if code in valid_tracks:
            track_map.setdefault(code, (None, None))
    if "HIGH_SCHOOL" in (payload.get("educationLevels") or []):
        track_map.setdefault("HIGH_SCHOOL", (None, None))
    for tr in payload.get("tracks") or []:
        code = (tr.get("code") or tr.get("trackCode") or "").strip().upper()
        if code in valid_tracks:
            track_map[code] = (tr.get("recruitmentCount"), tr.get("note"))
    if not track_map:
        track_map["GENERAL"] = (None, None)
    for code, (cnt, note) in track_map.items():
        conn.execute(
            """
            INSERT OR REPLACE INTO job_posting_track (job_posting_id, track_code, recruitment_count, note)
            VALUES (?, ?, ?, ?)
            """,
            (posting_id, code, cnt, note),
        )
    conn.execute(
        "UPDATE job_posting SET special_tracks_json = ? WHERE id = ?",
        (json.dumps(list(track_map.keys()), ensure_ascii=False), posting_id),
    )

    return int(posting_id)


def open_db(db_path: Path, schema_path: Path | None = None) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA foreign_keys = ON")
    if schema_path and schema_path.exists():
        conn.executescript(schema_path.read_text(encoding="utf-8"))
    return conn
