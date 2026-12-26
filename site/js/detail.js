(function () {
    "use strict";

    const store = window.ApplyHelperStore;
    const cal = window.ApplyHelperCalendar;

    const params = new URLSearchParams(window.location.search);
    const postingId = Number(params.get("id"));

    const els = {
        loading: document.querySelector("#detail-loading"),
        error: document.querySelector("#detail-error"),
        content: document.querySelector("#detail-content"),
        header: document.querySelector("#detail-header"),
        eventList: document.querySelector("#event-list"),
        toggleAllEvents: document.querySelector("#toggle-all-events"),
        rolesPanel: document.querySelector("#roles-panel"),
        rolesSub: document.querySelector("#roles-sub"),
        rolesGrid: document.querySelector("#roles-grid"),
        statisticsWrap: document.querySelector("#statistics-wrap"),
        salaryYear: document.querySelector("#salary-year"),
        salaryContent: document.querySelector("#salary-content"),
        selectedEventSummary: document.querySelector("#selected-event-summary"),
        rangeModeHint: document.querySelector("#range-mode-hint"),
        includeAlarm: document.querySelector("#include-alarm"),
        googleRegisterBtn: document.querySelector("#google-register-btn"),
        googleRegisterLabel: document.querySelector("#google-register-label"),
        downloadIcsBtn: document.querySelector("#download-ics-btn"),
        calendarFeedback: document.querySelector("#calendar-feedback"),
        googleConnectedTools: document.querySelector("#google-connected-tools"),
        googleDeleteBtn: document.querySelector("#google-delete-btn"),
        googleDisconnectBtn: document.querySelector("#google-disconnect-btn"),
        headerGoogleBtn: document.querySelector("#header-google-btn"),
        headerGoogleLabel: document.querySelector("#header-google-label")
    };

    let meta = null;
    let posting = null;
    let rangeMode = "FULL_RANGE";
    const selectedEventIds = new Set();

    function setFeedback(message, tone = "success") {
        els.calendarFeedback.textContent = message;
        els.calendarFeedback.className = "action-feedback";
        if (tone === "error") els.calendarFeedback.classList.add("is-error");
        if (tone === "info") els.calendarFeedback.classList.add("is-info");
    }

    function updateGoogleUi() {
        const connected = cal.isConnected();
        els.headerGoogleBtn.classList.toggle("is-connected", connected);
        els.headerGoogleLabel.textContent = connected ? "Google 연결됨" : "Google 연결";
        els.googleConnectedTools.hidden = !connected;
        els.googleRegisterLabel.textContent = connected
            ? "선택 일정 Google 캘린더에 등록"
            : "Google 연결 후 일괄 등록";
    }

    function getSelectedEvents() {
        if (!posting) return [];
        return (posting.recruitmentEvents || []).filter(e => e.startDate && selectedEventIds.has(e.id));
    }

    function updateSelectionSummary() {
        const datedEvents = (posting.recruitmentEvents || []).filter(e => e.startDate);
        const selected = getSelectedEvents();
        const expandedCount = cal.expandCalendarEntries(posting, selected, rangeMode).length;

        if (datedEvents.length === 0) {
            els.selectedEventSummary.textContent = "확정된 날짜 일정이 아직 없습니다.";
            els.googleRegisterBtn.disabled = true;
            els.downloadIcsBtn.disabled = true;
            els.toggleAllEvents.hidden = true;
            return;
        }

        els.selectedEventSummary.textContent = `확정 일정 ${datedEvents.length}개 중 ${selected.length}개 선택 (캘린더 항목 ${expandedCount}건)`;
        const disabled = selected.length === 0;
        els.googleRegisterBtn.disabled = disabled;
        els.downloadIcsBtn.disabled = disabled;
        els.toggleAllEvents.textContent = selected.length === datedEvents.length ? "전체 해제" : "전체 선택";
    }

    function renderHeader() {
        const labels = (meta && meta.labels) || {};
        const orgTypeLabel = (labels.orgTypes && labels.orgTypes[posting.orgType]) || "";
        const appEvent = (posting.recruitmentEvents || []).find(e => e.eventType === "APPLICATION");
        const status = store.computePostingStatus({
            applicationStartDate: appEvent && appEvent.startDate,
            applicationEndDate: appEvent && (appEvent.endDate || appEvent.startDate)
        });

        const trackBadges = [
            ...(posting.careerLevels || []).map(c => labels.careerLevels && labels.careerLevels[c]),
            ...(posting.employmentTypes || []).map(c => labels.employmentTypes && labels.employmentTypes[c]),
            ...(posting.educationLevels || []).filter(c => c !== "ANY").map(c => labels.educationLevels && labels.educationLevels[c]),
            ...(posting.specialTracks || []).filter(c => c !== "GENERAL").map(c => labels.specialTracks && labels.specialTracks[c])
        ].filter(Boolean);

        const saved = store.isInBasket(posting.id);
        const safeLink = store.safeHttpUrl(posting.linkUrl);

        els.header.innerHTML = `
            <div class="detail-header-main">
                <div class="org-meta">
                    <span class="org-name">${store.escapeHtml(posting.organizationName)}</span>
                    ${orgTypeLabel ? `<span class="org-type-label">${store.escapeHtml(orgTypeLabel)}</span>` : ""}
                    <span class="status-badge ${status.badgeClass}">${store.escapeHtml(status.label)}</span>
                </div>
                <h1>${store.escapeHtml(posting.title)}</h1>
                <div class="meta-tags">
                    ${trackBadges.map(label => `<span class="meta-tag">${store.escapeHtml(label)}</span>`).join("")}
                    ${posting.totalRecruitmentCount ? `<span class="meta-tag">총 모집 <strong>${new Intl.NumberFormat("ko-KR").format(posting.totalRecruitmentCount)}명</strong></span>` : ""}
                </div>
            </div>
            <div class="detail-header-actions">
                <button id="detail-bookmark-btn" class="btn btn-secondary" type="button" aria-pressed="${saved}">
                    ${saved ? "일정함에 담김 ★" : "일정함에 담기"}
                </button>
                ${safeLink ? `<a class="btn btn-primary" href="${store.escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">공고 원문 ↗</a>` : ""}
            </div>
        `;

        document.title = `${posting.organizationName} · ${posting.title} | Apply Helper`;

        document.querySelector("#detail-bookmark-btn").addEventListener("click", event => {
            const btn = event.currentTarget;
            const added = store.toggleBasket(posting.id);
            btn.setAttribute("aria-pressed", String(added));
            btn.textContent = added ? "일정함에 담김 ★" : "일정함에 담기";
            store.showToast(added ? "내 일정함에 담았습니다." : "내 일정함에서 뺐습니다.");
        });
    }

    function formatTime(t) {
        return t ? String(t).slice(0, 5) : "";
    }

    function formatEventPeriod(ev) {
        if (!ev.startDate) {
            return store.escapeHtml(ev.scheduleText || "추후 공지");
        }
        const st = formatTime(ev.startTime);
        const et = formatTime(ev.endTime);
        const startText = `${store.fullKoreanDate(ev.startDate)}${st ? ` ${st}` : ""}`;
        if (!ev.endDate || (ev.endDate === ev.startDate && st === et)) {
            return store.escapeHtml(startText);
        }
        const endText = `${store.fullKoreanDate(ev.endDate)}${et ? ` ${et}` : ""}`;
        return `${store.escapeHtml(startText)} ~ ${store.escapeHtml(endText)}`;
    }

    function renderEvents() {
        const events = posting.recruitmentEvents || [];
        if (events.length === 0) {
            els.eventList.innerHTML = '<li style="color:var(--ink-muted);font-size:0.88rem;">등록된 전형 일정이 없습니다.</li>';
            updateSelectionSummary();
            return;
        }

        events.forEach(ev => {
            if (ev.startDate) selectedEventIds.add(ev.id);
        });

        els.eventList.replaceChildren(...events.map((ev, index) => {
            const li = document.createElement("li");
            const hasDate = Boolean(ev.startDate);
            li.className = `timeline-item${hasDate ? " is-selected" : " is-undated"}`;

            const quickUrl = hasDate ? cal.buildGoogleTemplateUrl(posting, ev) : null;
            const typeLabel = cal.EVENT_TYPE_SHORT[ev.eventType] || "전형";

            li.innerHTML = `
                <input class="timeline-check" type="checkbox" data-event-id="${ev.id}" ${hasDate ? "checked" : "disabled"}
                       aria-label="${store.escapeHtml(ev.stageName || typeLabel)} 선택">
                <div class="timeline-body">
                    <div class="timeline-stage-row">
                        <span class="stage-order">${index + 1}</span>
                        <span class="timeline-stage-name">${store.escapeHtml(ev.stageName || typeLabel)}</span>
                        <span class="stage-type-pill">${store.escapeHtml(typeLabel)}</span>
                    </div>
                    <div class="timeline-dates">${formatEventPeriod(ev)}</div>
                </div>
                ${quickUrl ? `<a class="timeline-quick-add" href="${store.escapeHtml(quickUrl)}" target="_blank" rel="noopener noreferrer">+ 구글</a>` : ""}
            `;

            const checkbox = li.querySelector(".timeline-check");
            checkbox.addEventListener("change", () => {
                if (checkbox.checked) selectedEventIds.add(ev.id);
                else selectedEventIds.delete(ev.id);
                li.classList.toggle("is-selected", checkbox.checked);
                updateSelectionSummary();
            });
            return li;
        }));

        updateSelectionSummary();
    }

    function renderRoles() {
        const roles = posting.jobRoles || [];
        if (roles.length === 0) {
            els.rolesPanel.hidden = true;
            return;
        }
        els.rolesPanel.hidden = false;
        const total = posting.totalRecruitmentCount;
        els.rolesSub.textContent = total
            ? `${roles.length}개 직무 · 합계 ${new Intl.NumberFormat("ko-KR").format(total)}명`
            : `${roles.length}개 직무`;

        els.rolesGrid.innerHTML = roles.map(r => `
            <div class="role-item">
                <div>
                    <strong>${store.escapeHtml(r.name)}</strong>
                    <small>${store.escapeHtml(r.jobFamilyName || "")}</small>
                </div>
                <span class="role-count">${r.recruitmentCount != null ? `${new Intl.NumberFormat("ko-KR").format(r.recruitmentCount)}명` : "미정"}</span>
            </div>
        `).join("");
    }

    function renderSalary() {
        const s = posting.salary;
        if (!s || s.totalStartingSalary == null) {
            els.salaryYear.textContent = "공시 정보 없음";
            els.salaryContent.innerHTML = '<p style="margin:0;color:var(--ink-muted);font-size:0.86rem;">등록된 신입 초봉 공시 정보가 없습니다.</p>';
            return;
        }
        els.salaryYear.textContent = s.salaryBaseYear ? `${s.salaryBaseYear}년 공시 기준` : "공시 기준";

        const rows = [
            ["기본급", s.baseSalary],
            ["고정 수당", s.fixedAllowance],
            ["실적 수당", s.performanceAllowance],
            ["복리후생비", s.welfareBenefit],
            ["성과급", s.performanceBonus],
            ["경영평가 성과급", s.managementEvaluationBonus]
        ].filter(([, val]) => val != null && val > 0);

        els.salaryContent.innerHTML = `
            <div class="salary-kpi-grid">
                <div class="salary-kpi is-emphasis">
                    <span>실질 초봉 (기본+고정)</span>
                    <strong>${store.escapeHtml(store.formatManwon(s.realStartingSalary) || "—")}</strong>
                </div>
                <div class="salary-kpi">
                    <span>전체 합계 (성과급 포함)</span>
                    <strong>${store.escapeHtml(store.formatManwon(s.totalStartingSalary) || "—")}</strong>
                </div>
            </div>
            <dl class="salary-list">
                ${rows.map(([label, val]) => `
                    <div class="salary-row">
                        <dt>${label}</dt>
                        <dd>${store.escapeHtml(store.formatMoney(val))}</dd>
                    </div>
                `).join("")}
            </dl>
        `;
    }

    function numOrDash(val) {
        return val == null ? "—" : new Intl.NumberFormat("ko-KR").format(val);
    }

    function renderStatistics() {
        const stats = posting.stageStatistics || [];
        if (stats.length === 0) {
            els.statisticsWrap.innerHTML = '<p style="margin:0;color:var(--ink-muted);font-size:0.86rem;">공개된 전형 통계가 없습니다.</p>';
            return;
        }

        const grouped = new Map();
        stats.forEach(row => {
            const key = row.stageType || "기타";
            if (!grouped.has(key)) grouped.set(key, new Map());
            grouped.get(key).set(row.stageNumber, row);
        });

        const renderStageCell = st => {
            if (!st) return '<td class="num stage-flow">—</td>';
            return `<td class="num stage-flow">${numOrDash(st.participantCount)}<b>→</b><strong>${numOrDash(st.passedCount)}</strong></td>`;
        };

        const bodyRows = Array.from(grouped, ([jobName, stages]) => {
            const finalStage = stages.get(3);
            const ratio = finalStage && finalStage.applicantCount && finalStage.passedCount
                ? `${new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(finalStage.applicantCount / finalStage.passedCount)} : 1`
                : "—";
            return `<tr>
                <th>${store.escapeHtml(jobName)}</th>
                ${renderStageCell(stages.get(1))}
                ${renderStageCell(stages.get(2))}
                ${renderStageCell(finalStage)}
                <td class="num ratio-cell">${ratio}</td>
            </tr>`;
        }).join("");

        els.statisticsWrap.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>모집 단위</th>
                        <th class="num">1차 (응시→선발)</th>
                        <th class="num">2차 (응시→선발)</th>
                        <th class="num">최종 (응시→선발)</th>
                        <th class="num">최종 경쟁률</th>
                    </tr>
                </thead>
                <tbody>${bodyRows}</tbody>
            </table>
        `;
    }

    /* ---------------- Event Listeners ---------------- */

    els.toggleAllEvents.addEventListener("click", () => {
        const dated = (posting.recruitmentEvents || []).filter(e => e.startDate);
        const shouldSelectAll = selectedEventIds.size < dated.length;
        dated.forEach(e => {
            if (shouldSelectAll) selectedEventIds.add(e.id);
            else selectedEventIds.delete(e.id);
        });
        els.eventList.querySelectorAll(".timeline-check:not(:disabled)").forEach(cb => {
            cb.checked = shouldSelectAll;
            cb.closest(".timeline-item").classList.toggle("is-selected", shouldSelectAll);
        });
        updateSelectionSummary();
    });

    document.querySelectorAll("[data-range-mode]").forEach(btn => {
        btn.addEventListener("click", () => {
            rangeMode = btn.dataset.rangeMode;
            document.querySelectorAll("[data-range-mode]").forEach(el => {
                el.setAttribute("aria-pressed", String(el === btn));
            });
            els.rangeModeHint.textContent = rangeMode === "FULL_RANGE"
                ? "지원 접수·면접처럼 기간이 긴 일정을 캘린더에 연속 막대로 표시합니다."
                : "기간이 긴 일정은 '시작일'과 '마감·종료일' 두 개로 깔끔하게 나눠서 등록합니다.";
            updateSelectionSummary();
        });
    });

    els.downloadIcsBtn.addEventListener("click", () => {
        const selected = getSelectedEvents();
        try {
            const count = cal.downloadIcs(
                [{ posting, events: selected }],
                `${posting.organizationName}_채용일정.ics`,
                { rangeMode, includeAlarm: els.includeAlarm.checked }
            );
            setFeedback(`${count}건의 일정을 .ics 파일로 저장했습니다.`, "success");
            store.showToast(".ics 캘린더 파일이 다운로드되었습니다.");
        } catch (error) {
            setFeedback(error.message, "error");
        }
    });

    els.googleRegisterBtn.addEventListener("click", async () => {
        const selected = getSelectedEvents();
        els.googleRegisterBtn.disabled = true;
        setFeedback("Google 캘린더에 일정을 등록하고 있습니다...", "info");
        try {
            const res = await cal.registerGoogleEvents(posting, selected, {
                rangeMode,
                includeAlarm: els.includeAlarm.checked
            });
            updateGoogleUi();
            setFeedback(
                `${res.registeredCount}건 등록 완료${res.alreadyRegisteredCount > 0 ? ` · 이미 등록된 일정 ${res.alreadyRegisteredCount}건 제외` : ""}`,
                "success"
            );
        } catch (error) {
            setFeedback(error.message, "error");
        } finally {
            updateSelectionSummary();
        }
    });

    els.googleDeleteBtn.addEventListener("click", async () => {
        if (!window.confirm("이 공고에서 Google 캘린더에 등록한 일정을 모두 삭제할까요?")) return;
        els.googleDeleteBtn.disabled = true;
        setFeedback("등록한 일정을 삭제하고 있습니다...", "info");
        try {
            const res = await cal.deleteGooglePostingEvents(posting.id);
            setFeedback(`${res.deletedCount}건의 일정을 Google 캘린더에서 삭제했습니다.`, "success");
        } catch (error) {
            setFeedback(error.message, "error");
        } finally {
            els.googleDeleteBtn.disabled = false;
        }
    });

    async function handleDisconnect() {
        if (!window.confirm("Google Calendar 연결을 해제할까요?")) return;
        await cal.disconnectGoogle();
        updateGoogleUi();
        setFeedback("Google 연결을 해제했습니다.", "info");
    }

    els.googleDisconnectBtn.addEventListener("click", handleDisconnect);
    els.headerGoogleBtn.addEventListener("click", async () => {
        if (cal.isConnected()) {
            await handleDisconnect();
            return;
        }
        try {
            await cal.connectGoogle();
            updateGoogleUi();
            store.showToast("Google Calendar가 연결되었습니다.");
        } catch (error) {
            setFeedback(error.message, "error");
            store.showToast(error.message);
        }
    });

    async function init() {
        updateGoogleUi();
        if (!Number.isInteger(postingId) || postingId <= 0) {
            els.loading.hidden = true;
            els.error.hidden = false;
            els.error.innerHTML = '<strong>올바른 공고 ID가 없습니다.</strong><p>채용 공고 목록에서 다시 선택해 주세요.</p><a class="btn btn-primary btn-sm" href="./">목록으로</a>';
            return;
        }

        try {
            [meta, posting] = await Promise.all([store.getMeta(), store.getPosting(postingId)]);
            renderHeader();
            renderEvents();
            renderRoles();
            renderSalary();
            renderStatistics();
            els.content.hidden = false;
        } catch (error) {
            els.error.hidden = false;
            els.error.innerHTML = `<strong>공고를 불러오지 못했습니다.</strong><p>${store.escapeHtml(error.message)}</p><a class="btn btn-primary btn-sm" href="./">목록으로</a>`;
        } finally {
            els.loading.hidden = true;
        }
    }

    init();
})();
