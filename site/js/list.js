(function () {
    "use strict";

    const store = window.ApplyHelperStore;
    const cal = window.ApplyHelperCalendar;

    const els = {
        keywordInput: document.querySelector("#keyword-input"),
        keywordClear: document.querySelector("#keyword-clear"),
        orgPicker: document.querySelector("#org-picker"),
        orgTrigger: document.querySelector("#org-trigger"),
        orgValue: document.querySelector("#org-value"),
        orgPopover: document.querySelector("#org-popover"),
        orgSearchInput: document.querySelector("#org-search-input"),
        orgOptions: document.querySelector("#org-options"),
        recruitingOnly: document.querySelector("#recruiting-only"),
        orgTypeChips: document.querySelector("#org-type-chips"),
        trackChips: document.querySelector("#track-chips"),
        familyChips: document.querySelector("#family-chips"),
        resultSummary: document.querySelector("#result-summary"),
        resetFiltersBtn: document.querySelector("#reset-filters-btn"),
        sortSelect: document.querySelector("#sort-select"),
        jobList: document.querySelector("#job-list"),
        dataUpdatedAt: document.querySelector("#data-updated-at"),
        headerGoogleBtn: document.querySelector("#header-google-btn"),
        headerGoogleLabel: document.querySelector("#header-google-label"),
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
        basketList: document.querySelector("#basket-list"),
        basketSummaryText: document.querySelector("#basket-summary-text"),
        basketFeedback: document.querySelector("#basket-feedback"),
        basketCountNav: document.querySelector("#basket-count-nav"),
        basketCountBtn: document.querySelector("#basket-count-btn"),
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
        showAllFamilies: false,
        basketMode: "FULL_RANGE"
    };

    function updateGoogleHeaderUi() {
        const connected = cal.isConnected();
        els.headerGoogleBtn.classList.toggle("is-connected", connected);
        els.headerGoogleLabel.textContent = connected ? "Google 연결됨" : "Google 연결";
    }

    function updateBasketBadges() {
        const count = store.getBasketIds().length;
        els.basketCountNav.textContent = String(count);
        els.basketCountNav.dataset.empty = String(count === 0);
        els.basketCountBtn.textContent = String(count);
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
        els.recruitingOnly.checked = state.recruitingOnly;
        els.sortSelect.value = state.sort;
    }

    function hasActiveFilters() {
        return Boolean(
            state.keyword ||
            state.orgId ||
            state.orgType !== "ALL" ||
            state.track !== "ALL" ||
            state.families.size > 0 ||
            state.recruitingOnly
        );
    }

    function renderOrgPickerOptions(query = "") {
        const orgs = (state.meta && state.meta.organizations) || [];
        const needle = query.trim().toLowerCase();
        // Sort orgs with active postings first
        const sorted = [...orgs].sort((a, b) => {
            if (a.hasPostings !== b.hasPostings) return a.hasPostings ? -1 : 1;
            return a.name.localeCompare(b.name, "ko");
        });
        const filtered = [
            { id: "", name: "전체 기업·기관", hasPostings: true },
            ...sorted
        ].filter(o => !needle || o.name.toLowerCase().includes(needle));

        if (filtered.length === 0) {
            els.orgOptions.innerHTML = '<div style="padding:10px;font-size:0.83rem;color:var(--ink-muted);">일치하는 기업·기관이 없습니다.</div>';
            return;
        }

        els.orgOptions.replaceChildren(...filtered.slice(0, 120).map(opt => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "picker-option";
            btn.setAttribute("role", "option");
            btn.setAttribute("aria-selected", String(String(opt.id) === String(state.orgId)));
            btn.innerHTML = `
                <span>${store.escapeHtml(opt.name)}</span>
                ${opt.id && opt.hasPostings ? '<span class="picker-badge">공고 있음</span>' : ""}
            `;
            btn.addEventListener("click", () => {
                state.orgId = String(opt.id);
                updateOrgTriggerLabel();
                closeOrgPopover();
                applyFiltersAndRender();
            });
            return btn;
        }));
    }

    function updateOrgTriggerLabel() {
        if (!state.orgId) {
            els.orgValue.textContent = "전체 기업·기관";
            return;
        }
        const match = (state.meta.organizations || []).find(o => String(o.id) === String(state.orgId));
        els.orgValue.textContent = match ? match.name : "전체 기업·기관";
    }

    function openOrgPopover() {
        els.orgPopover.hidden = false;
        els.orgPicker.classList.add("is-open");
        els.orgTrigger.setAttribute("aria-expanded", "true");
        els.orgSearchInput.value = "";
        renderOrgPickerOptions("");
        els.orgSearchInput.focus();
    }

    function closeOrgPopover() {
        els.orgPopover.hidden = true;
        els.orgPicker.classList.remove("is-open");
        els.orgTrigger.setAttribute("aria-expanded", "false");
    }

    function renderFilterChips() {
        const orgTypeCounts = new Map();
        state.items.forEach(item => {
            orgTypeCounts.set(item.orgType, (orgTypeCounts.get(item.orgType) || 0) + 1);
        });

        const orgLabels = (state.meta && state.meta.labels && state.meta.labels.orgTypes) || {};
        const orderedOrgTypes = ["PUBLIC", "FINANCE", "LARGE_CORP", "MID_SIZED", "STARTUP_IT", "HOSPITAL_RESEARCH", "FOREIGN"];

        const orgButtons = [
            { code: "ALL", label: "전체", count: state.items.length },
            ...orderedOrgTypes.map(code => ({
                code,
                label: orgLabels[code] || code,
                count: orgTypeCounts.get(code) || 0
            }))
        ];

        els.orgTypeChips.replaceChildren(...orgButtons.map(btnData => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `chip${state.orgType === btnData.code ? " is-active" : ""}`;
            btn.innerHTML = `${store.escapeHtml(btnData.label)}${btnData.count > 0 ? `<span class="chip-count">${btnData.count}</span>` : ""}`;
            btn.addEventListener("click", () => {
                state.orgType = btnData.code;
                renderFilterChips();
                applyFiltersAndRender();
            });
            return btn;
        }));

        els.trackChips.replaceChildren(...TRACK_OPTIONS.map(opt => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `chip${state.track === opt.code ? " is-active" : ""}`;
            btn.textContent = opt.label;
            btn.addEventListener("click", () => {
                state.track = opt.code;
                renderFilterChips();
                applyFiltersAndRender();
            });
            return btn;
        }));

        const familyCounts = new Map();
        state.items.forEach(item => {
            (item.jobFamilyCodes || []).forEach(code => {
                familyCounts.set(code, (familyCounts.get(code) || 0) + 1);
            });
        });

        const allFamilies = (state.meta && state.meta.jobFamilies) || [];
        const visibleFamilies = state.showAllFamilies
            ? allFamilies
            : allFamilies.filter(f => (familyCounts.get(f.code) || 0) > 0 || state.families.has(f.code));

        const frag = document.createDocumentFragment();
        visibleFamilies.forEach(fam => {
            const btn = document.createElement("button");
            btn.type = "button";
            const active = state.families.has(fam.code);
            const cnt = familyCounts.get(fam.code) || 0;
            btn.className = `chip${active ? " is-active" : ""}`;
            btn.innerHTML = `${store.escapeHtml(fam.name)}${cnt > 0 ? `<span class="chip-count">${cnt}</span>` : ""}`;
            btn.addEventListener("click", () => {
                if (state.families.has(fam.code)) state.families.delete(fam.code);
                else state.families.add(fam.code);
                renderFilterChips();
                applyFiltersAndRender();
            });
            frag.appendChild(btn);
        });

        if (allFamilies.length > visibleFamilies.length || state.showAllFamilies) {
            const toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "chip chip-more";
            toggleBtn.textContent = state.showAllFamilies ? "접기" : `전체 ${allFamilies.length}개 직군 보기`;
            toggleBtn.addEventListener("click", () => {
                state.showAllFamilies = !state.showAllFamilies;
                renderFilterChips();
            });
            frag.appendChild(toggleBtn);
        }

        els.familyChips.replaceChildren(frag);
    }

    function matchesTrack(item, trackCode) {
        if (trackCode === "ALL") return true;
        if (trackCode === "CAREER:ENTRY") return (item.careerLevels || []).includes("ENTRY");
        if (trackCode === "CAREER:EXPERIENCED") return (item.careerLevels || []).includes("EXPERIENCED");
        if (trackCode === "EMP:INTERN") {
            return (item.employmentTypes || []).some(t => t.startsWith("INTERN"));
        }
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
                const hasFamily = (item.jobFamilyCodes || []).some(code => state.families.has(code));
                if (!hasFamily) return false;
            }
            if (state.recruitingOnly) {
                const status = store.computePostingStatus(item);
                if (!status.isRecruiting) return false;
            }
            if (kw) {
                const haystack = [
                    item.organizationName,
                    item.title,
                    ...(item.roleNames || [])
                ].join(" ").toLowerCase();
                if (!haystack.includes(kw)) return false;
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
                const da = a.applicationEndDate || "9999-12-31";
                const db = b.applicationEndDate || "9999-12-31";
                return da.localeCompare(db);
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

    function buildMiniScheduleHtml(item) {
        const events = item.events || [];
        if (events.length === 0) {
            return '<div class="schedule-strip"><span class="schedule-chip-label">세부 일정 추후 업데이트</span></div>';
        }
        const keyTypes = ["APPLICATION", "WRITTEN_EXAM", "CODING_TEST", "APTITUDE_TEST", "INTERVIEW", "FINAL_RESULT"];
        const picked = [];
        keyTypes.forEach(type => {
            const found = events.find(e => e.eventType === type && e.startDate);
            if (found && picked.length < 3) picked.push(found);
        });
        if (picked.length === 0) {
            events.slice(0, 3).forEach(e => {
                if (e.startDate) picked.push(e);
            });
        }
        if (picked.length === 0) {
            return '<div class="schedule-strip"><span class="schedule-chip-label">전형 일정 확인 필요</span></div>';
        }

        const labelShort = {
            APPLICATION: "서류",
            WRITTEN_EXAM: "필기",
            CODING_TEST: "코테",
            APTITUDE_TEST: "인적성",
            INTERVIEW: "면접",
            FINAL_RESULT: "최종"
        };

        const chips = picked.map(ev => {
            const label = labelShort[ev.eventType] || cal.shortEventName(ev);
            const dateText = ev.endDate && ev.endDate !== ev.startDate
                ? `${store.compactDate(ev.startDate)}~${store.compactDate(ev.endDate)}`
                : store.compactDate(ev.startDate);
            return `<span class="schedule-chip">
                <span class="schedule-chip-label">${store.escapeHtml(label)}</span>
                <span class="schedule-chip-date">${store.escapeHtml(dateText)}</span>
            </span>`;
        });

        return `<div class="schedule-strip">${chips.join("")}</div>`;
    }

    function renderJobCard(item) {
        const status = store.computePostingStatus(item);
        const saved = store.isInBasket(item.id);
        const orgLabels = (state.meta && state.meta.labels && state.meta.labels.orgTypes) || {};
        const orgTypeLabel = orgLabels[item.orgType] || "";

        const roleTags = (item.topRoles || []).slice(0, 3).map(r => {
            const cnt = r.count != null ? `<strong>${r.count}</strong>` : "";
            return `<span class="meta-tag">${store.escapeHtml(r.name)} ${cnt}</span>`;
        });
        if ((item.totalRoleCount || 0) > 3) {
            roleTags.push(`<span class="meta-tag">+${item.totalRoleCount - 3}개 직무</span>`);
        }

        const manwon = store.formatManwon(item.realStartingSalary);
        if (manwon) {
            roleTags.push(`<span class="meta-tag is-salary tnum">초봉 ${store.escapeHtml(manwon)}</span>`);
        }

        const datedEventCount = (item.events || []).filter(e => e.startDate).length;

        return `
            <article class="job-card" data-id="${item.id}">
                <div class="job-card-top">
                    <div class="org-meta">
                        <span class="org-name">${store.escapeHtml(item.organizationName)}</span>
                        ${orgTypeLabel ? `<span class="org-type-label">${store.escapeHtml(orgTypeLabel)}</span>` : ""}
                    </div>
                    <div class="card-top-right">
                        <span class="status-badge ${status.badgeClass}">${store.escapeHtml(status.label)}</span>
                        <button class="bookmark-btn" type="button" data-bookmark-id="${item.id}"
                                aria-pressed="${saved}" aria-label="${saved ? "내 일정함에서 빼기" : "내 일정함에 담기"}"
                                title="${saved ? "내 일정함에서 빼기" : "내 일정함에 담기"}">
                            <svg width="14" height="14" viewBox="0 0 20 20" fill="${saved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                                <path d="M5 3.5h10a1 1 0 0 1 1 1v12.2l-6-3.4-6 3.4V4.5a1 1 0 0 1 1-1z" stroke-linejoin="round"/>
                            </svg>
                        </button>
                    </div>
                </div>

                <h3 class="job-card-title">
                    <a href="./detail.html?id=${encodeURIComponent(item.id)}">${store.escapeHtml(item.title)}</a>
                </h3>

                <div class="meta-tags">${roleTags.join("")}</div>

                ${buildMiniScheduleHtml(item)}

                <div class="job-card-footer">
                    <div class="footer-left-actions">
                        <button class="btn btn-subtle btn-sm" type="button" data-quick-ics="${item.id}" ${datedEventCount === 0 ? "disabled" : ""}>
                            .ics 바로 받기 (${datedEventCount})
                        </button>
                    </div>
                    <a class="card-detail-link" href="./detail.html?id=${encodeURIComponent(item.id)}">
                        상세 · 캘린더 <span aria-hidden="true">→</span>
                    </a>
                </div>
            </article>
        `;
    }

    function applyFiltersAndRender() {
        syncUrlParams();
        const filtered = filterAndSortItems();
        els.resetFiltersBtn.hidden = !hasActiveFilters();
        els.resultSummary.innerHTML = `총 <strong>${new Intl.NumberFormat("ko-KR").format(filtered.length)}</strong>개의 공고`;

        if (filtered.length === 0) {
            els.jobList.innerHTML = `
                <div class="state-box">
                    <strong>조건에 맞는 채용 공고가 없습니다.</strong>
                    <p>검색어나 필터 조건을 넓히거나, 찾으시는 공고가 없다면 상단 '공고 제보'로 링크를 남겨주세요.</p>
                    <button id="empty-reset-btn" class="btn btn-secondary btn-sm" type="button">전체 공고 보기</button>
                </div>`;
            document.querySelector("#empty-reset-btn").addEventListener("click", resetAllFilters);
            return;
        }

        els.jobList.innerHTML = filtered.map(renderJobCard).join("");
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
        els.recruitingOnly.checked = false;
        els.sortSelect.value = "LATEST";
        updateOrgTriggerLabel();
        renderFilterChips();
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
            els.basketSummaryText.textContent = "공고 카드의 북마크 아이콘을 눌러 관심 공고를 담아보세요.";
            els.basketList.innerHTML = '<div style="padding:20px;text-align:center;color:var(--ink-muted);font-size:0.86rem;">아직 담긴 공고가 없습니다.</div>';
            els.basketGoogleBtn.disabled = true;
            els.basketIcsBtn.disabled = true;
            els.basketClearBtn.disabled = true;
            return;
        }

        els.basketSummaryText.textContent = `${savedItems.length}개 공고 · 확정 일정 ${totalEvents}개를 한 번에 등록할 수 있습니다.`;
        els.basketGoogleBtn.disabled = false;
        els.basketIcsBtn.disabled = totalEvents === 0;
        els.basketClearBtn.disabled = false;

        els.basketList.replaceChildren(...savedItems.map(item => {
            const row = document.createElement("div");
            row.className = "basket-item";
            const evCount = (item.events || []).filter(e => e.startDate).length;
            row.innerHTML = `
                <div class="basket-item-info">
                    <strong>${store.escapeHtml(item.organizationName)} · ${store.escapeHtml(item.title)}</strong>
                    <span>일정 ${evCount}건</span>
                </div>
                <button class="btn btn-subtle btn-sm" type="button" data-remove-basket="${item.id}">빼기</button>
            `;
            row.querySelector("[data-remove-basket]").addEventListener("click", () => {
                store.toggleBasket(item.id);
                renderBasketDialog();
                applyFiltersAndRender();
            });
            return row;
        }));
    }

    function openBasketModal() {
        renderBasketDialog();
        els.basketDialog.showModal();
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

    els.orgTrigger.addEventListener("click", () => {
        if (els.orgPopover.hidden) openOrgPopover();
        else closeOrgPopover();
    });

    els.orgSearchInput.addEventListener("input", () => {
        renderOrgPickerOptions(els.orgSearchInput.value);
    });

    document.addEventListener("click", event => {
        if (!els.orgPopover.hidden && !els.orgPicker.contains(event.target)) {
            closeOrgPopover();
        }
    });

    els.recruitingOnly.addEventListener("change", () => {
        state.recruitingOnly = els.recruitingOnly.checked;
        applyFiltersAndRender();
    });

    els.sortSelect.addEventListener("change", () => {
        state.sort = els.sortSelect.value;
        applyFiltersAndRender();
    });

    els.resetFiltersBtn.addEventListener("click", resetAllFilters);

    els.jobList.addEventListener("click", event => {
        const bookmarkBtn = event.target.closest("[data-bookmark-id]");
        if (bookmarkBtn) {
            const id = Number(bookmarkBtn.dataset.bookmarkId);
            const added = store.toggleBasket(id);
            bookmarkBtn.setAttribute("aria-pressed", String(added));
            const svg = bookmarkBtn.querySelector("svg");
            if (svg) svg.setAttribute("fill", added ? "currentColor" : "none");
            store.showToast(added ? "내 일정함에 담았습니다." : "내 일정함에서 뺐습니다.");
            return;
        }

        const icsBtn = event.target.closest("[data-quick-ics]");
        if (icsBtn) {
            const id = Number(icsBtn.dataset.quickIcs);
            const item = state.items.find(p => p.id === id);
            if (!item) return;
            try {
                const count = cal.downloadIcs(
                    [{ posting: item, events: item.events || [] }],
                    `${item.organizationName}_채용일정.ics`,
                    { rangeMode: "FULL_RANGE", includeAlarm: true }
                );
                store.showToast(`${item.organizationName} 일정 ${count}건을 .ics로 저장했습니다.`);
            } catch (error) {
                store.showToast(error.message);
            }
        }
    });

    // Header Google Connect / Disconnect
    els.headerGoogleBtn.addEventListener("click", async () => {
        if (cal.isConnected()) {
            if (!window.confirm("Google Calendar 연결을 해제할까요?")) return;
            await cal.disconnectGoogle();
            updateGoogleHeaderUi();
            store.showToast("Google 연결을 해제했습니다.");
            return;
        }
        try {
            await cal.connectGoogle();
            updateGoogleHeaderUi();
            store.showToast("Google Calendar가 연결되었습니다.");
        } catch (error) {
            store.showToast(error.message);
        }
    });

    // Basket triggers
    document.querySelector("#open-basket-nav").addEventListener("click", openBasketModal);
    document.querySelector("#open-basket-mobile").addEventListener("click", openBasketModal);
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
        const ids = store.getBasketIds();
        const bundles = ids
            .map(id => state.items.find(item => item.id === id))
            .filter(Boolean)
            .map(item => ({ posting: item, events: item.events || [] }));
        try {
            const count = cal.downloadIcs(bundles, "apply-helper-내일정함.ics", {
                rangeMode: state.basketMode,
                includeAlarm: true
            });
            els.basketFeedback.className = "action-feedback";
            els.basketFeedback.textContent = `${bundles.length}개 공고, 총 ${count}건의 일정을 .ics 파일로 저장했습니다.`;
        } catch (error) {
            els.basketFeedback.className = "action-feedback is-error";
            els.basketFeedback.textContent = error.message;
        }
    });

    els.basketGoogleBtn.addEventListener("click", async () => {
        const ids = store.getBasketIds();
        const savedItems = ids
            .map(id => state.items.find(item => item.id === id))
            .filter(Boolean);
        if (savedItems.length === 0) return;

        els.basketGoogleBtn.disabled = true;
        els.basketFeedback.className = "action-feedback is-info";
        els.basketFeedback.textContent = "Google 캘린더에 일괄 등록하는 중입니다...";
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
            els.basketFeedback.textContent = `완료: ${regTotal}건 새로 등록됨 (기존 등록 ${dupTotal}건 제외)`;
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

    // Report Modal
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
        els.reportStatus.textContent = "제보를 저장하는 중입니다...";
        try {
            const result = await store.submitReport({
                sourceUrl: els.reportUrl.value,
                organizationName: els.reportOrg.value,
                note: els.reportNote.value
            });
            els.reportForm.reset();
            els.reportStatus.className = "action-feedback";
            els.reportStatus.textContent = result.message;
        } catch (error) {
            els.reportStatus.className = "action-feedback is-error";
            els.reportStatus.textContent = error.message;
        } finally {
            els.reportSubmit.disabled = false;
        }
    });

    window.addEventListener("basket:change", updateBasketBadges);

    async function init() {
        updateGoogleHeaderUi();
        updateBasketBadges();
        restoreFromUrl();

        try {
            const [meta, catalog] = await Promise.all([store.getMeta(), store.getCatalog()]);
            state.meta = meta;
            state.items = catalog.items || [];

            if (catalog.generatedAt) {
                const updatedDate = catalog.generatedAt.slice(0, 10);
                els.dataUpdatedAt.textContent = `데이터 기준 ${updatedDate}`;
            }

            updateOrgTriggerLabel();
            renderFilterChips();
            applyFiltersAndRender();
        } catch (error) {
            els.resultSummary.textContent = "공고를 불러오지 못했습니다.";
            els.jobList.innerHTML = `
                <div class="state-box">
                    <strong>데이터를 불러오지 못했습니다.</strong>
                    <p>${store.escapeHtml(error.message)}</p>
                </div>`;
        }
    }

    init();
})();
