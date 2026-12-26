/**
 * Apply Helper · 채용공고 제보 Google Sheets 자동 저장 웹훅
 *
 * [설치 방법 - 2분 완료]
 * 1. Google Sheets에서 새 스프레드시트를 만듭니다 (예: "Apply Helper 공고 제보함").
 * 2. 상단 메뉴 [확장 프로그램] -> [Apps Script] 를 클릭합니다.
 * 3. 기본 코드를 지우고 이 파일 전체를 붙여넣고 저장(Cmd+S)합니다.
 * 4. 우측 상단 [배포] -> [새 배포] -> 유형: [웹 앱]
 *    - 다음 사용자 권한으로 실행: 나(본인 계정)
 *    - 액세스 권한이 있는 사용자: 모든 사용자
 *    - [배포] 클릭 후 발급된 웹 앱 URL(https://script.google.com/macros/s/.../exec)을 복사합니다.
 * 5. site/js/config.js 의 reportWebhookUrl 에 붙여넣고 GitHub에 push 하면 완료!
 */

const SHEET_NAME = "채용공고_제보";
const HEADERS = [
  "제보ID",
  "상태",
  "공고URL",
  "기업/기관명",
  "메모",
  "요청횟수",
  "최초제보시각(KST)",
  "최근제보시각(KST)"
];

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  return sheet;
}

function nowKstString() {
  return Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm:ss");
}

function normalizeUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    throw new Error("http:// 또는 https:// 형식의 공고 링크만 접수할 수 있습니다.");
  }
  return trimmed.slice(0, 2048);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const payload = JSON.parse(rawBody);
    const sourceUrl = normalizeUrl(payload.sourceUrl);
    const orgName = String(payload.organizationName || "").trim().slice(0, 120);
    const note = String(payload.note || "").trim().slice(0, 500);
    const timestamp = nowKstString();

    const sheet = getOrCreateSheet();
    const lastRow = sheet.getLastRow();

    // 동일 URL 중복 제보 시 요청횟수만 증가 (기존 DB requested_job_posting 동작 그대로)
    if (lastRow > 1) {
      const urlValues = sheet.getRange(2, 3, lastRow - 1, 1).getValues();
      for (let i = 0; i < urlValues.length; i++) {
        if (String(urlValues[i][0]).trim() === sourceUrl) {
          const rowIndex = i + 2;
          const currentCount = Number(sheet.getRange(rowIndex, 6).getValue()) || 1;
          sheet.getRange(rowIndex, 6).setValue(currentCount + 1);
          sheet.getRange(rowIndex, 8).setValue(timestamp);
          if (orgName && !sheet.getRange(rowIndex, 4).getValue()) {
            sheet.getRange(rowIndex, 4).setValue(orgName);
          }
          return jsonResponse({
            ok: true,
            duplicated: true,
            message: "이미 제보된 공고입니다. 우선 반영 요청 횟수를 올려두었습니다!"
          });
        }
      }
    }

    const nextId = lastRow;
    sheet.appendRow([
      nextId,
      "PENDING",
      sourceUrl,
      orgName,
      note,
      1,
      timestamp,
      timestamp
    ]);

    return jsonResponse({
      ok: true,
      duplicated: false,
      message: "제보가 구글 시트에 저장되었습니다. 확인 후 빠르게 반영하겠습니다!"
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      message: err && err.message ? err.message : "요청 처리 중 오류가 발생했습니다."
    });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: "Apply Helper Report Webhook",
    time: nowKstString()
  });
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
