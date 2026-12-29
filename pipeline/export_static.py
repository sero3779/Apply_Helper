#!/usr/bin/env python3
"""
Export the v2 SQLite database (data/apply_helper.db) into optimized static JSON
files for GitHub Pages (site/data/):
  - site/data/meta.json          (filter options: organizations, job families, enums)
  - site/data/catalog.json       (all visible job postings with inline timeline preview)
  - site/data/postings/{id}.json (full posting detail with events, roles, salary, statistics)
"""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

ORG_TYPE_LABELS = {
    "PUBLIC": "공기업·공공기관",
    "FINANCE": "금융·은행",
    "LARGE_CORP": "대기업",
    "MID_SIZED": "중견기업",
    "STARTUP_IT": "IT·스타트업",
    "FOREIGN": "외국계",
    "HOSPITAL_RESEARCH": "병원·연구기관",
    "OTHER": "기타",
}

EMPLOYMENT_TYPE_LABELS = {
    "FULL_TIME": "정규직",
    "INTERN_CONVERSION": "채용연계형 인턴",
    "INTERN_EXPERIENCE": "체험형 인턴",
    "CONTRACT": "계약직·별정직",
    "PUBLIC_WORKER": "공무직",
}

CAREER_LEVEL_LABELS = {
    "ENTRY": "신입",
    "EXPERIENCED": "경력",
    "ANY": "경력무관",
}

EDUCATION_LEVEL_LABELS = {
    "ANY": "학력무관",
    "HIGH_SCHOOL": "고졸",
    "ASSOCIATE": "초대졸",
    "BACHELOR": "대졸",
    "GRADUATE": "석·박사",
}

SPECIAL_TRACK_LABELS = {
    "GENERAL": "일반",
    "VETERAN": "보훈",
    "DISABILITY": "장애인",
    "HIGH_SCHOOL": "고졸",
    "REGIONAL": "지역인재",
    "TRANSFER": "이전지역",
}


def clean_role_name(name: str) -> str:
    if not name:
        return ""
    s = str(name).strip()
    s = re.sub(r"\s*\((?:일반|보훈|장애|고졸|청년|취업지원대상자|제한경쟁|지역인재|공개채용|업무전반)[^)]*\)", "", s)
    s = re.sub(r"\s*\(\d+급[^)]*\)", "", s)
    s = re.sub(r"\s*\((?:전문직|일반직|원무직)\s*\d+급\)", "", s)
    s = re.sub(r"\s*6급\(행정\)", "", s)

    deg_match = re.search(r"\((석사|박사|학사)[^)]*\)", s)
    if deg_match:
        deg = deg_match.group(1)
        base = re.sub(r"\(.*?\)", "", s).strip().rstrip("직")
        return f"{base}({deg})"

    major_match = re.search(r"신입직\((상경|법정|이공계|정보화)[^)]*\)", s)
    if major_match:
        m = major_match.group(1)
        return "IT·정보화" if m == "정보화" else m

    if "정보보안" in s and "개인정보보호" in s:
        return "정보보안"

    s = re.sub(r"고졸\s*신입사원\((.*?)\)", r"\1", s)
    s = re.sub(r"사무직\(법학·상경계열\)", "사무(법학·상경)", s)
    s = re.sub(r"FTA이행지원\s*전담연구원\(경제\s*분야\)", "연구(경제)", s)
    s = re.sub(r"부연구위원\((.*?)\s*분야\)", r"연구(\1)", s)
    s = re.sub(r"연구원\((.*?)\s*분야\)", r"연구(\1)", s)
    s = re.sub(r"전산직\(정보보안\)", "전산(보안)", s)
    s = re.sub(r"전산직\(정보운영\)", "전산(운영)", s)
    s = re.sub(r"의료기술직\(물리치료사\)", "물리치료", s)
    s = re.sub(r"연구직\(원자력통제\)", "연구(원자력통제)", s)
    s = re.sub(r"교사직\((.*?)\)", "교사직", s)
    s = re.sub(r"사무행정직", "사무행정", s)
    s = re.sub(r"행정·사무직", "행정·사무", s)
    s = re.sub(r"발전·기술·경영\s*경력직", "발전·기술(경력)", s)
    s = re.sub(r"연구직\(원자력·전기·화학·IT\)", "연구직", s)
    s = re.sub(r"행정직\(경영관리\)", "행정직", s)
    s = re.sub(r"토목일반", "토목", s)
    s = re.sub(r"토목-일반", "토목", s)
    s = re.sub(r"토목-교통", "토목(교통)", s)
    s = re.sub(r"기술\(통신전자\)-전국", "통신전자", s)
    s = re.sub(r"기술\(통신전자\)-제주", "통신전자(제주)", s)
    s = re.sub(r"기술\(전기\)", "전기", s)
    s = re.sub(r"시설\((.*?)\)", r"\1", s)
    s = re.sub(r"행정\((.*?)\)", r"행정(\1)", s)
    s = re.sub(r"IT 개발운영", "IT", s)

    return re.sub(r"\s+", " ", s).strip()


