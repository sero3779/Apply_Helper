(function () {
    "use strict";

    const api = window.ApplyHelperApi;
    const form = document.querySelector("#search-form");
    const institution = document.querySelector("#institution");
    const institutionPicker = document.querySelector("#institution-picker");
    const institutionTrigger = document.querySelector("#institution-trigger");
    const institutionValue = document.querySelector("#institution-value");
    const institutionPopover = document.querySelector("#institution-popover");
    const institutionSearchInput = document.querySelector("#institution-search-input");
    const institutionOptions = document.querySelector("#institution-options");
    const jobCategoryGroups = document.querySelector("#job-category-groups");
    const sortType = document.querySelector("#sort-type");
    const sortPicker = document.querySelector("#sort-picker");
    const sortTrigger = document.querySelector("#sort-trigger");
    const sortValue = document.querySelector("#sort-value");
    const sortPopover = document.querySelector("#sort-popover");
    const sortOptions = document.querySelector("#sort-options");
    const recruitingOnly = document.querySelector("#recruiting-only");
    const jobList = document.querySelector("#job-list");
    const summary = document.querySelector("#result-summary");
    const heroCount = document.querySelector("#hero-count");
    const postingRequestDialog = document.querySelector("#posting-request-dialog");
    const postingRequestForm = document.querySelector("#posting-request-form");
    const postingRequestUrl = document.querySelector("#posting-request-url");
    const postingRequestStatus = document.querySelector("#posting-request-status");
    const postingRequestSubmit = document.querySelector("#posting-request-submit");
    let institutions = [];

    function setInstitutions(options) {
        institutions = options;
        options.forEach(option => {
            const element = document.createElement("option");
            element.value = option.id;
            element.textContent = option.name;
            institution.appendChild(element);
        });
        renderInstitutionOptions();
    }

    function setInstitutionValue(value) {
        institution.value = value || "";
        const selected = institutions.find(option => String(option.id) === institution.value);
        institutionValue.textContent = selected?.name || "전체 기관";
        renderInstitutionOptions(institutionSearchInput.value);
    }

    function renderInstitutionOptions(query = "") {
        const keyword = query.trim().toLocaleLowerCase("ko-KR");
        const options = [
            {id: "", name: "전체 기관"},
            ...institutions
        ].filter(option => !keyword || option.name.toLocaleLowerCase("ko-KR").includes(keyword));

        if (options.length === 0) {
            const empty = document.createElement("p");
            empty.className = "institution-empty";
            empty.textContent = "일치하는 기관이 없습니다.";
            institutionOptions.replaceChildren(empty);
            return;
        }

        institutionOptions.replaceChildren(...options.map(option => {
            const button = document.createElement("button");
            const selected = String(option.id) === institution.value;
            button.type = "button";
            button.className = "institution-option";
            button.setAttribute("role", "option");
            button.setAttribute("aria-selected", String(selected));

            const name = document.createElement("span");
            name.textContent = option.name;
            const check = document.createElement("span");
            check.className = "institution-option-check";
            check.setAttribute("aria-hidden", "true");
            check.textContent = selected ? "✓" : "";
            button.append(name, check);
            button.addEventListener("click", () => {
                setInstitutionValue(String(option.id));
                closeInstitutionPicker();
                institutionTrigger.focus();
            });
            return button;
        }));
    }

    function openInstitutionPicker() {
        institutionPopover.hidden = false;
        institutionPicker.classList.add("open");
        institutionTrigger.setAttribute("aria-expanded", "true");
        institutionSearchInput.value = "";
        renderInstitutionOptions();
        institutionSearchInput.focus();
    }

    function closeInstitutionPicker() {
        institutionPopover.hidden = true;
        institutionPicker.classList.remove("open");
        institutionTrigger.setAttribute("aria-expanded", "false");
    }

    function setSortValue(value) {
        sortType.value = value || "LATEST";
        const selectedOption = sortType.options[sortType.selectedIndex];
        sortValue.textContent = selectedOption?.textContent || "최신순";
        sortOptions.querySelectorAll("[data-sort-value]").forEach(option => {
            option.setAttribute("aria-selected", String(option.dataset.sortValue === sortType.value));
        });
    }

    function openSortPicker() {
        sortPopover.hidden = false;
        sortPicker.classList.add("open");
        sortTrigger.setAttribute("aria-expanded", "true");
    }

    function closeSortPicker() {
        sortPopover.hidden = true;
        sortPicker.classList.remove("open");
        sortTrigger.setAttribute("aria-expanded", "false");
    }

    function restoreFilters() {
        const params = new URLSearchParams(window.location.search);
        setInstitutionValue(params.get("institutionId") || "");
        const selectedGroups = new Set(params.getAll("jobCategoryGroupCodes"));
        jobCategoryGroups.querySelectorAll("input[name='jobCategoryGroupCodes']")
            .forEach(input => input.checked = selectedGroups.has(input.value));
        setSortValue(params.get("sortType") || "LATEST");
        recruitingOnly.checked = params.get("recruitingOnly") === "true";
    }

    function buildParams() {
        const params = new URLSearchParams();
        if (institution.value) params.set("institutionId", institution.value);
        jobCategoryGroups.querySelectorAll("input[name='jobCategoryGroupCodes']:checked")
            .forEach(input => params.append("jobCategoryGroupCodes", input.value));
        if (recruitingOnly.checked) params.set("recruitingOnly", "true");
        params.set("sortType", sortType.value);
        return params;
    }

    function renderJobCategoryGroups(groups) {
        jobCategoryGroups.replaceChildren(...groups.map(group => {
            const label = document.createElement("label");
            label.className = "job-group-option";

            const input = document.createElement("input");
            input.type = "checkbox";
            input.name = "jobCategoryGroupCodes";
            input.value = group.code;

            const text = document.createElement("span");
            text.textContent = group.name;

            label.append(input, text);
            return label;
        }));
    }

    function compactDate(value) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
        if (!match) return value || "미정";

        const [, year, month, day] = match;
        const weekday = ["일", "월", "화", "수", "목", "금", "토"][
            new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay()
        ];
        return `${year.slice(2)}.${month}.${day} (${weekday})`;
    }

    function applicationPeriod(posting) {
        if (!posting.applicationStartDate && !posting.applicationEndDate) {
            return "지원기간 미정";
        }
        const start = compactDate(posting.applicationStartDate);
        const end = compactDate(posting.applicationEndDate || posting.applicationStartDate);
        return `${start} ~ ${end}`;
    }

    function card(posting) {
        return `
            <article class="job-card">
                <a href="/detail.html?id=${encodeURIComponent(posting.id)}" aria-label="${api.escapeHtml(posting.title)} 상세 보기">
                    <div class="job-card-body">
                        <p class="institution-name">${api.escapeHtml(posting.institutionName)}</p>
                        <h3>${api.escapeHtml(posting.title)}</h3>
                        <div class="application-period">
                            <span>지원기간</span>
                            <strong>${api.escapeHtml(applicationPeriod(posting))}</strong>
                        </div>
                        <span class="card-link">상세 일정 보기 <span aria-hidden="true">→</span></span>
                    </div>
                </a>
            </article>`;
    }

    async function loadPostings(updateAddress) {
        jobList.setAttribute("aria-busy", "true");
        summary.textContent = "공고를 불러오는 중입니다.";
        const params = buildParams();
        if (updateAddress) {
            history.replaceState(null, "", params.toString() ? `/?${params}` : "/");
        }
        try {
            const postings = await api.listPostings(params);
            heroCount.textContent = new Intl.NumberFormat("ko-KR").format(postings.length);
            summary.textContent = `총 ${postings.length}개의 공고를 찾았습니다.`;
            if (postings.length === 0) {
                jobList.innerHTML = `
                    <div class="state-card full-width">
                        <strong>조건에 맞는 공고가 없습니다.</strong>
                        <p>검색 조건을 바꾸거나 전체 조건으로 다시 확인해 보세요.</p>
                    </div>`;
                return;
            }
            jobList.innerHTML = postings.map(card).join("");
        } catch (error) {
            heroCount.textContent = "—";
            summary.textContent = "공고를 불러오지 못했습니다.";
            jobList.innerHTML = `
                <div class="state-card error full-width">
                    <strong>목록을 불러오지 못했습니다.</strong>
                    <p>${api.escapeHtml(error.message)}</p>
                    <button class="secondary-button" id="retry-button" type="button">다시 시도</button>
                </div>`;
            document.querySelector("#retry-button").addEventListener("click", () => loadPostings(false));
        } finally {
            jobList.removeAttribute("aria-busy");
        }
    }

    async function loadConnection() {
        const link = document.querySelector("#calendar-link");
        const label = document.querySelector("#calendar-label");
        try {
            const connection = await api.getConnection();
            if (connection.connected) {
                link.classList.add("connected");
                link.href = "/#calendar-connected";
                label.textContent = "Calendar 연결됨";
            } else {
                link.href = api.connectUrl(window.location.pathname + window.location.search);
                label.textContent = "Google Calendar 연결";
            }
        } catch (_) {
            label.textContent = "Calendar 상태 확인 실패";
        }
    }

    form.addEventListener("submit", event => {
        event.preventDefault();
        loadPostings(true);
    });

    institutionTrigger.addEventListener("click", () => {
        if (institutionPopover.hidden) {
            openInstitutionPicker();
        } else {
            closeInstitutionPicker();
        }
    });

    institutionSearchInput.addEventListener("input", () => {
        renderInstitutionOptions(institutionSearchInput.value);
    });

    institutionPicker.addEventListener("keydown", event => {
        if (event.key === "Escape" && !institutionPopover.hidden) {
            closeInstitutionPicker();
            institutionTrigger.focus();
        }
    });

    document.addEventListener("click", event => {
        if (!institutionPopover.hidden && !institutionPicker.contains(event.target)) {
            closeInstitutionPicker();
        }
        if (!sortPopover.hidden && !sortPicker.contains(event.target)) {
            closeSortPicker();
        }
    });

    sortTrigger.addEventListener("click", () => {
        if (sortPopover.hidden) {
            openSortPicker();
        } else {
            closeSortPicker();
        }
    });

    sortPicker.addEventListener("keydown", event => {
        if (event.key === "Escape" && !sortPopover.hidden) {
            closeSortPicker();
            sortTrigger.focus();
        }
    });

    sortOptions.querySelectorAll("[data-sort-value]").forEach(option => {
        option.addEventListener("click", () => {
            setSortValue(option.dataset.sortValue);
            closeSortPicker();
            sortTrigger.focus();
            loadPostings(true);
        });
    });

    document.querySelector("#reset-button").addEventListener("click", () => {
        form.reset();
        setInstitutionValue("");
        setSortValue("LATEST");
        loadPostings(true);
    });

    document.querySelector("#posting-request-open").addEventListener("click", () => {
        postingRequestStatus.className = "posting-request-status";
        postingRequestStatus.textContent = "";
        postingRequestDialog.showModal();
        postingRequestUrl.focus();
    });

    function closePostingRequestDialog() {
        postingRequestDialog.close();
    }

    document.querySelector("#posting-request-close").addEventListener("click", closePostingRequestDialog);
    document.querySelector("#posting-request-cancel").addEventListener("click", closePostingRequestDialog);
    postingRequestDialog.addEventListener("click", event => {
        if (event.target === postingRequestDialog) closePostingRequestDialog();
    });

    postingRequestForm.addEventListener("submit", async event => {
        event.preventDefault();
        postingRequestSubmit.disabled = true;
        postingRequestStatus.className = "posting-request-status";
        postingRequestStatus.textContent = "요청을 보내는 중입니다.";
        try {
            const result = await api.requestJobPosting(postingRequestUrl.value.trim());
            postingRequestForm.reset();
            postingRequestStatus.classList.add("success");
            postingRequestStatus.textContent = result.message;
        } catch (error) {
            postingRequestStatus.classList.add("error");
            postingRequestStatus.textContent = error.message;
        } finally {
            postingRequestSubmit.disabled = false;
        }
    });

    async function init() {
        try {
            const options = await api.getFilterOptions();
            setInstitutions(options.institutions);
            renderJobCategoryGroups(options.jobCategoryGroups);
        } catch (_) {
            institution.disabled = true;
            institutionTrigger.disabled = true;
            jobCategoryGroups.innerHTML = '<span class="filter-placeholder">직무 정보를 불러오지 못했습니다.</span>';
        }
        restoreFilters();
        await Promise.all([loadPostings(false), loadConnection()]);
    }

    init();
})();
