(function () {
    "use strict";

    const store = window.ApplyHelperStore;
    const cal = window.ApplyHelperCalendar;

    const els = {
        keywordInput: document.querySelector("#keyword-input"),
        keywordClear: document.querySelector("#keyword-clear"),
        statusButtons: document.querySelectorAll("[data-status-filter]"),
        resultSummary: document.querySelector("#result-summary"),
        resetFiltersBtn: document.querySelector("#reset-filters-btn"),
        jobList: document.querySelector("#job-list"),
        heroLivePill: document.querySelector("#hero-live-pill"),
        heroLiveText: document.querySelector("#hero-live-text"),
        headerGoogleBtn: document.querySelector("#header-google-btn"),
        headerGoogleLabel: document.querySelector("#header-google-label"),
        // Google modal
        googleDialog: document.querySelector("#google-dialog"),
        googleDialogBadge: document.querySelector("#google-dialog-badge"),
        googleDialogTitle: document.querySelector("#google-dialog-title"),
        googleDialogDesc: document.querySelector("#google-dialog-desc"),
        googleDialogFeedback: document.querySelector("#google-dialog-feedback"),
        googleDialogConnect: document.querySelector("#google-dialog-connect"),
        googleDialogDisconnect: document.querySelector("#google-dialog-disconnect"),
        // Report modal
        reportDialog: document.querySelector("#report-dialog"),
        reportForm: document.querySelector("#report-form"),
        reportUrl: document.querySelector("#report-url"),
        reportOrg: document.querySelector("#report-org"),
        reportStatus: document.querySelector("#report-status"),
        reportSubmit: document.querySelector("#report-submit")
    };

    const state = {
        familyNameByCode: new Map(),
        items: [],
        keyword: "",
        statusFilter: "ALL" // "ALL" | "ACTIVE"
    };

    function updateGoogleHeaderUi() {
        const connected = cal.isConnected();
        els.headerGoogleBtn.classList.toggle("is-connected", connected);
        els.headerGoogleLabel.textContent = connected ? "연결됨" : "Google 연결";
        if (els.googleDialogBadge) {
            els.googleDialogBadge.textContent = connected ? "연결됨" : "미연결";
            els.googleDialogBadge.classList.toggle("is-connected", connected);
            els.googleDialogTitle.textContent = connected ? "Google 캘린더 연결됨" : "Google 캘린더 연결";
            els.googleDialogDesc.textContent = connected
                ? "원하는 기업을 열어 일정을 한 번에 등록할 수 있습니다."
                : "채용 전형 일정을 클릭 한 번으로 내 캘린더에 등록합니다.";
            els.googleDialogConnect.hidden = connected;
            els.googleDialogDisconnect.hidden = !connected;
        }
    }

    function syncUrlParams() {
        const params = new URLSearchParams();
        if (state.keyword) params.set("q", state.keyword);
        if (state.statusFilter !== "ALL") params.set("open", "1");
        const query = params.toString();
        history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    }

    function restoreFromUrl() {
        const params = new URLSearchParams(window.location.search);
        state.keyword = params.get("q") || "";
        state.statusFilter = params.get("open") === "1" ? "ACTIVE" : "ALL";
        els.keywordInput.value = state.keyword;
        els.keywordClear.hidden = !state.keyword;
        syncStatusButtons();
    }

    function syncStatusButtons() {
        els.statusButtons.forEach(btn => {
            btn.setAttribute("aria-pressed", String(btn.dataset.statusFilter === state.statusFilter));
        });
    }

    function shortMd(isoDate) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || "");
        if (!match) return "";
        return `${match[2]}.${match[3]}`;
    }

    function filterAndSortItems() {
        const kw = state.keyword.trim().toLowerCase();

        const filtered = state.items.filter(item => {
            const status = store.computePostingStatus(item);
            if (state.statusFilter === "ACTIVE" && status.state !== "OPEN" && status.state !== "UPCOMING") {
                return false;
            }
            if (kw) {
                const famNames = (item.jobFamilyCodes || [])
                    .map(code => state.familyNameByCode.get(code) || "");
                const trackMap = {
                    GENERAL: "일반",
                    VETERAN: "보훈 취업지원대상자 국가유공자",
                    DISABILITY: "장애 장애인",
                    HIGH_SCHOOL: "고졸",
                    REGIONAL: "지역인재",
                    TRANSFER: "이전지역"
                };
                const trackNames = (item.specialTracks || []).map(t => trackMap[t] || t);
                const eduMap = { HIGH_SCHOOL: "고졸", ASSOCIATE: "초대졸", BACHELOR: "대졸", GRADUATE: "석사 박사", ANY: "학력무관" };
                const eduNames = (item.educationLevels || []).map(e => eduMap[e] || e);
                const hay = [
                    item.organizationName,
                    store.cleanOrgName(item.organizationName),
                    item.title,
                    ...(item.roleNames || []),
                    ...famNames,
                    ...trackNames,
                    ...eduNames
                ].join(" ").toLowerCase();
                if (!hay.includes(kw)) return false;
            }
            return true;
        });

        // Smart default order: OPEN (soonest deadline) -> UPCOMING (soonest open) -> CLOSED (newest)
        return [...filtered].sort((a, b) => {
            const sa = store.computePostingStatus(a);
            const sb = store.computePostingStatus(b);
            const rank = s => (s.state === "OPEN" ? 0 : s.state === "UPCOMING" ? 1 : 2);
            const ra = rank(sa);
            const rb = rank(sb);
            if (ra !== rb) return ra - rb;

            if (ra === 0) {
                return (a.applicationEndDate || "9999-12-31").localeCompare(b.applicationEndDate || "9999-12-31");
            }
            if (ra === 1) {
                return (a.applicationStartDate || "9999-12-31").localeCompare(b.applicationStartDate || "9999-12-31");
            }
            const da = a.applicationStartDate || a.publishedDate || "0000-00-00";
            const db = b.applicationStartDate || b.publishedDate || "0000-00-00";
            if (da !== db) return db.localeCompare(da);
            return b.id - a.id;
        });
    }

    function updateHeroLiveBadge() {
        if (!els.heroLivePill) return;
        const activeCount = state.items.filter(item => {
            const s = store.computePostingStatus(item).state;
            return s === "OPEN" || s === "UPCOMING";
        }).length;
        if (activeCount > 0) {
            els.heroLiveText.textContent = `지금 접수·예정 ${activeCount}곳`;
            els.heroLivePill.hidden = false;
        } else {
            els.heroLivePill.hidden = true;
        }
    }

    function formatCardTrackLabel(item) {
        const tracks = item.specialTracks || [];
        const hasGen = tracks.includes("GENERAL");
        const hasVet = tracks.includes("VETERAN");
        const hasDis = tracks.includes("DISABILITY");
        const hasHigh = tracks.includes("HIGH_SCHOOL") || (item.educationLevels || []).includes("HIGH_SCHOOL");

        // Standalone special-track open recruitment
        if (!hasGen) {
            const parts = [];
            if (hasVet) parts.push("보훈");
            if (hasDis) parts.push("장애인");
            if (hasHigh) parts.push("고졸");
            if (parts.length > 0) {
                return { text: parts.join("·"), exclusive: true };
            }
        }
        // Combined general + special tracks
        const extras = [];
        if (hasVet) extras.push("보훈");
        if (hasDis) extras.push("장애");
        if (hasHigh && !(item.educationLevels || []).includes("BACHELOR") && !(item.educationLevels || []).includes("ANY")) {
            extras.push("고졸");
        }
        if (extras.length > 0) {
            return { text: extras.join("·"), exclusive: false };
        }
        return null;
    }

    function cleanCardRoleName(name) {
        if (!name) return "";
        let s = String(name).trim();
        s = s.replace(/\s*\((?:일반|보훈|장애|고졸|청년|취업지원대상자|제한경쟁|지역인재|공개채용|업무전반)[^)]*\)/g, "");
        s = s.replace(/\s*\(\d+급[^)]*\)/g, "");
        s = s.replace(/\s*\((?:전문직|일반직|원무직)\s*\d+급\)/g, "");
        s = s.replace(/\s*6급\(행정\)/g, "");

        const degMatch = s.match(/\((석사|박사|학사)[^)]*\)/);
        if (degMatch) {
            const deg = degMatch[1];
            const base = s.replace(/\(.*?\)/g, "").trim().replace(/직$/, "");
            return `${base}(${deg})`;
        }

        const majorMatch = s.match(/신입직\((상경|법정|이공계|정보화)[^)]*\)/);
        if (majorMatch) {
            return majorMatch[1] === "정보화" ? "IT·정보화" : majorMatch[1];
        }

        if (s.includes("정보보안") && s.includes("개인정보보호")) {
            return "정보보안";
        }
        s = s.replace(/고졸\s*신입사원\((.*?)\)/, "$1");
        s = s.replace(/사무직\(법학·상경계열\)/, "사무(법학·상경)");
        s = s.replace(/FTA이행지원\s*전담연구원\(경제\s*분야\)/, "연구(경제)");
        s = s.replace(/부연구위원\((.*?)\s*분야\)/, "연구($1)");
        s = s.replace(/연구원\((.*?)\s*분야\)/, "연구($1)");
        s = s.replace(/전산직\(정보보안\)/, "전산(보안)");
        s = s.replace(/전산직\(정보운영\)/, "전산(운영)");
        s = s.replace(/의료기술직\(물리치료사\)/, "물리치료");
        s = s.replace(/연구직\(원자력통제\)/, "연구(원자력통제)");
        s = s.replace(/교사직\((.*?)\)/, "교사직");
        s = s.replace(/사무행정직/, "사무행정");
        s = s.replace(/행정·사무직/, "행정·사무");
        s = s.replace(/발전·기술·경영\s*경력직/, "발전·기술(경력)");
        s = s.replace(/연구직\(원자력·전기·화학·IT\)/, "연구직");
        s = s.replace(/행정직\(경영관리\)/, "행정직");
        s = s.replace(/토목일반/, "토목");
        s = s.replace(/토목-일반/, "토목");
        s = s.replace(/토목-교통/, "토목(교통)");
        s = s.replace(/기술\(통신전자\)-전국/, "통신전자");
        s = s.replace(/기술\(통신전자\)-제주/, "통신전자(제주)");
        s = s.replace(/기술\(전기\)/, "전기");
        s = s.replace(/시설\((.*?)\)/, "$1");
        s = s.replace(/행정\((.*?)\)/, "행정($1)");
        s = s.replace(/IT 개발운영/, "IT");

        return s.replace(/\s+/g, " ").trim();
    }

    function formatCardRoleLabel(item) {
        if (item.roleBadge) return item.roleBadge;
        const roles = item.roleNames || [];
        if (!roles || roles.length === 0) return null;

        const cleaned = [];
        const seen = new Set();
        for (const r of roles) {
            const c = cleanCardRoleName(r);
            if (c && !seen.has(c)) {
                seen.add(c);
                cleaned.push(c);
            }
        }

        if (cleaned.length === 0) return null;

        if (cleaned.length === 1) {
            return cleaned[0];
        } else if (cleaned.length === 2) {
            return `${cleaned[0]}·${cleaned[1]}`;
        } else {
            const firstTwoLen = cleaned[0].length + cleaned[1].length;
            if (firstTwoLen > 12) {
                return `${cleaned[0]} 외 ${cleaned.length - 1}`;
            }
            return `${cleaned[0]}·${cleaned[1]} 외 ${cleaned.length - 2}`;
        }
    }

    function renderJobCard(item) {
        const status = store.computePostingStatus(item);
        const orgDisplay = store.cleanOrgName(item.organizationName);
        const cycleLabel = store.extractCycleBadge(item);
        const roleLabel = formatCardRoleLabel(item);
        const trackInfo = formatCardTrackLabel(item);
        const logoHtml = store.renderOrgLogoHtml(item.organizationId, item.organizationName);

        const datePart = item.applicationStartDate || item.applicationEndDate
            ? `접수 ${shortMd(item.applicationStartDate)} ~ ${shortMd(item.applicationEndDate || item.applicationStartDate)}`
            : "접수 일정 미정";
        const countPart = item.totalRecruitmentCount && item.totalRecruitmentCount > 0
            ? `${new Intl.NumberFormat("ko-KR").format(item.totalRecruitmentCount)}명`
            : "";
        const footLine = countPart ? `${datePart} · ${countPart}` : datePart;
        const cardStateClass = status.state === "OPEN"
            ? " is-open-card"
            : status.state === "UPCOMING"
                ? " is-upcoming-card"
                : " is-closed-card";

        const roleTagHtml = roleLabel
            ? `<span class="role-mini-tag" title="${store.escapeHtml((item.roleNames || []).join(', '))}">${store.escapeHtml(roleLabel)}</span>`
            : "";
        const trackTagHtml = trackInfo
            ? `<span class="track-mini-tag${trackInfo.exclusive ? " is-exclusive" : ""}">${store.escapeHtml(trackInfo.text)}</span>`
            : "";

        return `
            <a class="job-card${cardStateClass}" href="./detail.html?id=${encodeURIComponent(item.id)}">
                <div class="job-card-ci-row">
                    ${logoHtml}
                    <span class="status-tag ${status.badgeClass}">${store.escapeHtml(status.label)}</span>
                </div>
                <div class="job-card-body-row">
                    <div class="job-card-title-group">
                        <h3 class="job-card-org-title">${store.escapeHtml(orgDisplay)}</h3>
                        <span class="cycle-tag">${store.escapeHtml(cycleLabel)}</span>
                        ${roleTagHtml}
                        ${trackTagHtml}
                    </div>
                    <svg class="job-card-arrow" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                        <path d="M7.5 5l5 5-5 5" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </div>
                <div class="job-card-date">${store.escapeHtml(footLine)}</div>
            </a>
        `;
    }

    function applyFiltersAndRender() {
        syncUrlParams();
        updateHeroLiveBadge();
        const filtered = filterAndSortItems();
        const hasFilter = Boolean(state.keyword || state.statusFilter !== "ALL");
        els.resetFiltersBtn.hidden = !hasFilter;
        els.resultSummary.textContent = `${new Intl.NumberFormat("ko-KR").format(filtered.length)}개 공고`;

        if (filtered.length === 0) {
            els.jobList.innerHTML = `
                <div class="state-box">
                    <strong>해당하는 공고가 없습니다.</strong>
                    <p>다른 검색어를 입력하거나 전체 공고를 확인해 보세요.</p>
                    <button id="empty-reset-btn" class="btn btn-secondary btn-sm" type="button">전체 공고 보기</button>
                </div>`;
            document.querySelector("#empty-reset-btn").addEventListener("click", resetFilters);
            return;
        }

        els.jobList.innerHTML = filtered.map(renderJobCard).join("");
    }

    function resetFilters() {
        state.keyword = "";
        state.statusFilter = "ALL";
        els.keywordInput.value = "";
        els.keywordClear.hidden = true;
        syncStatusButtons();
        applyFiltersAndRender();
    }

    /* ---------------- Event Listeners ---------------- */

    els.keywordInput.addEventListener("input", () => {
        state.keyword = els.keywordInput.value;
        els.keywordClear.hidden = !state.keyword;
        applyFiltersAndRender();
    });

    els.keywordClear.addEventListener("click", () => {
        state.keyword = "";
        els.keywordInput.value = "";
        els.keywordClear.hidden = true;
        els.keywordInput.focus();
        applyFiltersAndRender();
    });

    els.statusButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            state.statusFilter = btn.dataset.statusFilter;
            syncStatusButtons();
            applyFiltersAndRender();
        });
    });

    els.resetFiltersBtn.addEventListener("click", resetFilters);

    // Google connection modal
    function openGoogleDialog() {
        updateGoogleHeaderUi();
        els.googleDialogFeedback.textContent = "";
        els.googleDialogFeedback.className = "action-feedback";
        els.googleDialog.showModal();
    }

    els.headerGoogleBtn.addEventListener("click", openGoogleDialog);
    document.querySelector("#google-dialog-close").addEventListener("click", () => els.googleDialog.close());
    els.googleDialog.addEventListener("click", event => {
        if (event.target === els.googleDialog) els.googleDialog.close();
    });

    els.googleDialogConnect.addEventListener("click", async () => {
        els.googleDialogConnect.disabled = true;
        els.googleDialogFeedback.className = "action-feedback is-info";
        els.googleDialogFeedback.textContent = "Google 계정을 연결하는 중...";
        try {
            await cal.connectGoogle();
            updateGoogleHeaderUi();
            els.googleDialog.close();
            store.showToast("Google 캘린더가 연결되었습니다.");
        } catch (error) {
            els.googleDialogFeedback.className = "action-feedback is-error";
            els.googleDialogFeedback.textContent = error.message;
        } finally {
            els.googleDialogConnect.disabled = false;
        }
    });

    els.googleDialogDisconnect.addEventListener("click", async () => {
        await cal.disconnectGoogle();
        updateGoogleHeaderUi();
        els.googleDialog.close();
        store.showToast("Google 연결을 해제했습니다.");
    });

    // Report modal
    document.querySelector("#open-report-btn").addEventListener("click", () => {
        els.reportStatus.textContent = "";
        els.reportStatus.className = "action-feedback";
        els.reportDialog.showModal();
        els.reportUrl.focus();
    });
    document.querySelector("#report-close").addEventListener("click", () => els.reportDialog.close());
    document.querySelector("#report-cancel").addEventListener("click", () => els.reportDialog.close());
    els.reportDialog.addEventListener("click", event => {
        if (event.target === els.reportDialog) els.reportDialog.close();
    });

    els.reportForm.addEventListener("submit", async event => {
        event.preventDefault();
        els.reportSubmit.disabled = true;
        els.reportStatus.className = "action-feedback is-info";
        els.reportStatus.textContent = "전송 중...";
        try {
            const res = await store.submitReport({
                sourceUrl: els.reportUrl.value,
                organizationName: els.reportOrg.value,
                note: ""
            });
            els.reportForm.reset();
            els.reportStatus.className = "action-feedback";
            els.reportStatus.textContent = res.message;
        } catch (error) {
            els.reportStatus.className = "action-feedback is-error";
            els.reportStatus.textContent = error.message;
        } finally {
            els.reportSubmit.disabled = false;
        }
    });

    async function init() {
        updateGoogleHeaderUi();
        restoreFromUrl();
        try {
            const [meta, catalog] = await Promise.all([
                store.getMeta(),
                store.getCatalog(),
                store.getLogoManifest()
            ]);
            (meta.jobFamilies || []).forEach(f => state.familyNameByCode.set(f.code, f.name));
            state.items = catalog.items || [];
            applyFiltersAndRender();
        } catch (error) {
            els.resultSummary.textContent = "불러오기 실패";
            els.jobList.innerHTML = `<div class="state-box"><strong>공고를 불러오지 못했습니다.</strong><p>${store.escapeHtml(error.message)}</p></div>`;
        }
    }

    init();
})();
