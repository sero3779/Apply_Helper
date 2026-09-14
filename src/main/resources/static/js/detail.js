(function () {
    "use strict";

    const api = window.ApplyHelperApi;
    const params = new URLSearchParams(window.location.search);
    const postingId = Number(params.get("id"));
    let posting = null;

    const targetLabels = {
        GENERAL: "일반",
        UNIVERSITY_GRADUATE: "대졸",
        HIGH_SCHOOL_GRADUATE: "고졸",
        VETERAN: "보훈",
        DISABILITY: "장애"
    };
    const eventLabels = {
        APPLICATION: "지원서 접수",
        DOCUMENT_RESULT: "서류 결과",
        WRITTEN_EXAM: "필기 시험",
        WRITTEN_RESULT: "필기 결과",
        INTERVIEW: "면접",
        INTERVIEW_RESULT: "면접 결과",
        FINAL_RESULT: "최종 결과"
    };

    function timeText(value) {
        return value ? value.slice(0, 5) : "";
    }

    function eventPeriod(event) {
        const start = `${api.formatDate(event.startDate)}${event.startTime ? ` ${timeText(event.startTime)}` : ""}`;
        if (!event.endDate) return start;
        const end = `${api.formatDate(event.endDate)}${event.endTime ? ` ${timeText(event.endTime)}` : ""}`;
        return start === end ? start : `${start} ~ ${end}`;
    }

    function externalLink(url, label, className) {
        const safeUrl = api.safeHttpUrl(url);
        if (!safeUrl) return "";
        return `<a class="${className}" href="${api.escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }

    function renderHero(data) {
        const targets = Array.from(data.targetTypes || [])
            .map(target => `<span class="tag">${api.escapeHtml(targetLabels[target] || target)}</span>`)
            .join("");
        const categories = Array.from(data.jobCategories || [])
            .map(category => {
                const count = category.recruitmentCount == null
                    ? "인원 미정"
                    : `${new Intl.NumberFormat("ko-KR").format(category.recruitmentCount)}명`;
                return `<span class="tag job-category-tag">
                    ${api.escapeHtml(category.name)} <strong>${count}</strong>
                </span>`;
            })
            .join("");
        document.querySelector("#job-hero").innerHTML = `
            <div class="detail-hero-main">
                <p class="institution-name">${api.escapeHtml(data.institutionName)}</p>
                <h1>${api.escapeHtml(data.title)}</h1>
                <div class="tag-row">
                    ${targets}
                    ${categories}
                </div>
                <p class="published">조회 ${new Intl.NumberFormat("ko-KR").format(data.viewCount || 0)}</p>
            </div>
            <div class="detail-hero-actions">
                ${externalLink(data.sourceUrl, "원문 보기 ↗", "secondary-button")}
                ${externalLink(data.applicationUrl, "지원하러 가기 ↗", "primary-button")}
            </div>`;
        document.title = `${data.title} | Apply Helper`;
    }

    function renderEvents(events) {
        const target = document.querySelector("#event-list");
        if (!events || events.length === 0) {
            target.innerHTML = '<li class="empty-inline">등록된 채용 일정이 없습니다.</li>';
            return;
        }
        target.innerHTML = events.map((event, index) => `
            <li>
                <span class="timeline-marker">${index + 1}</span>
                <div>
                    <strong>${api.escapeHtml(event.stageName || eventLabels[event.eventType] || event.eventType)}</strong>
                    <span>${api.escapeHtml(eventPeriod(event))}</span>
                </div>
            </li>`).join("");
    }

    function renderSalary(salary) {
        const target = document.querySelector("#salary-content");
        if (!salary || salary.totalStartingSalary == null) {
            target.innerHTML = '<p class="empty-inline">등록된 초봉 정보가 없습니다.</p>';
            return;
        }
        const rows = [
            ["기본급", salary.baseSalary],
            ["고정 수당", salary.fixedAllowance],
            ["실적 수당", salary.performanceAllowance],
            ["복리후생비", salary.welfareBenefit],
            ["성과급", salary.performanceBonus],
            ["경영평가 성과급", salary.managementEvaluationBonus]
        ].filter(([, value]) => value != null);
        target.innerHTML = `
            <p class="salary-year">${salary.salaryBaseYear ? `${api.escapeHtml(salary.salaryBaseYear)}년 기준` : "기준 연도 정보 없음"}</p>
            <div class="salary-summary">
                <div class="salary-highlight">
                    <span>실질 초봉 · 기본급 + 고정 수당</span>
                    <strong>${api.formatMoney(salary.realStartingSalary)}</strong>
                </div>
                <div class="salary-highlight salary-highlight-total">
                    <span>영끌 초봉 · 전체 합계</span>
                    <strong>${api.formatMoney(salary.totalStartingSalary)}</strong>
                </div>
            </div>
            <dl class="salary-breakdown">
                ${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${api.formatMoney(value)}</dd></div>`).join("")}
            </dl>`;
    }

    function renderStatistics(statistics) {
        const target = document.querySelector("#statistics");
        if (!statistics || statistics.length === 0) {
            target.innerHTML = '<p class="empty-inline">등록된 전형 통계가 없습니다.</p>';
            return;
        }

        const statisticsByJob = new Map();
        statistics.forEach(stat => {
            const jobName = stat.stageType || "기타";
            if (!statisticsByJob.has(jobName)) {
                statisticsByJob.set(jobName, new Map());
            }
            statisticsByJob.get(jobName).set(stat.stageNumber, stat);
        });

        target.innerHTML = `
            <table class="statistics-table">
                <thead><tr>
                    <th>직군</th>
                    <th><span>1차</span><small>응시 → 선발</small></th>
                    <th><span>2차</span><small>응시 → 선발</small></th>
                    <th><span>최종</span><small>응시 → 선발</small></th>
                    <th>최종 경쟁률</th>
                </tr></thead>
                <tbody>
                    ${Array.from(statisticsByJob, ([jobName, stages]) => {
                        const finalStage = stages.get(3);
                        const ratio = finalStage?.applicantCount && finalStage?.passedCount
                            ? `${new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 }).format(finalStage.applicantCount / finalStage.passedCount)} : 1`
                            : "—";
                        return `<tr>
                            <th>${api.escapeHtml(jobName)}</th>
                            ${renderStageStatistic(stages.get(1))}
                            ${renderStageStatistic(stages.get(2))}
                            ${renderStageStatistic(finalStage)}
                            <td class="competition-ratio">${ratio}</td>
                        </tr>`;
                    }).join("")}
                </tbody>
            </table>`;
    }

    function renderStageStatistic(statistic) {
        if (!statistic) {
            return '<td class="stage-statistic">—</td>';
        }
        return `<td class="stage-statistic" title="응시 ${numberOrDash(statistic.participantCount)}명, 선발 ${numberOrDash(statistic.passedCount)}명">
            <span>${numberOrDash(statistic.participantCount)}</span>
            <b aria-hidden="true">→</b>
            <strong>${numberOrDash(statistic.passedCount)}</strong>
        </td>`;
    }

    function numberOrDash(value) {
        return value == null ? "—" : new Intl.NumberFormat("ko-KR").format(value);
    }

    function setCalendarMessage(message, isError, isLoading = false) {
        const element = document.querySelector("#calendar-message");
        element.textContent = message;
        element.classList.toggle("error-text", Boolean(isError));
        element.classList.toggle("loading", isLoading);
        if (isLoading) {
            const dots = document.createElement("span");
            dots.className = "calendar-loading-dots";
            dots.setAttribute("aria-hidden", "true");
            dots.innerHTML = "<span>.</span><span>.</span><span>.</span>";
            element.append(dots);
        }
    }

    function setCalendarBusy(busy) {
        document.querySelectorAll("#calendar-actions button, #calendar-actions a")
            .forEach(element => {
                if (element.tagName === "BUTTON") element.disabled = busy;
                element.classList.toggle("disabled", busy);
            });
    }

    function renderCalendarDisconnected() {
        document.querySelector("#calendar-description").textContent =
            "Google 계정을 연결하면 이 공고의 전체 전형 일정을 한 번에 등록할 수 있습니다.";
        const redirect = `/detail.html?id=${postingId}`;
        document.querySelector("#calendar-actions").innerHTML = `
            <a class="google-button" href="${api.connectUrl(redirect)}">
                <svg class="google-g" aria-hidden="true" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                    <path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.92 7.53 2.56 10.78l7.97-6.19z"/>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.97 6.19C6.51 42.62 14.62 48 24 48z"/>
                </svg>
                Google 계정 연결
            </a>`;
    }

    function renderCalendarConnected() {
        document.querySelector("#calendar-description").textContent =
            "Google Calendar가 연결되어 있습니다. 이 공고의 일정을 관리해 보세요.";
        document.querySelector("#calendar-actions").innerHTML = `
            <fieldset class="calendar-range-options">
                <legend>기간 일정 표시</legend>
                <label><input type="radio" name="range-mode" value="FULL_RANGE" checked> 기간 전체</label>
                <label><input type="radio" name="range-mode" value="START_END_ONLY"> 시작일·종료일만</label>
                <small>이미 등록한 일정의 방식을 바꾸려면 먼저 삭제해 주세요.</small>
            </fieldset>
            <button id="register-events" class="primary-button full-button" type="button">전체 일정 등록</button>
            <button id="delete-events" class="secondary-button full-button" type="button">등록한 일정 삭제</button>
            <button id="disconnect-calendar" class="danger-text-button" type="button">Google 연결 해제</button>`;

        document.querySelector("#register-events").addEventListener("click", async () => {
            setCalendarBusy(true);
            setCalendarMessage("일정을 등록하고 있습니다", false, true);
            try {
                const rangeMode = document.querySelector('input[name="range-mode"]:checked').value;
                const result = await api.registerEvents(postingId, rangeMode);
                setCalendarMessage(
                    `${result.registeredCount}개 등록 완료 · 이미 등록된 일정 ${result.alreadyRegisteredCount}개`,
                    false
                );
            } catch (error) {
                setCalendarMessage(error.message, true);
            } finally {
                setCalendarBusy(false);
            }
        });

        document.querySelector("#delete-events").addEventListener("click", async () => {
            if (!window.confirm("이 공고에서 등록한 Google Calendar 일정을 삭제하시겠습니까?")) return;
            setCalendarBusy(true);
            setCalendarMessage("등록한 일정을 삭제하고 있습니다.", false);
            try {
                const result = await api.deleteEvents(postingId);
                setCalendarMessage(`${result.deletedCount}개의 일정을 삭제했습니다.`, false);
            } catch (error) {
                setCalendarMessage(error.message, true);
            } finally {
                setCalendarBusy(false);
            }
        });

        document.querySelector("#disconnect-calendar").addEventListener("click", async () => {
            if (!window.confirm("Google 연결을 해제하시겠습니까? 등록한 Apply Helper 일정도 함께 삭제됩니다.")) return;
            setCalendarBusy(true);
            setCalendarMessage("연결을 해제하고 있습니다.", false);
            try {
                const result = await api.disconnect();
                renderCalendarDisconnected();
                setCalendarMessage(`연결을 해제하고 일정 ${result.deletedEventCount}개를 삭제했습니다.`, false);
            } catch (error) {
                setCalendarMessage(error.message, true);
                setCalendarBusy(false);
            }
        });
    }

    async function loadCalendar() {
        try {
            const connection = await api.getConnection();
            if (connection.connected) renderCalendarConnected();
            else renderCalendarDisconnected();
        } catch (error) {
            renderCalendarDisconnected();
            setCalendarMessage(`연결 상태 확인 실패: ${error.message}`, true);
        }
    }

    async function init() {
        if (!Number.isInteger(postingId) || postingId <= 0) {
            document.querySelector("#detail-loading").hidden = true;
            const error = document.querySelector("#detail-error");
            error.hidden = false;
            error.innerHTML = "<strong>올바른 공고 ID가 없습니다.</strong><p>목록에서 공고를 다시 선택해 주세요.</p>";
            return;
        }
        try {
            posting = await api.getPosting(postingId);
            renderHero(posting);
            renderEvents(posting.recruitmentEvents);
            renderSalary(posting.salary);
            renderStatistics(posting.stageStatistics);
            document.querySelector("#detail-content").hidden = false;
            await loadCalendar();
        } catch (error) {
            const errorElement = document.querySelector("#detail-error");
            errorElement.hidden = false;
            errorElement.innerHTML = `<strong>공고를 불러오지 못했습니다.</strong><p>${api.escapeHtml(error.message)}</p><a class="secondary-button" href="/">목록으로 이동</a>`;
        } finally {
            document.querySelector("#detail-loading").hidden = true;
        }
    }

    init();
})();
