#!/usr/bin/env python3
"""
End-to-end verification tests for Apply Helper v2 pipeline and exported static JSON.
Run: python3 pipeline/test_pipeline.py
"""

from __future__ import annotations

import json
import re
import sqlite3
import tempfile
from pathlib import Path

from db_upsert import classify_job_family, open_db, upsert_posting
from export_static import export_static
from extract_schedule import extract_offline_regex

ROOT = Path(__file__).resolve().parent.parent
SITE_DATA = ROOT / "site" / "data"
SCHEMA = ROOT / "pipeline" / "schema_v2.sql"
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def test_exported_static_data() -> None:
    meta = json.loads((SITE_DATA / "meta.json").read_text(encoding="utf-8"))
    catalog = json.loads((SITE_DATA / "catalog.json").read_text(encoding="utf-8"))

    assert meta["postingCount"] == len(catalog["items"]) >= 25, "Expected at least 25 visible postings"
    assert len(meta["organizations"]) >= 355, "Expected at least 355 organizations"
    assert len(meta["jobFamilies"]) == 16, "Expected 16 universal job families"

    family_codes = {f["code"] for f in meta["jobFamilies"]}
    for item in catalog["items"]:
        pid = item["id"]
        detail_file = SITE_DATA / "postings" / f"{pid}.json"
        assert detail_file.exists(), f"Missing detail JSON for posting {pid}"
        detail = json.loads(detail_file.read_text(encoding="utf-8"))

        assert detail["id"] == pid
        assert detail["organizationName"] == item["organizationName"]
        for fc in item["jobFamilyCodes"]:
            assert fc in family_codes, f"Unknown job family code: {fc}"
        for ev in detail["recruitmentEvents"]:
            if ev["startDate"]:
                assert ISO_DATE_RE.match(ev["startDate"]), f"Invalid startDate: {ev['startDate']}"
            if ev["endDate"]:
                assert ISO_DATE_RE.match(ev["endDate"]), f"Invalid endDate: {ev['endDate']}"

    print(
        f"PASS: exported static data integrity "
        f"({meta['postingCount']} postings, {len(meta['organizations'])} orgs, 16 job families)"
    )


def test_universal_upsert_and_export() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        db_path = tmp_path / "test.db"
        out_dir = tmp_path / "out"

        conn = open_db(db_path, SCHEMA)
        pid = upsert_posting(
            conn,
            {
                "organizationName": "테스트테크(주)",
                "orgType": "STARTUP_IT",
                "title": "2026 하반기 백엔드·마케팅 신입/경력 채용",
                "sourceType": "JASOSEOL",
                "externalId": "jss-99999",
                "sourceUrl": "https://example.com/recruit/99999",
                "employmentTypes": ["FULL_TIME", "INTERN_CONVERSION"],
                "careerLevels": ["ENTRY", "EXPERIENCED"],
                "educationLevels": ["ANY"],
                "specialTracks": ["GENERAL"],
                "workRegions": ["서울", "판교"],
                "roles": [
                    {"name": "백엔드 개발자", "recruitmentCount": 5},
                    {"name": "퍼포먼스 마케터", "recruitmentCount": 2},
                ],
                "events": [
                    {
                        "eventType": "APPLICATION",
                        "stageName": "서류 접수",
                        "startDate": "2026-10-01",
                        "endDate": "2026-10-15",
                        "endTime": "18:00:00",
                    },
                    {
                        "eventType": "CODING_TEST",
                        "stageName": "온라인 코딩 테스트",
                        "startDate": "2026-10-18",
                    },
                ],
            },
        )
        conn.commit()
        # Test idempotent update (same sourceType + externalId)
        pid2 = upsert_posting(
            conn,
            {
                "organizationName": "테스트테크(주)",
                "orgType": "STARTUP_IT",
                "title": "2026 하반기 백엔드·마케팅 신입/경력 채용 (수정)",
                "sourceType": "JASOSEOL",
                "externalId": "jss-99999",
                "roles": [
                    {"name": "백엔드 개발자", "recruitmentCount": 8},
                ],
                "events": [
                    {
                        "eventType": "APPLICATION",
                        "stageName": "서류 접수",
                        "startDate": "2026-10-01",
                        "endDate": "2026-10-20",
                    }
                ],
            },
        )
        conn.commit()
        conn.close()

        assert pid == pid2, "Expected idempotent upsert to reuse posting ID"
        export_static(db_path, out_dir)
        exported_detail = json.loads((out_dir / "postings" / f"{pid}.json").read_text(encoding="utf-8"))
        assert exported_detail["orgType"] == "STARTUP_IT"
        assert exported_detail["totalRecruitmentCount"] == 8
        assert exported_detail["jobRoles"][0]["jobFamilyCode"] == "IT_DEVELOPMENT"

    assert classify_job_family("임상간호사") == "MEDICAL_HEALTH"
    assert classify_job_family("퍼포먼스 마케터") == "MARKETING_PR"
    assert classify_job_family("배전 전기직") == "ELECTRICAL_ELECTRONICS"
    print("PASS: universal v2 upsert, idempotency, classification, and static export")


def test_offline_schedule_extractor() -> None:
    sample = """
    2026년 하반기 신입사원 공개채용
    - 지원서 접수: 2026.10.01(목) 09:00 ~ 2026.10.14(수) 18:00
    - 서류 합격자 발표: 10.23(금)
    - 코딩 테스트: 10.31(토)
    - 1차 면접 전형: 11.10 ~ 11.13
    - 최종 합격자 발표: 11.27(금)
    """
    res = extract_offline_regex(sample, "샘플기업", "신입 공채")
    types = [e["eventType"] for e in res["events"]]
    assert types == ["APPLICATION", "DOCUMENT_RESULT", "CODING_TEST", "INTERVIEW", "FINAL_RESULT"], types
    assert res["events"][0]["startDate"] == "2026-10-01"
    assert res["events"][0]["endTime"] == "18:00:00"
    print("PASS: offline Korean schedule extractor (5/5 stages)")


def test_github_workflows_valid() -> None:
    for wf in (ROOT / ".github" / "workflows").glob("*.yml"):
        text = wf.read_text(encoding="utf-8")
        assert "name:" in text and "jobs:" in text, f"Invalid workflow: {wf.name}"
    print("PASS: GitHub Actions workflows syntax check")


if __name__ == "__main__":
    test_exported_static_data()
    test_universal_upsert_and_export()
    test_offline_schedule_extractor()
    test_github_workflows_valid()
    print("ALL TESTS PASSED!")
