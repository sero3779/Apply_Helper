# Apply Helper

서류 마감일부터 필기·면접·발표까지 복잡한 채용 전형 일정을 클릭 한 번으로 Google 캘린더 또는 `.ics` 파일로 등록할 수 있는 정적 웹 서비스입니다.

- **라이브 주소**: `https://sero3779.github.io/Apply_Helper/` (커스텀 도메인 전환 후 `https://apply-helper.online`)
- **운영 방식**: 서버·DB 비용 0원 (GitHub Pages + SQLite/정적 JSON + GitHub Actions + Google Apps Script)

## 주요 기능

- **3열 컬렉션 뷰 & 실시간 필터**: 기업명·공고명·직무 검색, 16개 표준 직군, 8개 기업 유형(공기업·금융·대기업·중견·IT/스타트업·병원/연구기관 등), 채용 구분(신입·경력·인턴·대졸·고졸·보훈/장애) 필터링
- **원클릭 캘린더 등록**:
  - 로그인 없이 즉시 사용 가능한 **`.ics` 캘린더 파일 다운로드** (Apple · 삼성 · Outlook · Google 캘린더 호환, 하루 전 D-1 알림 포함)
  - 전형별 개별 **Google 캘린더 바로 추가** 링크
  - **Google Identity Services(GIS)** 기반 브라우저 직접 연동 일괄 등록·중복 방지·일괄 삭제 (`기간 전체` / `시작·마감만` 선택)
- **내 일정함**: 여러 공고를 북마크해 두고 한 번에 `.ics` 1개 파일로 합쳐 다운로드하거나 Google 캘린더에 일괄 등록
- **채용공고 제보 → Google Sheets 자동 저장**: [apps-script/Code.gs](apps-script/Code.gs) 웹훅 연동
- **자동 수집 & PDF/이미지 OCR 일정 추출**: [pipeline/](pipeline/) + `.github/workflows/sync-postings.yml`

## 디렉토리 구조

```text
├── site/                    # GitHub Pages 배포용 정적 웹앱 (HTML/CSS/JS/JSON)
├── data/apply_helper.db     # v2 통합 SQLite 데이터베이스
├── pipeline/                # 스키마, EC2 마이그레이션, 정적 JSON 익스포터, OCR 추출기, 수집기
├── apps-script/Code.gs      # 채용공고 제보 Google Sheets 자동 저장 웹훅
├── .github/workflows/       # GitHub Pages 자동 배포 & 정기 공고 동기화 워크플로우
└── MIGRATION_GUIDE.md       # 도메인 전환, Google OAuth, Sheets 웹훅, Secrets 설정 가이드
```

## 설정 및 운영 가이드

도메인(Cloudflare) 전환, Google OAuth Client ID 등록, Google Sheets 제보 웹훅 배포, 자동 수집 Secrets 설정은 [MIGRATION_GUIDE.md](MIGRATION_GUIDE.md)를 참고하세요.