def format_role_badge(roles: list[str]) -> str | None:
    if not roles:
        return None
    cleaned = []
    seen = set()
    for r in roles:
        c = clean_role_name(r)
        if c and c not in seen:
            seen.add(c)
            cleaned.append(c)
    if not cleaned:
        return None
    if len(cleaned) == 1:
        return cleaned[0]
    elif len(cleaned) == 2:
        return f"{cleaned[0]}·{cleaned[1]}"
    else:
        first_two_len = len(cleaned[0]) + len(cleaned[1])
        if first_two_len > 12:
            return f"{cleaned[0]} 외 {len(cleaned) - 1}"
        return f"{cleaned[0]}·{cleaned[1]} 외 {len(cleaned) - 2}"


def compute_real_salary(row: sqlite3.Row) -> int | None:
    if row["base_salary"] is None and row["fixed_allowance"] is None:
        return None
    return (row["base_salary"] or 0) + (row["fixed_allowance"] or 0)


def export_static(db_path: Path, out_dir: Path) -> None:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row

    out_dir.mkdir(parents=True, exist_ok=True)
    postings_dir = out_dir / "postings"
    postings_dir.mkdir(parents=True, exist_ok=True)

    # Clear stale posting JSONs
    for old_file in postings_dir.glob("*.json"):
        old_file.unlink()

    families = [
        {"code": r["code"], "name": r["name"], "displayOrder": r["display_order"]}
        for r in conn.execute("SELECT code, name, display_order FROM job_family ORDER BY display_order")
    ]
    family_name_map = {f["code"]: f["name"] for f in families}

    orgs = {
        r["id"]: r
        for r in conn.execute("SELECT * FROM organization ORDER BY name COLLATE NOCASE")
    }

    postings_rows = conn.execute(
        """
        SELECT jp.*, o.name AS org_name, o.org_type
        FROM job_posting jp
        JOIN organization o ON o.id = jp.organization_id
        WHERE jp.hidden = 0
        ORDER BY jp.id DESC
        """
    ).fetchall()

    catalog_items = []
    active_org_ids = set()

    for p in postings_rows:
        pid = p["id"]
        org = orgs[p["organization_id"]]
        active_org_ids.add(org["id"])

        roles_rows = conn.execute(
            """
            SELECT jr.id, jr.name, jr.job_family_code, jpr.recruitment_count
            FROM job_posting_role jpr
            JOIN job_role jr ON jr.id = jpr.job_role_id
            WHERE jpr.job_posting_id = ?
            ORDER BY COALESCE(jpr.recruitment_count, -1) DESC, jr.name ASC
            """,
            (pid,),
        ).fetchall()

        roles = [
            {
                "id": r["id"],
                "name": r["name"],
                "jobFamilyCode": r["job_family_code"],
                "jobFamilyName": family_name_map.get(r["job_family_code"], "기타"),
                "recruitmentCount": r["recruitment_count"],
            }
            for r in roles_rows
        ]
        family_codes = list(dict.fromkeys(r["jobFamilyCode"] for r in roles))
        total_recruitment = sum(r["recruitmentCount"] or 0 for r in roles) or None

        events_rows = conn.execute(
            """
            SELECT * FROM recruitment_event
            WHERE job_posting_id = ?
            ORDER BY display_order ASC, id ASC
            """,
            (pid,),
        ).fetchall()

        events = [
            {
                "id": e["id"],
                "eventType": e["event_type"],
                "stageName": e["stage_name"],
                "stageNumber": e["stage_number"],
                "displayOrder": e["display_order"],
                "startDate": e["start_date"],
                "startTime": e["start_time"],
                "endDate": e["end_date"],
                "endTime": e["end_time"],
                "scheduleText": e["schedule_text"],
            }
            for e in events_rows
        ]

        app_event = next((e for e in events if e["eventType"] == "APPLICATION"), None)
        app_start = app_event["startDate"] if app_event else None
        app_end = (app_event["endDate"] or app_event["startDate"]) if app_event else None
        app_end_time = app_event["endTime"] if app_event else None

        stats_rows = conn.execute(
            """
            SELECT * FROM recruitment_stage_statistic
            WHERE job_posting_id = ?
            ORDER BY id ASC
            """,
            (pid,),
        ).fetchall()

        stats = [
            {
                "id": s["id"],
                "stageType": s["stage_type"],
                "stageNumber": s["stage_number"],
                "stageName": s["stage_name"],
                "applicantCount": s["applicant_count"],
                "participantCount": s["participant_count"],
                "passedCount": s["passed_count"],
            }
            for s in stats_rows
        ]

        real_salary = compute_real_salary(org)
        salary_obj = None
        if org["total_starting_salary"] is not None:
            salary_obj = {
                "salaryBaseYear": org["salary_base_year"],
                "baseSalary": org["base_salary"],
                "fixedAllowance": org["fixed_allowance"],
                "performanceAllowance": org["performance_allowance"],
                "welfareBenefit": org["welfare_benefit"],
                "performanceBonus": org["performance_bonus"],
                "managementEvaluationBonus": org["management_evaluation_bonus"],
                "realStartingSalary": real_salary,
                "totalStartingSalary": org["total_starting_salary"],
            }

        employment_types = json.loads(p["employment_types_json"] or "[]")
        career_levels = json.loads(p["career_levels_json"] or "[]")
        education_levels = json.loads(p["education_levels_json"] or "[]")
        special_tracks = json.loads(p["special_tracks_json"] or "[]")
        work_regions = json.loads(p["work_regions_json"] or "[]")

        try:
            track_rows = conn.execute(
                """
                SELECT track_code, recruitment_count, note
                FROM job_posting_track
                WHERE job_posting_id = ?
                """,
                (pid,),
            ).fetchall()
        except sqlite3.OperationalError:
            track_rows = []

        track_order = {
            "GENERAL": 1,
            "VETERAN": 2,
            "DISABILITY": 3,
            "HIGH_SCHOOL": 4,
            "REGIONAL": 5,
            "TRANSFER": 6,
        }
        if track_rows:
            sorted_rows = sorted(track_rows, key=lambda r: track_order.get(r["track_code"], 99))
            special_tracks = [r["track_code"] for r in sorted_rows]
            track_details = [
                {
                    "code": r["track_code"],
                    "label": SPECIAL_TRACK_LABELS.get(r["track_code"], r["track_code"]),
                    "recruitmentCount": r["recruitment_count"],
                    "note": r["note"],
                }
                for r in sorted_rows
            ]
        else:
            sorted_codes = sorted(special_tracks, key=lambda c: track_order.get(c, 99))
            special_tracks = sorted_codes
            track_details = [
                {
                    "code": code,
                    "label": SPECIAL_TRACK_LABELS.get(code, code),
                    "recruitmentCount": None,
                    "note": None,
                }
                for code in sorted_codes
            ]

        link_url = p["application_url"] or p["source_url"]

        # Compact timeline preview for cards + full events for instant client-side ICS export
        detail_payload = {
            "id": pid,
            "organizationId": org["id"],
            "organizationName": org["name"],
            "orgType": org["org_type"],
            "title": p["title"],
            "sourceType": p["source_type"],
            "sourceUrl": p["source_url"],
            "applicationUrl": p["application_url"],
            "linkUrl": link_url,
            "publishedDate": p["published_date"],
            "requiresCoverLetter": bool(p["requires_cover_letter"]),
            "employmentTypes": employment_types,
            "careerLevels": career_levels,
            "educationLevels": education_levels,
            "specialTracks": special_tracks,
            "trackDetails": track_details,
            "workRegions": work_regions,
            "summary": p["summary"],
            "totalRecruitmentCount": total_recruitment,
            "jobFamilyCodes": family_codes,
            "jobRoles": roles,
            "recruitmentEvents": events,
            "salary": salary_obj,
            "stageStatistics": stats,
            "viewCount": p["view_count"],
        }

        (postings_dir / f"{pid}.json").write_text(
            json.dumps(detail_payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        catalog_items.append(
            {
                "id": pid,
                "organizationId": org["id"],
                "organizationName": org["name"],
                "orgType": org["org_type"],
                "title": p["title"],
                "sourceType": p["source_type"],
                "linkUrl": link_url,
                "publishedDate": p["published_date"],
                "applicationStartDate": app_start,
                "applicationEndDate": app_end,
                "applicationEndTime": app_end_time,
                "employmentTypes": employment_types,
                "careerLevels": career_levels,
                "educationLevels": education_levels,
                "specialTracks": special_tracks,
                "workRegions": work_regions,
                "jobFamilyCodes": family_codes,
                "roleNames": [r["name"] for r in roles],
                "roleBadge": format_role_badge([r["name"] for r in roles]),
                "topRoles": [
                    {"name": r["name"], "count": r["recruitmentCount"]}
                    for r in roles[:4]
                ],
                "totalRoleCount": len(roles),
                "totalRecruitmentCount": total_recruitment,
                "realStartingSalary": real_salary,
                "totalStartingSalary": org["total_starting_salary"],
                "eventCount": len(events),
                "events": [
                    {
                        "id": e["id"],
                        "eventType": e["eventType"],
                        "stageName": e["stageName"],
                        "startDate": e["startDate"],
                        "startTime": e["startTime"],
                        "endDate": e["endDate"],
                        "endTime": e["endTime"],
                        "scheduleText": e["scheduleText"],
                    }
                    for e in events
                ],
                "hasStatistics": len(stats) > 0,
                "viewCount": p["view_count"],
            }
        )

    # Sort catalog default: latest application start date / published date / id desc
    catalog_items.sort(
        key=lambda item: (
            item["applicationStartDate"] or item["publishedDate"] or "0000-00-00",
            item["id"],
        ),
        reverse=True,
    )

    generated_at = datetime.now(timezone.utc).isoformat()

    organizations_meta = [
        {
            "id": r["id"],
            "name": r["name"],
            "orgType": r["org_type"],
            "hasPostings": r["id"] in active_org_ids,
        }
        for r in orgs.values()
    ]

    meta_payload = {
        "generatedAt": generated_at,
        "postingCount": len(catalog_items),
        "organizationCount": len(organizations_meta),
        "jobFamilies": families,
        "organizations": organizations_meta,
        "labels": {
            "orgTypes": ORG_TYPE_LABELS,
            "employmentTypes": EMPLOYMENT_TYPE_LABELS,
            "careerLevels": CAREER_LEVEL_LABELS,
            "educationLevels": EDUCATION_LEVEL_LABELS,
            "specialTracks": SPECIAL_TRACK_LABELS,
        },
    }

    (out_dir / "meta.json").write_text(
        json.dumps(meta_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    (out_dir / "catalog.json").write_text(
        json.dumps(
            {"generatedAt": generated_at, "items": catalog_items},
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    conn.close()
    print(f"Exported {len(catalog_items)} postings and {len(organizations_meta)} organizations to {out_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Export v2 SQLite DB to static JSON for GitHub Pages")
    parser.add_argument(
        "--db",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "apply_helper.db",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "site" / "data",
    )
    args = parser.parse_args()
    export_static(args.db, args.out)
