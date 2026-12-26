(function () {
    "use strict";

    const store = window.ApplyHelperStore;
    const cal = window.ApplyHelperCalendar;

    const els = {
        keywordInput: document.querySelector("#keyword-input"),
        keywordClear: document.querySelector("#keyword-clear"),
        filterToggleBtn: document.querySelector("#filter-toggle-btn"),
        activeFilterCount: document.querySelector("#active-filter-count"),
        filterDrawer: document.querySelector("#filter-drawer"),
        recruitingBtn: document.querySelector("#recruiting-btn"),
        quickFamilyChips: document.querySelector("#quick-family-chips"),
        orgSelect: document.querySelector("#org-select"),
        orgTypeChips: document.querySelector("#org-type-chips"),
        trackChips: document.querySelector("#track-chips"),
        allFamilyChips: document.querySelector("#all-family-chips"),
        resultSummary: document.querySelector("#result-summary"),
        resetFiltersBtn: document.querySelector("#reset-filters-btn"),
        sortSelect: document.querySelector("#sort-select"),
        jobList: document.querySelector("#job-list"),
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
        reportNote: document.querySelector("#report-note"),
        reportStatus: document.querySelector("#report-status"),
        reportSubmit: document.querySelector("#report-submit"),
        // Basket modal
        basketDialog: document.querySelector("#basket-dialog"),
        basketCount: document.querySelector("#basket-count"),
        basketList: document.querySelector("#basket-list"),
        basketSummaryText: document.querySelector("#basket-summary-text"),
        basketFeedback: document.querySelector("#basket-feedback"),
        basketGoogleBtn: document.querySelector("#basket-google-btn"),
        basketIcsBtn: document.querySelector("#basket-ics-btn"),
        basketClearBtn: document.querySelector("#basket-clear-btn")
    };

    const TRACK_OPTIONS = [
        { code: "ALL", label: "전체" },
        { code: "CAREER:ENTRY", label: "신입" },
        { code: "CAREER:EXPERIENCED", label: "경력" },
        { code: "EMP:INTERN", label: "인턴" },
        { code: "EDU:BACHELOR", label: "대졸" },
        { code: "EDU:HIGH_SCHOOL", label: "고졸" },
        { code: "SPECIAL:VETERAN_DISABILITY", label: "보훈·장애" }
    ];

    const state = {
        meta: null,
        items: [],
        keyword: "",
        orgId: "",
        orgType: "ALL",
        track: "ALL",
        families: new Set(),
        recruitingOnly: false,
        sort: "LATEST",
        basketMode: "FULL_RANGE"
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
                ? "이제 원하는 공고를 열어 전형 일정을 한 번에 등록할 수 있어요."
                : "서류·필기·면접 일정을 클릭 한 번으로 내 캘린더에 바로 담아드려요.";
            els.googleDialogConnect.hidden = connected;
            els.googleDialogDisconnect.hidden = !connected;
        }
    }

    function updateBasketBadge() {
        const count = store.getBasketIds().length;
        els.basketCount.textContent = String(count);
        els.basketCount.dataset.empty = String(count === 0);
    }

    function syncUrlParams() {
        const params = new URLSearchParams();
        if (state.keyword) params.set("q", state.keyword);
        if (state.orgId) params.set("org", state.orgId);
        if (state.orgType !== "ALL") params.set("orgType", state.orgType);
        if (state.track !== "ALL") params.set("track", state.track);
        state.families.forEach(code => params.append("family", code));
        if (state.recruitingOnly) params.set("open", "1");
        if (state.sort !== "LATEST") params.set("sort", state.sort);
        const query = params.toString();
        history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    }

    function restoreFromUrl() {
        const params = new URLSearchParams(window.location.search);
        state.keyword = params.get("q") || "";
        state.orgId = params.get("org") || "";
        state.orgType = params.get("orgType") || "ALL";
        state.track = params.get("track") || "ALL";
        state.families = new Set(params.getAll("family"));
        state.recruitingOnly = params.get("open") === "1";
        state.sort = params.get("sort") || "LATEST";

        els.keywordInput.value = state.keyword;
        els.keywordClear.hidden = !state.keyword;
        els.recruitingBtn.setAttribute("aria-pressed", String(state.recruitingOnly));
        els.sortSelect.value = state.sort;
    }

    function countDrawerFilters() {
        let count = 0;
        if (state.orgId) count += 1;
        if (state.orgType !== "ALL") count += 1;
        if (state.track !== "ALL") count += 1;
        return count;
    }

    function hasAnyFilter() {
        return Boolean(
            state.keyword ||
            state.orgId ||
            state.orgType !== "ALL" ||
            state.track !== "ALL" ||
            state.families.size > 0 ||
            state.recruitingOnly
        );
    }

    function populateOrgSelect() {
        const orgs = (state.meta && state.meta.organizations) || [];
        const activeOrgs = orgs
            .filter(o => o.hasPostings)
            .sort((a, b) => a.name.localeCompare(b.name, "ko"));

        const frag = document.createDocumentFragment();
        const defaultOpt = document.createElement("option");
        defaultOpt.value = "";
        defaultOpt.textContent = "전체 기업·기관";
        frag.appendChild(defaultOpt);

        activeOrgs.forEach(o => {
            const opt = document.createElement("option");
            opt.value = String(o.id);
            opt.textContent = o.name;
            frag.appendChild(opt);
        });
        els.orgSelect.replaceChildren(frag);
        els.orgSelect.value = state.orgId;
    }

    function renderFilterControls() {
        const drawerCount = countDrawerFilters();
        els.activeFilterCount.textContent = String(drawerCount);
        els.activeFilterCount.dataset.empty = String(drawerCount === 0);
        els.filterToggleBtn.classList.toggle("has-filters", drawerCount > 0);

        const allFamilies = (state.meta && state.meta.jobFamilies) || [];
        const familyCounts = new Map();
        state.items.forEach(item => {
            (item.jobFamilyCodes || []).forEach(c => familyCounts.set(c, (familyCounts.get(c) || 0) + 1));
        });

        // Quick 1-line strip: "전체" + top active families (max 7)
        const quickList = allFamilies
            .filter(f => (familyCounts.get(f.code) || 0) > 0)
            .slice(0, 7);

        const quickFrag = document.createDocumentFragment();
        const allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.className = `chip${state.families.size === 0 ? " is-active" : ""}`;
        allBtn.textContent = "전체";
        allBtn.addEventListener("click", () => {
            state.families.clear();
            renderFilterControls();
            applyFiltersAndRender();
        });
        quickFrag.appendChild(allBtn);

        quickList.forEach(fam => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `chip${state.families.has(fam.code) ? " is-active" : ""}`;
            btn.textContent = fam.name;
            btn.addEventListener("click", () => {
                if (state.families.has(fam.code)) state.families.delete(fam.code);
                else state.families.add(fam.code);
                renderFilterControls();
                applyFiltersAndRender();
            });
            quickFrag.appendChild(btn);
        });
        els.quickFamilyChips.replaceChildren(quickFrag);

        // Drawer: Org Types
        const orgLabels = (state.meta && state.meta.labels && state.meta.labels.orgTypes) || {};
        const orgTypes = ["ALL", "PUBLIC", "FINANCE", "LARGE_CORP", "MID_SIZED", "STARTUP_IT", "HOSPITAL_RESEARCH", "FOREIGN"];
        els.orgTypeChips.replaceChildren(...orgTypes.map(code => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `chip${state.orgType === code ? " is-active" : ""}`;
            btn.textContent = code === "ALL" ? "전체" : (orgLabels[code] || code);
            btn.addEventListener("click", () => {
                state.orgType = code;
                renderFilterControls();
                applyFiltersAndRender();
            });
            return btn;
        }));

        // Drawer: Tracks
        els.trackChips.replaceChildren(...TRACK_OPTIONS.map(opt => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `chip${state.track === opt.code ? " is-active" : ""}`;
            btn.textContent = opt.label;
            btn.addEventListener("click", () => {
                state.track = opt.code;
                renderFilterControls();
                applyFiltersAndRender();
            });
            return btn;
        }));

        // Drawer: All 16 Families
        els.allFamilyChips.replaceChildren(...allFamilies.map(fam => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `chip${state.families.has(fam.code) ? " is-active" : ""}`;
            btn.textContent = fam.name;
            btn.addEventListener("click", () => {
                if (state.families.has(fam.code)) state.families.delete(fam.code);
                else state.families.add(fam.code);
                renderFilterControls();
                applyFiltersAndRender();
            });
            return btn;
        }));
    }

    function matchesTrack(item, trackCode) {
        if (trackCode === "ALL") return true;
        if (trackCode === "CAREER:ENTRY") return (item.careerLevels || []).includes("ENTRY");
        if (trackCode === "CAREER:EXPERIENCED") return (item.careerLevels || []).includes("EXPERIENCED");
        if (trackCode === "EMP:INTERN") return (item.employmentTypes || []).some(t => t.startsWith("INTERN"));
        if (trackCode === "EDU:BACHELOR") return (item.educationLevels || []).includes("BACHELOR");
        if (trackCode === "EDU:HIGH_SCHOOL") return (item.educationLevels || []).includes("HIGH_SCHOOL");
        if (trackCode === "SPECIAL:VETERAN_DISABILITY") {
            return (item.specialTracks || []).some(t => t === "VETERAN" || t === "DISABILITY");
        }
        return true;
    }

    function filterAndSortItems() {
        const kw = state.keyword.trim().toLowerCase();
        const filtered = state.items.filter(item => {
            if (state.orgId && String(item.organizationId) !== String(state.orgId)) return false;
            if (state.orgType !== "ALL" && item.orgType !== state.orgType) return false;
            if (!matchesTrack(item, state.track)) return false;
            if (state.families.size > 0) {
                const matchFam = (item.jobFamilyCodes || []).some(c => state.families.has(c));
                if (!matchFam) return false;
            }
            if (state.recruitingOnly && !store.computePostingStatus(item).isRecruiting) return false;
            if (kw) {
                const hay = [item.organizationName, item.title, ...(item.roleNames || [])].join(" ").toLowerCase();
                if (!hay.includes(kw)) return false;
            }
            return true;
        });

        const sorted = [...filtered];
        if (state.sort === "DEADLINE") {
            sorted.sort((a, b) => {
                const sa = store.computePostingStatus(a);
                const sb = store.computePostingStatus(b);
                const pa = sa.state === "OPEN" ? 0 : sa.state === "UPCOMING" ? 1 : 2;
                const pb = sb.state === "OPEN" ? 0 : sb.state === "UPCOMING" ? 1 : 2;
                if (pa !== pb) return pa - pb;
                return (a.applicationEndDate || "9999-12-31").localeCompare(b.applicationEndDate || "9999-12-31");
            });
        } else if (state.sort === "RECRUITMENT_COUNT") {
            sorted.sort((a, b) => (b.totalRecruitmentCount || 0) - (a.totalRecruitmentCount || 0));
        } else if (state.sort === "REAL_STARTING_SALARY") {
            sorted.sort((a, b) => (b.realStartingSalary || 0) - (a.realStartingSalary || 0));
        } else {
            sorted.sort((a, b) => {
                const da = a.applicationStartDate || a.publishedDate || "0000-00-00";
                const db = b.applicationStartDate || b.publishedDate || "0000-00-00";
                if (da !== db) return db.localeCompare(da);
                return b.id - a.id;
            });
        }
        return sorted;
    }

    function shortMd(isoDate) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || "");
        if (!match) return "";
        return `${match[2]}.${match[3]}`;
    }

    function renderJobRow(item) {
        const status = store.computePostingStatus(item);
        const saved = store.isInBasket(item.id);
        const orgDisplay = store.cleanOrgName(item.organizationName);
        const cycleLabel = store.extractCycleBadge(item);
        const trackSummary = store.shortTrackSummary(item);

        const dateText = item.applicationStartDate || item.applicationEndDate
            ? `접수 ${shortMd(item.applicationStartDate)} ~ ${shortMd(item.applicationEndDate || item.applicationStartDate)}`
            : "접수 일정 미정";

        return `
            <article class="job-card${status.state === "CLOSED" ? " is-closed-card" : ""}">
                <div class="job-card-top">
                    <div class="job-card-badges">
                        <span class="status-tag ${status.badgeClass}">${store.escapeHtml(status.label)}</span>
                        <span class="cycle-tag">${store.escapeHtml(cycleLabel)}</span>
                    </div>
                    <button class="bookmark-btn" type="button" data-bookmark-id="${item.id}"
                            aria-pressed="${saved}" aria-label="${saved ? "일정함에서 빼기" : "일정함에 담기"}"
                            title="${saved ? "일정함에서 빼기" : "일정함에 담기"}">
                        <svg width="15" height="15" viewBox="0 0 20 20" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                            <path d="M5 3.5h10a1 1 0 0 1 1 1v12.2l-6-3.4-6 3.4V4.5a1 1 0 0 1 1-1z" stroke-linejoin="round"/>
                        </svg>
                    </button>
                </div>
                <a class="job-card-link" href="./detail.html?id=${encodeURIComponent(item.id)}">
                    <h3 class="job-card-org-title">${store.escapeHtml(orgDisplay)}</h3>
                    <p class="job-card-sub">${store.escapeHtml(trackSummary)}</p>
                    <span class="job-card-date">${store.escapeHtml(dateText)}</span>
                </a>
            </article>
        `;
    }

    function applyFiltersAndRender() {
        syncUrlParams();
        const filtered = filterAndSortItems();
        els.resetFiltersBtn.hidden = !hasAnyFilter();
        els.resultSummary.innerHTML = `<strong>${new Intl.NumberFormat("ko-KR").format(filtered.length)}</strong>개 공고`;

        if (filtered.length === 0) {
            els.jobList.innerHTML = `
                <div class="state-box">
                    <strong>조건에 맞는 공고가 없습니다.</strong>
                    <p>검색어나 필터를 초기화하거나 상단 '공고 제보'로 원하시는 공고를 남겨주세요.</p>
                    <button id="empty-reset-btn" class="btn btn-secondary btn-sm" type="button">전체 공고 보기</button>
                </div>`;
            document.querySelector("#empty-reset-btn").addEventListener("click", resetAllFilters);
            return;
        }

        els.jobList.innerHTML = filtered.map(renderJobRow).join("");
    }

    function resetAllFilters() {
        state.keyword = "";
        state.orgId = "";
        state.orgType = "ALL";
        state.track = "ALL";
        state.families.clear();
        state.recruitingOnly = false;
        state.sort = "LATEST";
        els.keywordInput.value = "";
        els.keywordClear.hidden = true;
        els.orgSelect.value = "";
        els.recruitingBtn.setAttribute("aria-pressed", "false");
        els.sortSelect.value = "LATEST";
        renderFilterControls();
        applyFiltersAndRender();
    }

    /* ---------------- Basket Modal ---------------- */

    function renderBasketDialog() {
        const ids = store.getBasketIds();
        const savedItems = ids
            .map(id => state.items.find(item => item.id === id))
            .filter(Boolean);
        const totalEvents = savedItems.reduce(
            (sum, item) => sum + (item.events || []).filter(e => e.startDate).length,
            0
        );

        els.basketFeedback.textContent = "";
        els.basketFeedback.className = "action-feedback";

        if (savedItems.length === 0) {
            els.basketSummaryText.textContent = "공고 오른쪽 북마크 아이콘을 눌러 관심 공고를 담아보세요.";
            els.basketList.innerHTML = '<div style="padding:24px 0;text-align:center;color:var(--ink-muted);font-size:0.86rem;">담긴 공고가 없습니다.</div>';
            els.basketGoogleBtn.disabled = true;
            els.basketIcsBtn.disabled = true;
            els.basketClearBtn.disabled = true;
            return;
        }

        els.basketSummaryText.textContent = `${savedItems.length}개 공고 · 일정 ${totalEvents}개`;
        els.basketGoogleBtn.disabled = false;
        els.basketIcsBtn.disabled = totalEvents === 0;
        els.basketClearBtn.disabled = false;

        els.basketList.replaceChildren(...savedItems.map(item => {
            const row = document.createElement("div");
            row.className = "basket-item";
            const evCount = (item.events || []).filter(e => e.startDate).length;
            row.innerHTML = `
                <div class="basket-item-info">
                    <strong>${store.escapeHtml(store.cleanOrgName(item.organizationName))} · ${store.escapeHtml(store.extractCycleBadge(item))}</strong>
                    <span>전형 일정 ${evCount}개</span>
                </div>
                <button class="btn btn-ghost btn-sm" type="button" data-remove-basket="${item.id}">빼기</button>
            `;
            row.querySelector("[data-remove-basket]").addEventListener("click", () => {
                store.toggleBasket(item.id);
                renderBasketDialog();
                applyFiltersAndRender();
            });
            return row;
        }));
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

    els.filterToggleBtn.addEventListener("click", () => {
        const open = els.filterDrawer.hidden;
        els.filterDrawer.hidden = !open;
        els.filterToggleBtn.setAttribute("aria-expanded", String(open));
    });

    els.recruitingBtn.addEventListener("click", () => {
        state.recruitingOnly = !state.recruitingOnly;
        els.recruitingBtn.setAttribute("aria-pressed", String(state.recruitingOnly));
        applyFiltersAndRender();
    });

    els.orgSelect.addEventListener("change", () => {
        state.orgId = els.orgSelect.value;
        renderFilterControls();
        applyFiltersAndRender();
    });

    els.sortSelect.addEventListener("change", () => {
        state.sort = els.sortSelect.value;
        applyFiltersAndRender();
    });

    els.resetFiltersBtn.addEventListener("click", resetAllFilters);

    els.jobList.addEventListener("click", event => {
        const btn = event.target.closest("[data-bookmark-id]");
        if (!btn) return;
        const id = Number(btn.dataset.bookmarkId);
        const added = store.toggleBasket(id);
        btn.setAttribute("aria-pressed", String(added));
        const svg = btn.querySelector("svg");
        if (svg) svg.setAttribute("fill", added ? "currentColor" : "none");
        store.showToast(added ? "내 일정함에 담았습니다." : "일정함에서 뺐습니다.");
    });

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

    // Basket modal
    document.querySelector("#open-basket-btn").addEventListener("click", () => {
        renderBasketDialog();
        els.basketDialog.showModal();
    });
    document.querySelector("#basket-close").addEventListener("click", () => els.basketDialog.close());
    els.basketDialog.addEventListener("click", event => {
        if (event.target === els.basketDialog) els.basketDialog.close();
    });

    document.querySelectorAll("[data-basket-mode]").forEach(btn => {
        btn.addEventListener("click", () => {
            state.basketMode = btn.dataset.basketMode;
            document.querySelectorAll("[data-basket-mode]").forEach(el => {
                el.setAttribute("aria-pressed", String(el === btn));
            });
        });
    });

    els.basketIcsBtn.addEventListener("click", () => {
        const bundles = store.getBasketIds()
            .map(id => state.items.find(item => item.id === id))
            .filter(Boolean)
            .map(item => ({ posting: item, events: item.events || [] }));
        try {
            const count = cal.downloadIcs(bundles, "apply-helper-일정모음.ics", {
                rangeMode: state.basketMode,
                includeAlarm: true
            });
            els.basketFeedback.className = "action-feedback";
            els.basketFeedback.textContent = `${bundles.length}개 공고, ${count}건의 일정을 캘린더 파일로 저장했어요. 파일을 열면 바로 추가돼요.`;
        } catch (error) {
            els.basketFeedback.className = "action-feedback is-error";
            els.basketFeedback.textContent = error.message;
        }
    });

    els.basketGoogleBtn.addEventListener("click", async () => {
        const savedItems = store.getBasketIds()
            .map(id => state.items.find(item => item.id === id))
            .filter(Boolean);
        if (savedItems.length === 0) return;

        els.basketGoogleBtn.disabled = true;
        els.basketFeedback.className = "action-feedback is-info";
        els.basketFeedback.textContent = "Google 캘린더에 등록하는 중...";
        try {
            let regTotal = 0;
            let dupTotal = 0;
            for (const item of savedItems) {
                const res = await cal.registerGoogleEvents(item, item.events || [], {
                    rangeMode: state.basketMode,
                    includeAlarm: true
                });
                regTotal += res.registeredCount;
                dupTotal += res.alreadyRegisteredCount;
            }
            updateGoogleHeaderUi();
            els.basketFeedback.className = "action-feedback";
            els.basketFeedback.textContent = `${regTotal}건 등록 완료${dupTotal > 0 ? ` (기존 ${dupTotal}건 제외)` : ""}`;
        } catch (error) {
            els.basketFeedback.className = "action-feedback is-error";
            els.basketFeedback.textContent = error.message;
        } finally {
            els.basketGoogleBtn.disabled = false;
        }
    });

    els.basketClearBtn.addEventListener("click", () => {
        store.setBasketIds([]);
        renderBasketDialog();
        applyFiltersAndRender();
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
                note: els.reportNote.value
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

    window.addEventListener("basket:change", updateBasketBadge);

    async function init() {
        updateGoogleHeaderUi();
        updateBasketBadge();
        restoreFromUrl();
        try {
            const [meta, catalog] = await Promise.all([store.getMeta(), store.getCatalog()]);
            state.meta = meta;
            state.items = catalog.items || [];
            populateOrgSelect();
            renderFilterControls();
            applyFiltersAndRender();
        } catch (error) {
            els.resultSummary.textContent = "불러오기 실패";
            els.jobList.innerHTML = `<div class="state-box"><strong>공고를 불러오지 못했습니다.</strong><p>${store.escapeHtml(error.message)}</p></div>`;
        }
    }

    init();
})();
