#!/usr/bin/env python3
"""
PDF / Image Poster / HTML Job Posting -> Structured Recruitment Schedule Extractor.

Supports two extraction modes:
  1) Multimodal LLM OCR (Recommended): Uses Gemini 2.5 Flash (GEMINI_API_KEY) to
     read Korean recruitment PDFs, scanned tables, and poster images directly
     into validated v2 JSON.
  2) Deterministic Offline Fallback: Extracts PDF text (pypdf/pdfplumber) or HTML
     text and applies Korean schedule regex rules without external API keys.

Usage:
  python3 pipeline/extract_schedule.py --file notice.pdf --commit
  python3 pipeline/extract_schedule.py --file poster.png --url "https://..." --commit
  python3 pipeline/extract_schedule.py --url "https://company.com/recruit/123"
"""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import os
import re
import sys
from datetime import date
from pathlib import Path
from typing import Any

from db_upsert import open_db, upsert_posting
from export_static import export_static

EXTRACTION_PROMPT = """당신은 한국 채용공고(대기업/공기업/중견/스타트업/금융/병원) 전형 일정 추출 전문가입니다.
주어진 공고 문서(PDF/이미지/텍스트)에서 모든 직군, 채용 구분, 전형 일정을 정확히 추출해 JSON만 출력하세요.

출력 스키마:
{
  "organizationName": "기업/기관 정식 명칭",
  "orgType": "PUBLIC | FINANCE | LARGE_CORP | MID_SIZED | STARTUP_IT | FOREIGN | HOSPITAL_RESEARCH | OTHER",
  "title": "공고 제목",
  "employmentTypes": ["FULL_TIME" | "INTERN_CONVERSION" | "INTERN_EXPERIENCE" | "CONTRACT" | "PUBLIC_WORKER"],
  "careerLevels": ["ENTRY" | "EXPERIENCED" | "ANY"],
  "educationLevels": ["ANY" | "HIGH_SCHOOL" | "ASSOCIATE" | "BACHELOR" | "GRADUATE"],
  "specialTracks": ["GENERAL" | "VETERAN" | "DISABILITY" | "REGIONAL" | "TRANSFER"],
  "workRegions": ["서울", "경기" 등],
  "roles": [
    {"name": "세부 직무명", "recruitmentCount": 10 또는 null}
  ],
  "events": [
    {
      "eventType": "APPLICATION | DOCUMENT_RESULT | CODING_TEST | APTITUDE_TEST | WRITTEN_EXAM | WRITTEN_RESULT | INTERVIEW | INTERVIEW_RESULT | MEDICAL_CHECK | FINAL_RESULT | ONBOARDING | OTHER",
      "stageName": "원문 전형명 (예: 지원서 접수, 필기시험, 1차 면접)",
      "startDate": "YYYY-MM-DD 또는 null",
      "startTime": "HH:MM:00 또는 null",
      "endDate": "YYYY-MM-DD 또는 null",
      "endTime": "HH:MM:00 또는 null",
      "scheduleText": "날짜가 미정일 때 원문 텍스트 (예: 11월 중 예정) 또는 null"
    }
  ],
  "parseConfidence": 0.0 ~ 1.0
}

규칙:
- 연도가 생략된 날짜(예: 10.17)는 공고의 기준 연도(기본값: 현재 연도)를 추론해 YYYY-MM-DD로 정규화하세요.
- 추정 불가능한 날짜는 억지로 만들지 말고 startDate=null, scheduleText에 원문을 넣으세요.
"""

STAGE_PATTERNS: list[tuple[str, str, str]] = [
    ("APPLICATION", "지원서 접수", r"(?:지원서|원서|서류)\s*(?:접수|모집|마감)"),
    ("DOCUMENT_RESULT", "서류 합격자 발표", r"서류\s*(?:전형)?\s*(?:합격자?)?\s*발표"),
    ("CODING_TEST", "코딩 테스트", r"코딩\s*테스트|코테"),
    ("APTITUDE_TEST", "인적성 검사", r"인적성|AI\s*역량검사"),
    ("WRITTEN_EXAM", "필기 시험", r"필기\s*(?:전형|시험)|NCS"),
    ("WRITTEN_RESULT", "필기 합격자 발표", r"필기\s*(?:전형)?\s*(?:합격자?)?\s*발표"),
    ("INTERVIEW", "면접 전형", r"(?:1차|2차|실무|임원|최종)?\s*면접\s*(?:전형|심사)?"),
    ("FINAL_RESULT", "최종 합격자 발표", r"최종\s*(?:합격자?)?\s*발표"),
]

