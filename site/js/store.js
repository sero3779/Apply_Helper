(function () {
    "use strict";

    const BASKET_STORAGE_KEY = "apply_helper_basket_v2";
    const cache = {
        meta: null,
        catalog: null,
        logos: null,
        postings: new Map()
    };

    async function fetchJson(path) {
        const response = await fetch(path, { headers: { Accept: "application/json" } });
        if (!response.ok) {
            throw new Error(`데이터를 불러오지 못했습니다. (${response.status})`);
        }
        return response.json();
    }

    async function getMeta() {
        if (!cache.meta) {
            cache.meta = await fetchJson("./data/meta.json");
        }
        return cache.meta;
    }

    async function getCatalog() {
        if (!cache.catalog) {
            cache.catalog = await fetchJson("./data/catalog.json");
        }
        return cache.catalog;
    }

    async function getLogoManifest() {
        if (!cache.logos) {
            try {
                cache.logos = await fetchJson("./assets/logos/manifest.json");
            } catch (_) {
                cache.logos = {};
            }
        }
        return cache.logos;
    }

    async function getPosting(id) {
        const key = String(id);
        if (!cache.postings.has(key)) {
            const data = await fetchJson(`./data/postings/${encodeURIComponent(key)}.json`);
            cache.postings.set(key, data);
        }
        return cache.postings.get(key);
    }

    /* ---------------- Saved Basket (localStorage) ---------------- */

    function getBasketIds() {
        try {
            const raw = localStorage.getItem(BASKET_STORAGE_KEY);
            const parsed = JSON.parse(raw || "[]");
            return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isInteger) : [];
        } catch (_) {
            return [];
        }
    }

    function setBasketIds(ids) {
        const unique = Array.from(new Set(ids.map(Number).filter(Number.isInteger)));
        localStorage.setItem(BASKET_STORAGE_KEY, JSON.stringify(unique));
        window.dispatchEvent(new CustomEvent("basket:change", { detail: { ids: unique } }));
        return unique;
    }

    function toggleBasket(id) {
        const num = Number(id);
        const current = getBasketIds();
        if (current.includes(num)) {
            setBasketIds(current.filter(item => item !== num));
            return false;
        }
        setBasketIds([...current, num]);
        return true;
    }

    function isInBasket(id) {
        return getBasketIds().includes(Number(id));
    }

    /* ---------------- Google Sheets Report Webhook ---------------- */

    async function submitReport(payload) {
        const webhookUrl = (window.APPLY_HELPER_CONFIG && window.APPLY_HELPER_CONFIG.reportWebhookUrl || "").trim();
        const url = (payload.sourceUrl || "").trim();
        if (!safeHttpUrl(url)) {
            throw new Error("올바른 http:// 또는 https:// 채용공고 링크를 입력해 주세요.");
        }
        if (!webhookUrl) {
            throw new Error("제보 시트 웹훅이 아직 연결되지 않았습니다. apps-script/Code.gs를 배포한 뒤 js/config.js의 reportWebhookUrl에 주소를 입력해 주세요.");
        }

        const body = JSON.stringify({
            sourceUrl: url,
            organizationName: (payload.organizationName || "").trim(),
            note: (payload.note || "").trim(),
            submittedAt: new Date().toISOString()
        });

        try {
            const response = await fetch(webhookUrl, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body
            });
            if (response.ok) {
                const json = await response.json().catch(() => null);
                return {
                    message: (json && json.message) || "제보가 접수되었습니다. 일정 검토 후 반영하겠습니다."
                };
            }
            throw new Error(`제보 전송에 실패했습니다. (${response.status})`);
        } catch (error) {
            // Fallback for Apps Script deployments without CORS response headers
            if (error instanceof TypeError) {
                await fetch(webhookUrl, {
                    method: "POST",
                    mode: "no-cors",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body
                });
                return { message: "제보가 구글 시트에 접수되었습니다. 감사합니다!" };
            }
            throw error;
        }
    }

    /* ---------------- Shared Formatting Helpers ---------------- */

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>'"]/g, ch => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            "'": "&#39;",
            "\"": "&quot;"
        }[ch]));
    }

    function safeHttpUrl(value) {
        if (!value) return null;
        try {
            const parsed = new URL(value);
            return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : null;
        } catch (_) {
            return null;
        }
    }

    function todayKstIso() {
        const now = new Date();
        const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
        return kst.toISOString().slice(0, 10);
    }

    function diffDays(fromIso, toIso) {
        const [y1, m1, d1] = fromIso.split("-").map(Number);
        const [y2, m2, d2] = toIso.split("-").map(Number);
        const t1 = Date.UTC(y1, m1 - 1, d1);
        const t2 = Date.UTC(y2, m2 - 1, d2);
        return Math.round((t2 - t1) / 86400000);
    }

    function computePostingStatus(item) {
        const today = todayKstIso();
        const start = item.applicationStartDate;
        const end = item.applicationEndDate || start;
        if (!start && !end) {
            return { state: "UNKNOWN", label: "일정 확인", badgeClass: "is-closed", daysLeft: null, isRecruiting: false };
        }
        if (start && today < start) {
            const untilStart = diffDays(today, start);
            return {
                state: "UPCOMING",
                label: untilStart <= 7 ? `접수 D-${untilStart}` : "접수 예정",
                badgeClass: "is-upcoming",
                daysLeft: diffDays(today, end),
                isRecruiting: false
            };
        }
        if (end && today <= end) {
            const left = diffDays(today, end);
            if (left === 0) {
                return { state: "OPEN", label: "오늘 마감", badgeClass: "is-urgent", daysLeft: 0, isRecruiting: true };
            }
            if (left <= 3) {
                return { state: "OPEN", label: `D-${left}`, badgeClass: "is-urgent", daysLeft: left, isRecruiting: true };
            }
            return { state: "OPEN", label: `D-${left}`, badgeClass: "is-open", daysLeft: left, isRecruiting: true };
        }
        return { state: "CLOSED", label: "마감", badgeClass: "is-closed", daysLeft: null, isRecruiting: false };
    }

    function cleanOrgName(name) {
        return String(name || "")
            .replace(/^\(주\)\s*|\s*\(주\)$|주식회사\s*|\s*주식회사$/g, "")
            .replace(/^\(사\)\s*|\s*\(사\)$|^\(재\)\s*|\s*\(재\)$/g, "")
            .trim() || String(name || "");
    }

    function extractCycleBadge(item) {
        const title = String(item.title || "");
        const yearMatch = title.match(/(?:20|')(\d{2})년/);
        const fallbackYear = (item.applicationStartDate || item.publishedDate || "").slice(2, 4);
        const yy = (yearMatch && yearMatch[1]) || fallbackYear;

        if (title.includes("상반기")) return yy ? `${yy} 상반기` : "상반기";
        if (title.includes("하반기")) return yy ? `${yy} 하반기` : "하반기";
        const roundMatch = title.match(/제?(\d+)차/);
        if (roundMatch) return yy ? `${yy}년 ${roundMatch[1]}차` : `${roundMatch[1]}차`;
        return yy ? `${yy} 공채` : "공채";
    }

    function shortTrackSummary(item) {
        const emp = item.employmentTypes || [];
        const empLabel = emp[0] === "INTERN_CONVERSION" ? "채용형 인턴" : "정규직";
        if (item.totalRecruitmentCount && item.totalRecruitmentCount > 0) {
            return `${empLabel} · ${new Intl.NumberFormat("ko-KR").format(item.totalRecruitmentCount)}명`;
        }
        return empLabel;
    }

    function compactDate(isoDate) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || "");
        if (!match) return isoDate || "미정";
        const [, year, month, day] = match;
        const weekday = ["일", "월", "화", "수", "목", "금", "토"][
            new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay()
        ];
        return `${month}.${day}(${weekday})`;
    }

    function fullKoreanDate(isoDate) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || "");
        if (!match) return isoDate || "미정";
        const [, year, month, day] = match;
        const weekday = ["일", "월", "화", "수", "목", "금", "토"][
            new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay()
        ];
        return `${year}.${month}.${day} (${weekday})`;
    }

    function formatMoney(value) {
        if (value == null) return "정보 없음";
        return `${new Intl.NumberFormat("ko-KR").format(value)}원`;
    }

    function formatManwon(value) {
        if (value == null) return null;
        const man = Math.round(value / 10000);
        return `${new Intl.NumberFormat("ko-KR").format(man)}만원`;
    }

    let toastTimer = null;
    function showToast(message) {
        const el = document.querySelector("#toast");
        if (!el) return;
        el.textContent = message;
        el.classList.add("is-visible");
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2600);
    }

    const ORG_SHORT_MAP = {
        "한국토지주택공사": "LH",
        "한국농수산식품유통공사": "aT",
        "한국전력공사": "한전",
        "한국전력기술": "한기",
        "한전원자력연료": "원전",
        "한국수력원자력": "한수",
        "한국산업은행": "산은",
        "신용보증기금": "신보",
        "예금보험공사": "예보",
        "국민건강보험공단": "건보",
        "근로복지공단": "근복",
        "중소벤처기업진흥공단": "중진",
        "인천국제공항공사": "인천",
        "한국공항공사": "공항",
        "한국도로공사": "도로",
        "한국철도공사": "코레",
        "주택도시보증공사": "HUG",
        "대한무역투자진흥공사": "KOT",
        "한국자산관리공사": "캠코"
    };

    function orgBadgeInfo(rawName) {
        const clean = cleanOrgName(rawName);
        let label = ORG_SHORT_MAP[clean];
        if (!label) {
            const stripped = clean.replace(/^(한국|대한|국립|국민|서울|부산|인천|경기|강원특별자치도)/, "");
            const base = stripped.length >= 2 ? stripped : clean;
            label = base.slice(0, 2);
        }

        let theme = "stone";
        if (/발전|전력|원자력|가스|석유|에너지|광해/.test(clean)) {
            theme = "blue";
        } else if (/은행|금융|보증|보험|예탁|코스콤|증권|벤처|투자|자산|기금|선박|해양|농어촌|농수산|수자원|환경/.test(clean)) {
            theme = "teal";
        } else if (/공항|도로|토지|주택|철도|교통|도시|항만/.test(clean)) {
            theme = "indigo";
        }
        return { label, theme };
    }

    function stageAccent(eventType) {
        switch (eventType) {
            case "APPLICATION":
            case "WRITTEN_EXAM":
            case "CODING_TEST":
            case "APTITUDE_TEST":
            case "INTERVIEW":
            case "FINAL_RESULT":
                return "stage-major";
            default:
                return "stage-minor";
        }
    }

    function renderOrgLogoHtml(orgId, orgName, sizeClass = "") {
        const badge = orgBadgeInfo(orgName);
        const logoUrl = cache.logos && cache.logos[String(orgId)];
        const extra = sizeClass ? ` ${sizeClass}` : "";
        if (logoUrl) {
            return `
                <span class="org-ci-slot${extra}" aria-hidden="true">
                    <img src="${escapeHtml(logoUrl)}" alt="" loading="lazy" decoding="async"
                         onerror="this.parentElement.classList.add('is-fallback');this.remove();">
                    <span class="org-monogram${extra} theme-${badge.theme} org-logo-fallback">${escapeHtml(badge.label)}</span>
                </span>
            `;
        }
        return `<span class="org-ci-slot${extra} is-fallback" aria-hidden="true"><span class="org-monogram${extra} theme-${badge.theme} org-logo-fallback">${escapeHtml(badge.label)}</span></span>`;
    }

    window.ApplyHelperStore = {
        getMeta,
        getCatalog,
        getLogoManifest,
        getPosting,
        getBasketIds,
        setBasketIds,
        toggleBasket,
        isInBasket,
        submitReport,
        escapeHtml,
        safeHttpUrl,
        todayKstIso,
        computePostingStatus,
        cleanOrgName,
        extractCycleBadge,
        shortTrackSummary,
        orgBadgeInfo,
        renderOrgLogoHtml,
        stageAccent,
        compactDate,
        fullKoreanDate,
        formatMoney,
        formatManwon,
        showToast
    };
})();
