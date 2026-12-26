#!/usr/bin/env python3
"""
Migrate legacy EC2 PostgreSQL dump (apply_helper_db.sql) into the v2 universal
SQLite database (data/apply_helper.db), preserving all 355 organizations,
job postings, events, job roles, and stage statistics while upgrading them to
the all-industry/all-career-level v2 data model.
"""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
from pathlib import Path

LEGACY_GROUP_MAP = {
    "BUSINESS_OFFICE": "BUSINESS_STRATEGY",
    "FINANCE_INSURANCE": "FINANCE_ACCOUNTING",
    "LAW_ADMINISTRATION": "LAW_ADMIN",
    "IT_COMMUNICATION": "IT_DEVELOPMENT",
    "ELECTRICAL_ELECTRONICS": "ELECTRICAL_ELECTRONICS",
    "MECHANICAL_EQUIPMENT": "MECHANICAL_MANUFACTURING",
    "CONSTRUCTION": "CONSTRUCTION_CIVIL",
    "CHEMICAL_BIO": "CHEMICAL_BIO",
    "ENVIRONMENT_ENERGY_SAFETY": "ENV_ENERGY_SAFETY",
    "RESEARCH_SPECIALIST": "RESEARCH_RND",
    "OTHER": "OTHER",
}


def normalize_name(name: str) -> str:
    cleaned = re.sub(r"\(주\)|주식회사|\(사\)|\(재\)|재단법인|\s+", "", name or "")
    return cleaned.lower()


def infer_org_type(name: str, alio_code: str | None) -> str:
    if any(k in name for k in ("병원", "의료원", "암센터", "의학원")):
        return "HOSPITAL_RESEARCH"
    if any(k in name for k in ("은행", "보증기금", "예금보험", "예탁결제원", "금융", "코스콤")):
        return "FINANCE"
    if alio_code:
        return "PUBLIC"
    return "PUBLIC"


def infer_tracks(title: str, legacy_targets: list[str]) -> tuple[list[str], list[str], list[str], list[str]]:
    t = title or ""
    employment: list[str] = []
    if "채용형 인턴" in t or "채용연계형" in t or "신입(인턴)" in t:
        employment.append("INTERN_CONVERSION")
    elif "체험형" in t:
        employment.append("INTERN_EXPERIENCE")
    if "별정직" in t or "계약직" in t:
        employment.append("CONTRACT")
    if "공무직" in t or "무기계약" in t:
        employment.append("PUBLIC_WORKER")
    if "정규직" in t or "일반직" in t or "종합직" in t or "신입" in t or not employment:
        if "FULL_TIME" not in employment:
            employment.insert(0, "FULL_TIME")

    career: list[str] = []
    if "경력" in t:
        career.append("EXPERIENCED")
    if "신입" in t or "행원" in t or "신규" in t or "공채" in t or not career:
        if "ENTRY" not in career:
            career.insert(0, "ENTRY")

    education: list[str] = []
    if "UNIVERSITY_GRADUATE" in legacy_targets or "대졸" in t:
        education.append("BACHELOR")
    if "HIGH_SCHOOL_GRADUATE" in legacy_targets or "고졸" in t:
        education.append("HIGH_SCHOOL")
    if "초대졸" in t or "전문대" in t:
        education.append("ASSOCIATE")
    if not education:
        education.append("ANY")

    special: list[str] = []
    if "GENERAL" in legacy_targets or not legacy_targets:
        special.append("GENERAL")
    if "VETERAN" in legacy_targets:
        special.append("VETERAN")
    if "DISABILITY" in legacy_targets:
        special.append("DISABILITY")
    if "지역인재" in t:
        special.append("REGIONAL")

    return employment, career, education, special


def unescape_pg_copy(value: str) -> str | None:
    if value == r"\N":
        return None
    return (
        value.replace(r"\t", "\t")
        .replace(r"\n", "\n")
        .replace(r"\r", "\r")
        .replace(r"\\", "\\")
    )


def parse_pg_dump(sql_path: Path) -> dict[str, list[dict[str, str | None]]]:
    text = sql_path.read_text(encoding="utf-8")
    tables: dict[str, list[dict[str, str | None]]] = {}
    pattern = re.compile(r"COPY public\.(\w+) \(([^)]+)\) FROM stdin;\n(.*?)\n\\\.", re.S)
    for match in pattern.finditer(text):
        table_name = match.group(1)
        columns = [c.strip() for c in match.group(2).split(",")]
        rows: list[dict[str, str | None]] = []
        for line in match.group(3).split("\n"):
            if not line:
                continue
            vals = [unescape_pg_copy(v) for v in line.split("\t")]
            rows.append(dict(zip(columns, vals)))
        tables[table_name] = rows
    return tables


def to_int(val: str | None) -> int | None:
    if val is None or val == "":
        return None
    return int(val)


