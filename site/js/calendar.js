(function () {
    "use strict";

    const TOKEN_STORAGE_KEY = "apply_helper_google_token_v2";
    const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";
    const TIMEZONE = "Asia/Seoul";

    const EVENT_TYPE_SHORT = {
        APPLICATION: "지원서 접수",
        DOCUMENT_RESULT: "서류 발표",
        CODING_TEST: "코딩 테스트",
        APTITUDE_TEST: "인적성 검사",
        WRITTEN_EXAM: "필기 시험",
        WRITTEN_RESULT: "필기 발표",
        INTERVIEW: "면접",
        INTERVIEW_RESULT: "면접 발표",
        MEDICAL_CHECK: "채용 검진",
        FINAL_RESULT: "최종 발표",
        ONBOARDING: "입사·임용",
        OTHER: "전형 일정"
    };

    function shortEventName(event) {
        const type = event.eventType || "OTHER";
        const stageName = (event.stageName || "").trim();
        if (type === "INTERVIEW" || type === "INTERVIEW_RESULT") {
            const suffix = type === "INTERVIEW_RESULT" ? "면접 발표" : "면접";
            const numMatch = stageName.match(/([1-9]차)/);
            if (numMatch) return `${numMatch[1]} ${suffix}`;
            if (type === "INTERVIEW") {
                if (stageName.includes("실무")) return "실무 면접";
                if (stageName.includes("심층")) return "심층 면접";
                if (stageName.includes("임원")) return "임원 면접";
            }
            return suffix;
        }
        return EVENT_TYPE_SHORT[type] || stageName || "채용 일정";
    }

    function addDaysIso(isoDate, days) {
        const [y, m, d] = isoDate.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d + days));
        const yy = dt.getUTCFullYear();
        const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
        const dd = String(dt.getUTCDate()).padStart(2, "0");
        return `${yy}-${mm}-${dd}`;
    }

    function addOneHour(isoDate, hhmmss) {
        const [y, m, d] = isoDate.split("-").map(Number);
        const [hh, mm] = hhmmss.split(":").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d, hh + 1, mm, 0));
        return {
            date: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`,
            time: `${String(dt.getUTCHours()).padStart(2, "0")}:${String(dt.getUTCMinutes()).padStart(2, "0")}:00`
        };
    }

    function normalizeTime(time) {
        if (!time) return null;
        const parts = String(time).split(":");
        if (parts.length < 2) return null;
        return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}:${(parts[2] || "00").padStart(2, "0")}`;
    }

    function buildDescription(posting) {
        const lines = [];
        if (posting.title) lines.push(`공고명: ${posting.title}`);
        if (posting.sourceUrl) lines.push(`채용공고: ${posting.sourceUrl}`);
        if (posting.applicationUrl && posting.applicationUrl !== posting.sourceUrl) {
            lines.push(`지원하기: ${posting.applicationUrl}`);
        } else if (!posting.sourceUrl && posting.linkUrl) {
            lines.push(`공고 링크: ${posting.linkUrl}`);
        }
        lines.push("등록 출처: Apply Helper (https://apply-helper.online)");
        return lines.join("\n");
    }

    /**
     * Expand a list of recruitment events into concrete calendar entries
     * according to rangeMode ("FULL_RANGE" or "START_END_ONLY").
     */
    function expandCalendarEntries(posting, events, rangeMode = "FULL_RANGE") {
        const orgName = posting.organizationName || "채용";
        const description = buildDescription(posting);
        const entries = [];

        (events || []).forEach(event => {
            if (!event || !event.startDate) return;
            const baseTitle = `[${orgName}] ${shortEventName(event)}`;
            const startTime = normalizeTime(event.startTime);
            const endTime = normalizeTime(event.endTime);
            const hasMultiDay = Boolean(event.endDate && event.endDate > event.startDate);

            if (rangeMode === "START_END_ONLY" && hasMultiDay) {
                const endSuffix = event.eventType === "APPLICATION" ? " 마감" : " 종료";
                entries.push({
                    eventKey: `${posting.id}:${event.id}:start`,
                    summary: `${baseTitle} 시작`,
                    description,
                    allDay: !startTime,
                    startDate: event.startDate,
                    startTime,
                    endDate: startTime ? addOneHour(event.startDate, startTime).date : addDaysIso(event.startDate, 1),
                    endTime: startTime ? addOneHour(event.startDate, startTime).time : null
                });
                entries.push({
                    eventKey: `${posting.id}:${event.id}:end`,
                    summary: `${baseTitle}${endSuffix}`,
                    description,
                    allDay: !endTime,
                    startDate: event.endDate,
                    startTime: endTime,
                    endDate: endTime ? addOneHour(event.endDate, endTime).date : addDaysIso(event.endDate, 1),
                    endTime: endTime ? addOneHour(event.endDate, endTime).time : null
                });
                return;
            }

            if (!startTime) {
                const inclusiveEnd = event.endDate || event.startDate;
                entries.push({
                    eventKey: `${posting.id}:${event.id}:full`,
                    summary: baseTitle,
                    description,
                    allDay: true,
                    startDate: event.startDate,
                    startTime: null,
                    endDate: addDaysIso(inclusiveEnd, 1),
                    endTime: null
                });
            } else {
                const resolvedEndDate = event.endDate || event.startDate;
                let finalEndDate = resolvedEndDate;
                let finalEndTime = endTime;
                if (!finalEndTime) {
                    const plusOne = addOneHour(event.startDate, startTime);
                    finalEndDate = plusOne.date;
                    finalEndTime = plusOne.time;
                }
                entries.push({
                    eventKey: `${posting.id}:${event.id}:full`,
                    summary: baseTitle,
                    description,
                    allDay: false,
                    startDate: event.startDate,
                    startTime,
                    endDate: finalEndDate,
                    endTime: finalEndTime
                });
            }
        });

        return entries;
    }

    function escapeIcsText(value) {
        return String(value || "")
            .replace(/\\/g, "\\\\")
            .replace(/\r?\n/g, "\\n")
            .replace(/,/g, "\\,")
            .replace(/;/g, "\\;");
    }

    function compactIcsDate(isoDate) {
        return isoDate.replace(/-/g, "");
    }

    function compactIcsDateTime(isoDate, hhmmss) {
        return `${compactIcsDate(isoDate)}T${hhmmss.replace(/:/g, "")}`;
    }

    function foldIcsLine(line) {
        if (line.length <= 72) return line;
        const parts = [];
        let cursor = 0;
        while (cursor < line.length) {
            const chunk = cursor === 0 ? line.slice(0, 72) : " " + line.slice(cursor, cursor + 71);
            parts.push(chunk);
            cursor += cursor === 0 ? 72 : 71;
        }
        return parts.join("\r\n");
    }

    function buildIcsContent(postingBundles, options = {}) {
        const rangeMode = options.rangeMode || "FULL_RANGE";
        const includeAlarm = options.includeAlarm !== false;
        const now = new Date();
        const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

        const lines = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Apply Helper//Recruitment Calendar//KO",
            "CALSCALE:GREGORIAN",
            "METHOD:PUBLISH",
            "X-WR-CALNAME:Apply Helper 채용 일정",
            `X-WR-TIMEZONE:${TIMEZONE}`,
            "BEGIN:VTIMEZONE",
            `TZID:${TIMEZONE}`,
            "BEGIN:STANDARD",
            "DTSTART:19700101T000000",
            "TZOFFSETFROM:+0900",
            "TZOFFSETTO:+0900",
            "TZNAME:KST",
            "END:STANDARD",
            "END:VTIMEZONE"
        ];

        let entryCount = 0;
        postingBundles.forEach(({ posting, events }) => {
            const entries = expandCalendarEntries(posting, events, rangeMode);
            entries.forEach(entry => {
                entryCount += 1;
                const uid = `${entry.eventKey.replace(/[^a-zA-Z0-9:-]/g, "")}@apply-helper.online`;
                lines.push("BEGIN:VEVENT");
                lines.push(`UID:${uid}`);
                lines.push(`DTSTAMP:${dtstamp}`);
                if (entry.allDay) {
                    lines.push(`DTSTART;VALUE=DATE:${compactIcsDate(entry.startDate)}`);
                    lines.push(`DTEND;VALUE=DATE:${compactIcsDate(entry.endDate)}`);
                } else {
                    lines.push(`DTSTART;TZID=${TIMEZONE}:${compactIcsDateTime(entry.startDate, entry.startTime)}`);
                    lines.push(`DTEND;TZID=${TIMEZONE}:${compactIcsDateTime(entry.endDate, entry.endTime)}`);
                }
                lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(entry.summary)}`));
                lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(entry.description)}`));
                if (includeAlarm) {
                    lines.push("BEGIN:VALARM");
                    lines.push("ACTION:DISPLAY");
                    lines.push("TRIGGER:-P1D");
                    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(entry.summary)} 하루 전 알림`));
                    lines.push("END:VALARM");
                }
                lines.push("END:VEVENT");
            });
        });

        lines.push("END:VCALENDAR");
        return { content: lines.join("\r\n") + "\r\n", count: entryCount };
    }

    function downloadIcs(postingBundles, filename, options = {}) {
        const { content, count } = buildIcsContent(postingBundles, options);
        if (count === 0) {
            throw new Error("캘린더로 내보낼 확정 날짜 일정이 없습니다.");
        }
        const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return count;
    }

    function buildGoogleTemplateUrl(posting, event) {
        const entries = expandCalendarEntries(posting, [event], "FULL_RANGE");
        if (entries.length === 0) return null;
        const entry = entries[0];
        const dates = entry.allDay
            ? `${compactIcsDate(entry.startDate)}/${compactIcsDate(entry.endDate)}`
            : `${compactIcsDateTime(entry.startDate, entry.startTime)}/${compactIcsDateTime(entry.endDate, entry.endTime)}`;
        const params = new URLSearchParams({
            action: "TEMPLATE",
            text: entry.summary,
            dates,
            details: entry.description,
            ctz: TIMEZONE
        });
        return `https://calendar.google.com/calendar/render?${params.toString()}`;
    }

    /* ---------------- Google Identity Services (Client-side OAuth) ---------------- */

    function getStoredToken() {
        try {
            const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed.accessToken || !parsed.expiresAt || Date.now() >= parsed.expiresAt - 30000) {
                sessionStorage.removeItem(TOKEN_STORAGE_KEY);
                return null;
            }
            return parsed.accessToken;
        } catch (_) {
            return null;
        }
    }

    function storeToken(accessToken, expiresInSec) {
        const expiresAt = Date.now() + Number(expiresInSec || 3500) * 1000;
        sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify({ accessToken, expiresAt }));
    }

    function clearToken() {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }

    function getGoogleClientId() {
        return (window.APPLY_HELPER_CONFIG && window.APPLY_HELPER_CONFIG.googleClientId || "").trim();
    }

    function isGoogleConfigured() {
        return Boolean(getGoogleClientId());
    }

    function isConnected() {
        return Boolean(getStoredToken());
    }

    function connectGoogle() {
        return new Promise((resolve, reject) => {
            const clientId = getGoogleClientId();
            if (!clientId) {
                reject(new Error("Google OAuth 클라이언트 ID가 아직 설정되지 않았습니다. 아래 .ics 다운로드를 바로 이용하거나 js/config.js에 googleClientId를 입력해 주세요."));
                return;
            }
            if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
                reject(new Error("Google 인증 스크립트를 불러오는 중입니다. 잠시 후 다시 시도해 주세요."));
                return;
            }
            const tokenClient = window.google.accounts.oauth2.initTokenClient({
                client_id: clientId,
                scope: (window.APPLY_HELPER_CONFIG && window.APPLY_HELPER_CONFIG.googleScope)
                    || "https://www.googleapis.com/auth/calendar.events.owned",
                callback: response => {
                    if (response.error) {
                        reject(new Error("Google 계정 연결이 취소되었거나 실패했습니다."));
                        return;
                    }
                    storeToken(response.access_token, response.expires_in);
                    resolve(response.access_token);
                },
                error_callback: () => {
                    reject(new Error("Google 인증 창을 열지 못했습니다. 팝업 차단을 확인해 주세요."));
                }
            });
            tokenClient.requestAccessToken({ prompt: isConnected() ? "" : "consent" });
        });
    }

    async function ensureAccessToken() {
        const existing = getStoredToken();
        if (existing) return existing;
        return connectGoogle();
    }

    async function googleApiFetch(path, accessToken, options = {}) {
        const response = await fetch(`${CALENDAR_API_BASE}${path}`, {
            ...options,
            headers: {
                Authorization: `Bearer ${accessToken}`,
                ...(options.body ? { "Content-Type": "application/json" } : {}),
                ...(options.headers || {})
            }
        });
        if (response.status === 401) {
            clearToken();
            throw new Error("Google 연결이 만료되었습니다. 다시 연결해 주세요.");
        }
        if (response.status === 204 || response.status === 404 || response.status === 410) {
            return null;
        }
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const msg = data && data.error && data.error.message;
            throw new Error(msg || `Google Calendar API 오류 (${response.status})`);
        }
        return data;
    }

    async function listTaggedEvents(accessToken, postingId) {
        const params = new URLSearchParams({
            maxResults: "250",
            singleEvents: "false"
        });
        params.append("privateExtendedProperty", "app=apply-helper");
        if (postingId != null) {
            params.append("privateExtendedProperty", `postingId=${postingId}`);
        }
        const data = await googleApiFetch(`/calendars/primary/events?${params.toString()}`, accessToken);
        return (data && data.items) || [];
    }

    async function registerGoogleEvents(posting, events, options = {}) {
        const rangeMode = options.rangeMode || "FULL_RANGE";
        const includeAlarm = options.includeAlarm !== false;
        const entries = expandCalendarEntries(posting, events, rangeMode);
        if (entries.length === 0) {
            throw new Error("등록할 확정 날짜 일정이 없습니다.");
        }

        const accessToken = await ensureAccessToken();
        const existing = await listTaggedEvents(accessToken, posting.id);
        const existingKeys = new Set(
            existing
                .map(item => item.extendedProperties && item.extendedProperties.private && item.extendedProperties.private.eventKey)
                .filter(Boolean)
        );

        let registeredCount = 0;
        let alreadyRegisteredCount = 0;

        for (const entry of entries) {
            if (existingKeys.has(entry.eventKey)) {
                alreadyRegisteredCount += 1;
                continue;
            }
            const payload = {
                summary: entry.summary,
                description: entry.description,
                start: entry.allDay
                    ? { date: entry.startDate }
                    : { dateTime: `${entry.startDate}T${entry.startTime}+09:00`, timeZone: TIMEZONE },
                end: entry.allDay
                    ? { date: entry.endDate }
                    : { dateTime: `${entry.endDate}T${entry.endTime}+09:00`, timeZone: TIMEZONE },
                extendedProperties: {
                    private: {
                        app: "apply-helper",
                        postingId: String(posting.id),
                        eventKey: entry.eventKey
                    }
                }
            };
            if (includeAlarm) {
                payload.reminders = {
                    useDefault: false,
                    overrides: [{ method: "popup", minutes: 24 * 60 }]
                };
            }
            await googleApiFetch("/calendars/primary/events", accessToken, {
                method: "POST",
                body: JSON.stringify(payload)
            });
            registeredCount += 1;
        }

        return {
            totalCount: entries.length,
            registeredCount,
            alreadyRegisteredCount
        };
    }

    async function deleteGooglePostingEvents(postingId) {
        const accessToken = await ensureAccessToken();
        const existing = await listTaggedEvents(accessToken, postingId);
        let deletedCount = 0;
        for (const item of existing) {
            if (!item.id) continue;
            await googleApiFetch(`/calendars/primary/events/${encodeURIComponent(item.id)}`, accessToken, {
                method: "DELETE"
            });
            deletedCount += 1;
        }
        return { deletedCount };
    }

    async function disconnectGoogle() {
        const token = getStoredToken();
        clearToken();
        if (token && window.google && window.google.accounts && window.google.accounts.oauth2) {
            try {
                window.google.accounts.oauth2.revoke(token, () => {});
            } catch (_) {
                // ignore revoke failure
            }
        }
    }

    window.ApplyHelperCalendar = {
        EVENT_TYPE_SHORT,
        shortEventName,
        expandCalendarEntries,
        buildIcsContent,
        downloadIcs,
        buildGoogleTemplateUrl,
        isGoogleConfigured,
        isConnected,
        connectGoogle,
        registerGoogleEvents,
        deleteGooglePostingEvents,
        disconnectGoogle
    };
})();
