/**
 * Apply Helper 런타임 설정
 *
 * 1) googleClientId:
 *    Google Cloud Console > API 및 서비스 > 사용자 인증 정보 > OAuth 2.0 클라이언트 ID(웹 애플리케이션)
 *    - 승인된 자바스크립트 원본에 https://apply-helper.online (및 로컬 테스트 시 http://localhost:8000) 추가
 *    - 클라이언트 보안 비밀번호(Client Secret)는 정적 사이트에서 필요하지 않습니다.
 *
 * 2) reportWebhookUrl:
 *    apps-script/Code.gs 를 Google Sheets 확장 프로그램 > Apps Script에 배포한 웹 앱 URL
 *    (예: "https://script.google.com/macros/s/AKfycb.../exec")
 */
window.APPLY_HELPER_CONFIG = {
    googleClientId: "617400842197-hqpd6j6a2ggsg8nc52iq35se7se940ee.apps.googleusercontent.com",
    googleScope: "https://www.googleapis.com/auth/calendar.events.owned",
    reportWebhookUrl: "https://script.google.com/macros/s/AKfycbyPyuCEjY9IQf1ZoHr53fwoZAWzTNGGwnkUHwqfxcbJzVnuGVVLGbKGoRLlSP1VOOTp/exec"
};