DATE_RANGE_RE = re.compile(
    r"(?:(20\d{2})\s*[.\-/년]\s*)?(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?"
    r"(?:\s*\([월화수목금토일]\))?"
    r"(?:\s*(\d{1,2}):(\d{2}))?"
    r"(?:\s*[~～\-]\s*(?:(20\d{2})\s*[.\-/년]\s*)?(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?"
    r"(?:\s*\([월화수목금토일]\))?"
    r"(?:\s*(\d{1,2}):(\d{2}))?)?"
)


def extract_text_from_pdf(file_path: Path) -> str:
    try:
        import pdfplumber  # type: ignore

        chunks = []
        with pdfplumber.open(file_path) as pdf:
            for page in pdf.pages:
                text = page.extract_text() or ""
                chunks.append(text)
                for table in page.extract_tables() or []:
                    for row in table:
                        chunks.append(" | ".join((cell or "").strip() for cell in row))
        return "\n".join(chunks).strip()
    except ImportError:
        pass

    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(str(file_path))
        return "\n".join((p.extract_text() or "") for p in reader.pages).strip()
    except ImportError:
        return ""


def extract_with_gemini(
    raw_bytes: bytes | None,
    mime_type: str | None,
    text_content: str,
    source_url: str | None,
) -> dict[str, Any]:
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set")

    from google import genai  # type: ignore
    from google.genai import types  # type: ignore

    client = genai.Client(api_key=api_key)
    contents: list[Any] = [EXTRACTION_PROMPT]
    if source_url:
        contents.append(f"원문 URL: {source_url}")
    if raw_bytes and mime_type and (mime_type.startswith("image/") or mime_type == "application/pdf"):
        contents.append(types.Part.from_bytes(data=raw_bytes, mime_type=mime_type))
    if text_content:
        contents.append(f"추출된 텍스트:\n{text_content[:25000]}")

    response = client.models.generate_content(
        model=os.environ.get("GEMINI_MODEL", "gemini-2.5-flash"),
        contents=contents,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )
    return json.loads(response.text)


def extract_offline_regex(text: str, org_hint: str | None, title_hint: str | None) -> dict[str, Any]:
    """Deterministic Korean schedule parser when GEMINI_API_KEY is not configured."""
    default_year = date.today().year
    year_match = re.search(r"(202\d)\s*년", text)
    if year_match:
        default_year = int(year_match.group(1))

    events: list[dict[str, Any]] = []
    seen_types: set[tuple[str, str | None]] = set()

    for line in text.splitlines():
        line_clean = line.strip()
        if not line_clean:
            continue
        for ev_type, default_name, pattern in STAGE_PATTERNS:
            if not re.search(pattern, line_clean, re.I):
                continue
            m = DATE_RANGE_RE.search(line_clean)
            if not m:
                continue
            y1 = int(m.group(1) or default_year)
            m1, d1 = int(m.group(2)), int(m.group(3))
            if not (1 <= m1 <= 12 and 1 <= d1 <= 31):
                continue
            start_date = f"{y1:04d}-{m1:02d}-{d1:02d}"
            start_time = f"{int(m.group(4)):02d}:{int(m.group(5)):02d}:00" if m.group(4) else None

            end_date = None
            end_time = None
            if m.group(7) and m.group(8):
                y2 = int(m.group(6) or y1)
                m2, d2 = int(m.group(7)), int(m.group(8))
                if 1 <= m2 <= 12 and 1 <= d2 <= 31:
                    end_date = f"{y2:04d}-{m2:02d}-{d2:02d}"
                if m.group(9):
                    end_time = f"{int(m.group(9)):02d}:{int(m.group(10)):02d}:00"

            key = (ev_type, start_date)
            if key in seen_types:
                continue
            seen_types.add(key)
            events.append(
                {
                    "eventType": ev_type,
                    "stageName": default_name,
                    "startDate": start_date,
                    "startTime": start_time,
                    "endDate": end_date,
                    "endTime": end_time,
                    "scheduleText": None,
                }
            )
            break

    return {
        "organizationName": org_hint or "미확인 기업",
        "orgType": "OTHER",
        "title": title_hint or "채용 공고 (자동 추출)",
        "employmentTypes": ["FULL_TIME"],
        "careerLevels": ["ENTRY"],
        "educationLevels": ["ANY"],
        "specialTracks": ["GENERAL"],
        "workRegions": [],
        "roles": [],
        "events": events,
        "parseConfidence": 0.55 if events else 0.2,
    }


