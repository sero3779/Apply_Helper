#!/usr/bin/env python3
"""
Collector 1: Official Public Data Portal (data.go.kr) Public Institution
Recruitment API -> Apply Helper v2 SQLite DB.

Why this is ideal for GitHub Actions:
  - Official open government API (no Cloudflare/bot blocking, no ToS risk)
  - Covers all public institutions, all education levels (고졸/대졸/무관),
    career levels (신입/경력/인턴), and job categories.

Required GitHub Secret:
  DATA_GO_KR_API_KEY (공공데이터포털 '기획재정부_공공기관 채용정보 조회서비스' 인증키)
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from db_upsert import classify_job_family, open_db, upsert_posting  # noqa: E402
from export_static import export_static  # noqa: E402

API_URL = "https://apis.data.go.kr/1051000/recruitment/list"


def format_ymd(raw: str | None) -> str | None:
    digits = "".join(ch for ch in (raw or "") if ch.isdigit())
    if len(digits) >= 8:
        return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"
    return None


def map_career(raw: str | None) -> list[str]:
    text = raw or ""
    levels = []
    if "신입" in text:
        levels.append("ENTRY")
    if "경력" in text:
        levels.append("EXPERIENCED")
    return levels or ["ANY"]


def map_employment(raw: str | None) -> list[str]:
    text = raw or ""
    out = []
    if "정규" in text:
        out.append("FULL_TIME")
    if "채용형" in text or "연계형" in text:
        out.append("INTERN_CONVERSION")
    elif "인턴" in text:
        out.append("INTERN_EXPERIENCE")
    if "계약" in text or "비정규" in text:
        out.append("CONTRACT")
    if "공무직" in text or "무기" in text:
        out.append("PUBLIC_WORKER")
    return out or ["FULL_TIME"]


def map_education(raw: str | None) -> list[str]:
    text = raw or ""
    out = []
    if "고졸" in text:
        out.append("HIGH_SCHOOL")
    if "초대졸" in text or "전문대" in text:
        out.append("ASSOCIATE")
    if "대졸" in text or "학사" in text:
        out.append("BACHELOR")
    if "석사" in text or "박사" in text:
        out.append("GRADUATE")
    return out or ["ANY"]


def sync_public_data(db_path: Path, out_dir: Path, max_pages: int = 3) -> int:
    api_key = os.environ.get("DATA_GO_KR_API_KEY", "").strip()
    if not api_key:
        print("DATA_GO_KR_API_KEY not set; skipping data.go.kr collector.")
        return 0

    schema_path = Path(__file__).resolve().parent.parent / "schema_v2.sql"
    conn = open_db(db_path, schema_path)
    upserted = 0

    for page in range(1, max_pages + 1):
        resp = requests.get(
            API_URL,
            params={
                "serviceKey": api_key,
                "pageNo": page,
                "numOfRows": 50,
                "ongoingYn": "Y",
                "resultType": "json",
            },
            timeout=20,
        )
        resp.raise_for_status()
        data = resp.json()
        items = data.get("result") or []
        if not items:
            break

        for item in items:
            org_name = (item.get("instNm") or "").strip()
            title = (item.get("recrutPbancTtl") or "").strip()
            ext_id = item.get("recrutPblntSn")
            if not org_name or not title or not ext_id:
                continue

            # 공기업 공채만 허용 (수시채용·무기계약직·공무직·계약직·체험형 인턴 제외)
            emp_types = map_employment(item.get("hireTypeNmLst"))
            combined_meta = f"{title} {item.get('hireTypeNmLst') or ''}"
            if any(
                kw in combined_meta
                for kw in ("수시", "상시", "무기계약", "공무직", "기간제", "계약직", "체험형", "촉탁", "위촉", "임시", "휴직대체")
            ):
                continue
            if not any(et in ("FULL_TIME", "INTERN_CONVERSION") for et in emp_types):
                continue

            start_date = format_ymd(item.get("pbancBgngYmd"))
            end_date = format_ymd(item.get("pbancEndYmd"))
            ncs_names = [
                n.strip()
                for n in (item.get("ncsCdNmLst") or "").split(",")
                if n.strip()
            ]
            roles = [
                {
                    "name": name,
                    "jobFamilyCode": classify_job_family(name),
                    "recruitmentCount": None,
                }
                for name in ncs_names
            ]
            events = []
            if start_date or end_date:
                events.append(
                    {
                        "eventType": "APPLICATION",
                        "stageName": "지원서 접수",
                        "startDate": start_date or end_date,
                        "endDate": end_date or start_date,
                    }
                )

            payload = {
                "organizationName": org_name,
                "orgType": "PUBLIC",
                "title": title,
                "sourceType": "DATA_GO_KR",
                "externalId": str(ext_id),
                "sourceUrl": item.get("srcUrl"),
                "applicationUrl": item.get("srcUrl"),
                "publishedDate": start_date,
                "employmentTypes": map_employment(item.get("hireTypeNmLst")),
                "careerLevels": map_career(item.get("recrutSeNm")),
                "educationLevels": map_education(item.get("acbgCondNmLst")),
                "specialTracks": ["GENERAL"],
                "workRegions": [
                    r.strip()
                    for r in (item.get("workRgnNmLst") or "").split(",")
                    if r.strip()
                ],
                "roles": roles,
                "events": events,
                "parseConfidence": 0.95,
                "needsReview": False,
            }
            upsert_posting(conn, payload)
            upserted += 1

    conn.commit()
    conn.close()
    if upserted > 0:
        export_static(db_path, out_dir)
    print(f"data.go.kr collector finished: upserted {upserted} postings.")
    return upserted


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent.parent
    sync_public_data(root / "data" / "apply_helper.db", root / "site" / "data")
