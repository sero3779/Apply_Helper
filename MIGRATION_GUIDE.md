# Apply Helper · GitHub Pages 이관 및 자동화 운영 가이드

기존 **AWS EC2 (Spring Boot) + PostgreSQL** 구조를 서버 비용 0원의 **GitHub Pages + SQLite/JSON + GitHub Actions + Google Apps Script** 구조로 완전히 이관했습니다.

---

## 1. GitHub Pages 배포 상태 & 커스텀 도메인 연결

- GitHub Pages(**GitHub Actions** 방식)가 이미 활성화되어 있어 `main` 브랜치에 push 되면 `site/` 폴더가 자동으로 배포됩니다.
- 기본 배포 주소: `https://sero3779.github.io/Apply_Helper/`
- 아래 **2번(Cloudflare DNS 전환)**을 마친 뒤, GitHub 저장소 **Settings → Pages → Custom domain**에 `apply-helper.online`을 입력하고 **Save** → **Enforce HTTPS**를 체크하면 전환이 완료됩니다.

---

## 2. Cloudflare DNS를 EC2 → GitHub Pages로 전환 (2분)

현재 `apply-helper.online`은 Cloudflare를 거치고 있습니다. Cloudflare 대시보드 → **DNS → 레코드**에서 기존 EC2 IP(`43.203.191.4`) A 레코드를 삭제하고 아래 **GitHub Pages A 레코드 4개**로 교체합니다.

| 유형 | 이름 | 대상 | 프록시 상태 |
|---|---|---|---|
| A | `@` | `185.199.108.153` | DNS 전용(회색) 권장* |
| A | `@` | `185.199.109.153` | DNS 전용(회색) 권장* |
| A | `@` | `185.199.110.153` | DNS 전용(회색) 권장* |
| A | `@` | `185.199.111.153` | DNS 전용(회색) 권장* |
| CNAME | `www` | `sero3779.github.io` | DNS 전용(회색) 권장* |

> *GitHub Pages SSL 인증서(Enforce HTTPS) 발급이 완료된 뒤 필요하면 Cloudflare 프록시(주황색)로 다시 켜셔도 됩니다 (SSL/TLS 모드는 **Full** 이상).
> 전환 후 사이트가 정상 작동하는 것을 확인하시면 **EC2 인스턴스(`apply-helper-prod`)를 중지/종료**해 AWS 과금을 0원으로 만들 수 있습니다.

---

## 3. Google Calendar 원클릭 등록 연결 (2분)

이제 백엔드 서버와 `GOOGLE_CLIENT_SECRET`이 필요 없습니다!

1. [Google Cloud Console](https://console.cloud.google.com/) → 기존에 만들었던 프로젝트 → **API 및 서비스 → 사용자 인증 정보** → 기존 OAuth 2.0 클라이언트 ID 클릭
2. **승인된 자바스크립트 원본(Authorized JavaScript origins)**에 아래 주소 추가 후 저장:
   - `https://apply-helper.online`
   - `https://sero3779.github.io` (선택)
   - `http://localhost:8000` (로컬 테스트용, 선택)
3. 복사한 **클라이언트 ID**(`...apps.googleusercontent.com`)를 `site/js/config.js`의 `googleClientId`에 입력 후 push 하면 완료!
   - *(참고: 로그인 없이 쓰는 `.ics` 파일 다운로드와 개별 `+ 구글` 버튼은 설정 전에도 즉시 동작합니다.)*

---

## 4. 채용공고 제보 → Google Sheets 자동 저장 설정 (2분)

1. Google Sheets에서 새 스프레드시트를 생성합니다.
2. 상단 메뉴 **확장 프로그램 → Apps Script** 클릭 → `apps-script/Code.gs` 전체 내용을 복사해 붙여넣고 저장합니다.
3. 우측 상단 **배포 → 새 배포 → 유형: 웹 앱**:
   - 실행 주체: **나(본인 계정)**
   - 액세스 권한: **모든 사용자**
4. 발급된 웹 앱 URL(`https://script.google.com/macros/s/.../exec`)을 `site/js/config.js`의 `reportWebhookUrl`에 입력 후 push 합니다.

---

## 5. 공고 자동 수집 & PDF/이미지 OCR 추출 자동화

### GitHub Secrets 등록 (`Settings → Secrets and variables → Actions`)
| Secret 이름 | 용도 | 발급처 |
|---|---|---|
| `DATA_GO_KR_API_KEY` | 공공기관 전 직군·학력 채용공고 자동 수집 | 공공데이터포털 (`기획재정부_공공기관 채용정보 조회서비스`) |
| `REPORT_SHEET_CSV_URL` | 제보 시트(`PENDING`) 자동 읽어오기 | Google Sheets → 파일 → 공유 → 웹에 게시(CSV) |
| `GEMINI_API_KEY` | 공고 PDF·이미지·웹페이지에서 전형 일정 자동 추출 | Google AI Studio (무료 티어 지원) |

### 로컬에서 PDF/이미지 공고 바로 등록하기
```bash
pip install -r pipeline/requirements.txt
export GEMINI_API_KEY="발급받은_키"

# PDF 공고문이나 포스터 이미지에서 일정 추출 후 DB + 정적 JSON 즉시 반영
python3 pipeline/extract_schedule.py --file 채용공고문.pdf --commit
python3 pipeline/extract_schedule.py --file 포스터.png --url "https://..." --commit
```

### 자소설닷컴 크롤링에 대한 참고사항
- `jasoseol.com`은 Cloudflare 봇 차단이 적용되어 있어 GitHub Actions(해외 데이터센터 IP)에서 직접 크롤링하면 차단됩니다.
- 대신 **① 공공데이터포털 공식 API(`public_data_alio.py`)**, **② 제보 시트 + PDF/이미지 OCR(`sheet_intake.py` + `extract_schedule.py`)**, **③ 대기업/민간 공고 JSON 피드(`jasoseol_importer.py`)**를 조합하면 차단 위험 없이 모든 기업 유형(공기업·대기업·중견·스타트업·금융·병원)과 16개 직군을 안정적으로 자동 운영할 수 있습니다.