def migrate(dump_path: Path, schema_path: Path, db_path: Path) -> None:
    tables = parse_pg_dump(dump_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()

    conn = sqlite3.connect(db_path)
    conn.executescript(schema_path.read_text(encoding="utf-8"))

    # 1. Organizations (preserving legacy IDs so URLs like detail.html?id=1 stay 100% compatible)
    for row in tables.get("institution", []):
        name = row["name"] or f"기관-{row['id']}"
        org_type = infer_org_type(name, row.get("alio_institution_code"))
        conn.execute(
            """
            INSERT INTO organization (
                id, name, normalized_name, org_type, alio_institution_code,
                salary_base_year, base_salary, fixed_allowance, performance_allowance,
                welfare_benefit, performance_bonus, management_evaluation_bonus,
                total_starting_salary
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                to_int(row["id"]),
                name,
                normalize_name(name),
                org_type,
                row.get("alio_institution_code"),
                to_int(row.get("salary_base_year")),
                to_int(row.get("base_salary")),
                to_int(row.get("fixed_allowance")),
                to_int(row.get("performance_allowance")),
                to_int(row.get("welfare_benefit")),
                to_int(row.get("performance_bonus")),
                to_int(row.get("management_evaluation_bonus")),
                to_int(row.get("total_starting_salary")),
            ),
        )

    # 2. Job roles
    for row in tables.get("job_category", []):
        family = LEGACY_GROUP_MAP.get(row.get("standard_group_code") or "OTHER", "OTHER")
        name = row["name"] or "기타"
        if any(k in name for k in ("간호", "보건", "의료", "약무", "방사선", "임상")):
            family = "MEDICAL_HEALTH"
        elif any(k in name for k in ("홍보", "마케팅", "광고")):
            family = "MARKETING_PR"
        elif any(k in name for k in ("물류", "유통", "무역")):
            family = "LOGISTICS_TRADE"
        elif any(k in name for k in ("디자인", "영상", "미디어", "방송")):
            family = "DESIGN_MEDIA"
        conn.execute(
            "INSERT OR IGNORE INTO job_role (id, name, job_family_code) VALUES (?, ?, ?)",
            (to_int(row["id"]), name, family),
        )

    # Map legacy targets per posting
    targets_by_posting: dict[str, list[str]] = {}
    for row in tables.get("job_posting_target", []):
        targets_by_posting.setdefault(row["job_posting_id"] or "", []).append(row["target_type"] or "")

    # 3. Job postings
    for row in tables.get("job_posting", []):
        pid = row["id"] or ""
        emp, career, edu, special = infer_tracks(row.get("title") or "", targets_by_posting.get(pid, []))
        conn.execute(
            """
            INSERT INTO job_posting (
                id, organization_id, title, source_type, external_id,
                source_url, application_url, thumbnail_url, published_date,
                requires_cover_letter, employment_types_json, career_levels_json,
                education_levels_json, special_tracks_json, view_count, hidden
            ) VALUES (?, ?, ?, 'ALIO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                to_int(pid),
                to_int(row["institution_id"]),
                row["title"] or "",
                f"legacy-{pid}",
                row.get("source_url"),
                row.get("application_url"),
                row.get("thumbnail_url"),
                row.get("published_date"),
                1 if row.get("requires_cover_letter") == "t" else 0,
                json.dumps(emp, ensure_ascii=False),
                json.dumps(career, ensure_ascii=False),
                json.dumps(edu, ensure_ascii=False),
                json.dumps(special, ensure_ascii=False),
                to_int(row.get("view_count")) or 0,
                1 if row.get("hidden") == "t" else 0,
            ),
        )

    # 4. Posting roles
    for row in tables.get("job_posting_job_category", []):
        conn.execute(
            """
            INSERT OR IGNORE INTO job_posting_role (job_posting_id, job_role_id, recruitment_count)
            VALUES (?, ?, ?)
            """,
            (
                to_int(row["job_posting_id"]),
                to_int(row["job_category_id"]),
                to_int(row.get("recruitment_count")),
            ),
        )

    # 5. Recruitment events
    for row in tables.get("recruitment_event", []):
        conn.execute(
            """
            INSERT INTO recruitment_event (
                id, job_posting_id, event_type, stage_name, stage_number,
                display_order, start_date, start_time, end_date, end_time, schedule_text
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                to_int(row["id"]),
                to_int(row["job_posting_id"]),
                row.get("event_type") or "OTHER",
                row.get("stage_name"),
                to_int(row.get("stage_number")),
                to_int(row.get("display_order")) or 1,
                row.get("start_date"),
                row.get("start_time"),
                row.get("end_date"),
                row.get("end_time"),
                row.get("schedule_text"),
            ),
        )

    # 6. Stage statistics
    for row in tables.get("recruitment_stage_statistic", []):
        conn.execute(
            """
            INSERT INTO recruitment_stage_statistic (
                id, job_posting_id, stage_type, stage_number, stage_name,
                applicant_count, participant_count, passed_count
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                to_int(row["id"]),
                to_int(row["job_posting_id"]),
                row.get("stage_type") or "기타",
                to_int(row.get("stage_number")) or 1,
                row.get("stage_name"),
                to_int(row.get("applicant_count")),
                to_int(row.get("participant_count")),
                to_int(row.get("passed_count")),
            ),
        )

    conn.commit()
    counts = {
        tbl: conn.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
        for tbl in (
            "organization",
            "job_family",
            "job_role",
            "job_posting",
            "job_posting_role",
            "recruitment_event",
            "recruitment_stage_statistic",
        )
    }
    conn.close()
    print(f"Migrated successfully to {db_path}:")
    for k, v in counts.items():
        print(f"  - {k}: {v}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Migrate EC2 PostgreSQL dump to v2 SQLite DB")
    parser.add_argument("--dump", type=Path, required=True, help="Path to apply_helper_db.sql")
    parser.add_argument(
        "--schema",
        type=Path,
        default=Path(__file__).resolve().parent / "schema_v2.sql",
        help="Path to schema_v2.sql",
    )
    parser.add_argument(
        "--db",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "apply_helper.db",
        help="Output SQLite DB path",
    )
    args = parser.parse_args()
    migrate(args.dump, args.schema, args.db)