def fetch_url(url: str) -> tuple[bytes, str, str]:
    import requests
    from bs4 import BeautifulSoup

    resp = requests.get(
        url,
        timeout=20,
        headers={"User-Agent": "ApplyHelperBot/2.0 (+https://apply-helper.online)"},
    )
    resp.raise_for_status()
    ctype = (resp.headers.get("content-type") or "").split(";")[0].strip().lower()
    if ctype == "application/pdf" or ctype.startswith("image/"):
        return resp.content, ctype, ""
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()
    text = "\n".join(line.strip() for line in soup.get_text("\n").splitlines() if line.strip())
    return resp.content, "text/html", text


def run_extraction(
    file_path: Path | None,
    url: str | None,
    org_hint: str | None = None,
    title_hint: str | None = None,
) -> dict[str, Any]:
    raw_bytes: bytes | None = None
    mime_type: str | None = None
    text_content = ""

    if file_path:
        raw_bytes = file_path.read_bytes()
        mime_type = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
        if mime_type == "application/pdf" or file_path.suffix.lower() == ".pdf":
            mime_type = "application/pdf"
            text_content = extract_text_from_pdf(file_path)
        elif mime_type.startswith("text/"):
            text_content = raw_bytes.decode("utf-8", errors="replace")
    elif url:
        raw_bytes, mime_type, text_content = fetch_url(url)

    if os.environ.get("GEMINI_API_KEY", "").strip():
        result = extract_with_gemini(raw_bytes, mime_type, text_content, url)
    else:
        result = extract_offline_regex(text_content, org_hint, title_hint)

    if org_hint and (not result.get("organizationName") or result["organizationName"] == "미확인 기업"):
        result["organizationName"] = org_hint
    if title_hint and (not result.get("title") or "자동 추출" in result["title"]):
        result["title"] = title_hint

    digest = hashlib.sha256((url or str(file_path) or result["title"]).encode("utf-8")).hexdigest()[:16]
    result.setdefault("sourceType", "DIRECT_PDF" if file_path else "SHEET_REPORT")
    result.setdefault("externalId", digest)
    if url:
        result.setdefault("sourceUrl", url)
        result.setdefault("applicationUrl", url)
    result["needsReview"] = (result.get("parseConfidence") or 0) < 0.8
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract recruitment schedule from PDF, image, or URL")
    parser.add_argument("--file", type=Path, help="Local PDF, image, or text file")
    parser.add_argument("--url", type=str, help="Direct job posting URL")
    parser.add_argument("--org", type=str, help="Optional organization name hint")
    parser.add_argument("--title", type=str, help="Optional job title hint")
    parser.add_argument("--commit", action="store_true", help="Upsert into SQLite DB and re-export static JSON")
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

    if not args.file and not args.url:
        parser.error("Provide --file or --url")

    extracted = run_extraction(args.file, args.url, args.org, args.title)
    print(json.dumps(extracted, ensure_ascii=False, indent=2))

    if args.commit:
        schema_path = Path(__file__).resolve().parent / "schema_v2.sql"
        conn = open_db(args.db, schema_path)
        pid = upsert_posting(conn, extracted)
        conn.commit()
        conn.close()
        export_static(args.db, args.out)
        print(f"Committed posting #{pid} and exported static JSON to {args.out}", file=sys.stderr)


if __name__ == "__main__":
    main()
