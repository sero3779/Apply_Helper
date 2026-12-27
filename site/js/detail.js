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
        editEventsBtn: document.querySelector("#edit-events-btn"),
        rolesPanel: document.querySelector("#roles-panel"),
        rolesSub: document.querySelector("#roles-sub"),
        rolesList: document.querySelector("#roles-list"),
        statsPanel: document.querySelector("#stats-panel"),
        statisticsWrap: document.querySelector("#statistics-wrap"),
        salaryPanel: document.querySelector("#salary-panel"),
        salaryYear: document.querySelector("#salary-year"),
        salaryContent: document.querySelector("#salary-content"),
        selectedEventSummary: document.querySelector("#selected-event-summary"),
        includeAlarm: document.querySelector("#include-alarm"),
        googleRegisterBtn: document.querySelector("#google-register-btn"),
        googleRegisterLabel: document.querySelector("#google-register-label"),
        gcalStatusPill: document.querySelector("#gcal-status-pill"),
        downloadIcsBtn: document.querySelector("#download-ics-btn"),
        calendarFeedback: document.querySelector("#calendar-feedback"),
        googleConnectedTools: document.querySelector("#google-connected-tools"),
        googleDeleteBtn: document.querySelector("#google-delete-btn"),
        googleDisconnectBtn: document.querySelector("#google-disconnect-btn"),
        headerGoogleBtn: document.querySelector("#header-google-btn"),
        headerGoogleLabel: document.querySelector("#header-google-label"),
        // Google modal
        googleDialog: document.querySelector("#google-dialog"),
        googleDialogBadge: document.querySelector("#google-dialog-badge"),
        googleDialogTitle: document.querySelector("#google-dialog-title"),
        googleDialogDesc: document.querySelector("#google-dialog-desc"),
        googleDialogFeedback: document.querySelector("#google-dialog-feedback"),
        googleDialogConnect: document.querySelector("#google-dialog-connect"),
        googleDialogDisconnect: document.querySelector("#google-dialog-disconnect")
    };

    let posting = null;
    let rangeMode = "FULL_RANGE";
    let isEditingEvents = false;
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
        els.headerGoogleLabel.textContent = connected ? "연결됨" : "Google 연결";
        els.googleConnectedTools.hidden = !connected;
        if (els.gcalStatusPill) {
            els.gcalStatusPill.textContent = connected ? "연결됨" : "미연결";
            els.gcalStatusPill.classList.toggle("is-connected", connected);
        }
        els.googleRegisterLabel.textContent = connected
            ? "캘린더에 한 번에 등록"
            : "Google 캘린더에 등록";
        if (els.googleDialogBadge) {
            els.googleDialogBadge.textContent = connected ? "연결됨" : "미연결";
            els.googleDialogBadge.classList.toggle("is-connected", connected);
            els.googleDialogTitle.textContent = connected ? "Google 캘린더 연결됨" : "Google 캘린더 연결";
            els.googleDialogDesc.textContent = connected
                ? "선택한 전형 일정을 한 번에 내 캘린더에 등록할 수 있습니다."
                : "채용 전형 일정을 클릭 한 번으로 내 캘린더에 등록합니다.";
            els.googleDialogConnect.hidden = connected;
            els.googleDialogDisconnect.hidden = !connected;
        }
    }

    function getSelectedEvents() {
        if (!posting) return [];
        return (posting.recruitmentEvents || []).filter(e => e.startDate && selectedEventIds.has(e.id));
    }

    function updateSelectionSummary() {
        const dated = (posting.recruitmentEvents || []).filter(e => e.startDate);
        const selected = getSelectedEvents();
        const expanded = cal.expandCalendarEntries(posting, selected, rangeMode).length;

        if (dated.length === 0) {
            els.selectedEventSummary.textContent = "확정 일정 없음";
            els.googleRegisterBtn.disabled = true;
            els.downloadIcsBtn.disabled = true;
            els.editEventsBtn.hidden = true;
            return;
        }

        const alarmText = els.includeAlarm.checked ? "하루 전 알림" : "알림 없음";
        els.selectedEventSummary.textContent = `${expanded}건 등록 · ${alarmText}`;
        const disabled = selected.length === 0;
        els.googleRegisterBtn.disabled = disabled;
        els.downloadIcsBtn.disabled = disabled;
        els.editEventsBtn.textContent = isEditingEvents ? "완료" : "일정 선택";
    }

    function renderHeader() {
        const appEvent = (posting.recruitmentEvents || []).find(e => e.eventType === "APPLICATION");
        const status = store.computePostingStatus({
            applicationStartDate: appEvent && appEvent.startDate,
            applicationEndDate: appEvent && (appEvent.endDate || appEvent.startDate)
        });
        const safeLink = store.safeHttpUrl(posting.linkUrl);
        const orgDisplay = store.cleanOrgName(posting.organizationName);

        const trackLabelMap = {
            GENERAL: "일반",
            VETERAN: "보훈",
            DISABILITY: "장애인",
            HIGH_SCHOOL: "고졸",
            REGIONAL: "지역인재",
            TRANSFER: "이전지역"
        };
        const empLabelMap = {
            FULL_TIME: "정규직",
            INTERN_CONVERSION: "채용형 인턴"
        };
        const empChips = (posting.employmentTypes || [])
            .filter(e => empLabelMap[e])
            .map(e => `<span class="detail-meta-chip">${store.escapeHtml(empLabelMap[e])}</span>`);
        const trackChips = (posting.specialTracks || [])
            .filter(t => trackLabelMap[t])
            .map(t => {
                const isSpecial = t === "VETERAN" || t === "DISABILITY" || t === "HIGH_SCHOOL";
                return `<span class="detail-meta-chip${isSpecial ? " is-track-accent" : ""}">${store.escapeHtml(trackLabelMap[t])}</span>`;
            });
        const metaChipsHtml = [...empChips, ...trackChips].join("");

        els.header.innerHTML = `
            <div class="detail-ci-bar">
                ${store.renderOrgLogoHtml(posting.organizationId, posting.organizationName, "is-lg")}
                <span class="status-tag ${status.badgeClass}">${store.escapeHtml(status.label)}</span>
            </div>
            <div class="detail-hero-copy">
                <div class="org-name">${store.escapeHtml(orgDisplay)}</div>
                <h1>${store.escapeHtml(posting.title)}</h1>
            </div>
            <div class="detail-hero-actions">
                ${metaChipsHtml ? `<div class="detail-meta-chips">${metaChipsHtml}</div>` : ""}
                ${safeLink ? `<a class="source-link" href="${store.escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">채용 공고 원문 보기 ↗</a>` : ""}
            </div>
        `;

        document.title = `${orgDisplay} · Apply Helper`;
    }

    function formatTime(t) {
        return t ? String(t).slice(0, 5) : "";
    }

    function formatEventPeriod(ev) {
        if (!ev.startDate) return store.escapeHtml(ev.scheduleText || "추후 공지");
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
            els.eventList.innerHTML = '<li style="padding:16px 0;color:var(--ink-muted);font-size:0.88rem;">등록된 전형 일정이 없습니다.</li>';
            updateSelectionSummary();
            return;
        }

        els.eventList.classList.toggle("is-editing", isEditingEvents);

        els.eventList.replaceChildren(...events.map(ev => {
            const li = document.createElement("li");
            const hasDate = Boolean(ev.startDate);
            const checked = hasDate && selectedEventIds.has(ev.id);
            const accent = store.stageAccent(ev.eventType);
            li.className = `timeline-row${hasDate ? "" : " is-undated"}${!checked && hasDate ? " is-excluded" : ""}`;

            const title = ev.stageName || cal.shortEventName(ev);

            if (isEditingEvents) {
                li.innerHTML = `
                    <input class="timeline-check" type="checkbox" data-event-id="${ev.id}" ${checked ? "checked" : ""} ${hasDate ? "" : "disabled"}
                           aria-label="${store.escapeHtml(title)} 선택">
                    <div class="timeline-info">
                        <span class="timeline-stage">${store.escapeHtml(title)}</span>
                        <span class="timeline-date">${formatEventPeriod(ev)}</span>
                    </div>
                `;
                const cb = li.querySelector(".timeline-check");
                cb.addEventListener("change", () => {
                    if (cb.checked) selectedEventIds.add(ev.id);
                    else selectedEventIds.delete(ev.id);
                    li.classList.toggle("is-excluded", !cb.checked);
                    updateSelectionSummary();
                });
            } else {
                li.innerHTML = `
                    <span class="timeline-dot${checked ? ` is-active ${accent}` : ""}" aria-hidden="true"></span>
                    <div class="timeline-info">
                        <span class="timeline-stage">${store.escapeHtml(title)}</span>
                        <span class="timeline-date">${formatEventPeriod(ev)}</span>
                    </div>
                `;
            }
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
        els.rolesSub.textContent = posting.totalRecruitmentCount
            ? `총 ${new Intl.NumberFormat("ko-KR").format(posting.totalRecruitmentCount)}명`
            : `${roles.length}개 직무`;

        els.rolesList.innerHTML = roles.map(r => `
            <span class="role-pill">
                ${store.escapeHtml(r.name)}
                ${r.recruitmentCount != null ? `<strong>${new Intl.NumberFormat("ko-KR").format(r.recruitmentCount)}명</strong>` : ""}
            </span>
        `).join("");
    }

    function renderSalary() {
        const s = posting.salary;
        if (!s || s.totalStartingSalary == null) {
            els.salaryPanel.hidden = true;
            return;
        }
        els.salaryPanel.hidden = false;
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
            <div class="salary-headline">
                <strong>${store.escapeHtml(store.formatManwon(s.realStartingSalary) || "—")}</strong>
                <span>실질 초봉</span>
            </div>
            <p class="salary-total-line">성과급 포함 ${store.escapeHtml(store.formatManwon(s.totalStartingSalary) || "—")}</p>
            <details class="salary-details">
                <summary>세부 항목</summary>
                <dl class="salary-list">
                    ${rows.map(([label, val]) => `
                        <div class="salary-row">
                            <dt>${label}</dt>
                            <dd>${store.escapeHtml(store.formatMoney(val))}</dd>
                        </div>
                    `).join("")}
                </dl>
            </details>
        `;
    }

    function numOrDash(val) {
        return val == null ? "—" : new Intl.NumberFormat("ko-KR").format(val);
    }

    function renderStatistics() {
        const stats = posting.stageStatistics || [];
        if (stats.length === 0) {
            els.statsPanel.hidden = true;
            return;
        }
        els.statsPanel.hidden = false;

        const grouped = new Map();
        stats.forEach(row => {
            const key = row.stageType || "기타";
            if (!grouped.has(key)) grouped.set(key, new Map());
            grouped.get(key).set(row.stageNumber, row);
        });

        const cell = st => st
            ? `<td class="num stage-flow">${numOrDash(st.participantCount)}<b>→</b><strong>${numOrDash(st.passedCount)}</strong></td>`
            : '<td class="num">—</td>';

        const rows = Array.from(grouped, ([jobName, stages]) => {
            const finalStage = stages.get(3);
            const ratio = finalStage && finalStage.applicantCount && finalStage.passedCount
                ? `${new Intl.NumberFormat("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(finalStage.applicantCount / finalStage.passedCount)} : 1`
                : "—";
            return `<tr>
                <th>${store.escapeHtml(jobName)}</th>
                ${cell(stages.get(1))}
                ${cell(stages.get(2))}
                ${cell(finalStage)}
                <td class="num ratio-cell">${ratio}</td>
            </tr>`;
        }).join("");

        els.statisticsWrap.innerHTML = `
            <table class="data-table">
                <thead>
                    <tr>
                        <th>모집 단위</th>
                        <th class="num">1차</th>
                        <th class="num">2차</th>
                        <th class="num">최종</th>
                        <th class="num">경쟁률</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    /* ---------------- Event Listeners ---------------- */

    els.editEventsBtn.addEventListener("click", () => {
        isEditingEvents = !isEditingEvents;
        renderEvents();
    });

    document.querySelectorAll("[data-range-mode]").forEach(btn => {
        btn.addEventListener("click", () => {
            rangeMode = btn.dataset.rangeMode;
            document.querySelectorAll("[data-range-mode]").forEach(el => {
                el.setAttribute("aria-pressed", String(el === btn));
            });
            updateSelectionSummary();
        });
    });

    els.includeAlarm.addEventListener("change", updateSelectionSummary);

    els.downloadIcsBtn.addEventListener("click", () => {
        try {
            const count = cal.downloadIcs(
                [{ posting, events: getSelectedEvents() }],
                `${posting.organizationName}_채용일정.ics`,
                { rangeMode, includeAlarm: els.includeAlarm.checked }
            );
            setFeedback(`${count}건 저장 완료 · 파일을 열면 캘린더에 바로 추가됩니다.`, "success");
            store.showToast("캘린더 파일이 저장되었습니다.");
        } catch (error) {
            setFeedback(error.message, "error");
        }
    });

    els.googleRegisterBtn.addEventListener("click", async () => {
        els.googleRegisterBtn.disabled = true;
        setFeedback("Google 캘린더에 등록하는 중...", "info");
        try {
            const res = await cal.registerGoogleEvents(posting, getSelectedEvents(), {
                rangeMode,
                includeAlarm: els.includeAlarm.checked
            });
            updateGoogleUi();
            setFeedback(
                `${res.registeredCount}건 등록 완료${res.alreadyRegisteredCount > 0 ? ` (기존 ${res.alreadyRegisteredCount}건 제외)` : ""}`,
                "success"
            );
        } catch (error) {
            setFeedback(error.message, "error");
        } finally {
            updateSelectionSummary();
        }
    });

    els.googleDeleteBtn.addEventListener("click", async () => {
        if (!window.confirm("이 공고에서 등록한 Google 캘린더 일정을 모두 삭제할까요?")) return;
        els.googleDeleteBtn.disabled = true;
        setFeedback("일정을 삭제하는 중...", "info");
        try {
            const res = await cal.deleteGooglePostingEvents(posting.id);
            setFeedback(`${res.deletedCount}건의 일정을 삭제했습니다.`, "success");
        } catch (error) {
            setFeedback(error.message, "error");
        } finally {
            els.googleDeleteBtn.disabled = false;
        }
    });

    async function handleDisconnect() {
        await cal.disconnectGoogle();
        updateGoogleUi();
        setFeedback("Google 연결을 해제했습니다.", "info");
        store.showToast("Google 연결을 해제했습니다.");
    }

    els.googleDisconnectBtn.addEventListener("click", () => {
        if (!window.confirm("Google 연결을 해제할까요?")) return;
        handleDisconnect();
    });

    function openGoogleDialog() {
        updateGoogleUi();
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
            updateGoogleUi();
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
        await handleDisconnect();
        els.googleDialog.close();
    });

    async function init() {
        updateGoogleUi();
        if (!Number.isInteger(postingId) || postingId <= 0) {
            els.loading.hidden = true;
            els.error.hidden = false;
            els.error.innerHTML = '<strong>공고를 찾을 수 없습니다.</strong><p>목록에서 다시 선택해 주세요.</p><a class="btn btn-primary btn-sm" href="./">목록으로</a>';
            return;
        }

        try {
            const [loadedPosting] = await Promise.all([
                store.getPosting(postingId),
                store.getLogoManifest()
            ]);
            posting = loadedPosting;
            (posting.recruitmentEvents || []).forEach(ev => {
                if (ev.startDate) selectedEventIds.add(ev.id);
            });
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
