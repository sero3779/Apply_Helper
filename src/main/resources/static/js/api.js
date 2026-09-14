(function () {
    "use strict";

    let csrfToken = null;

    async function request(path, options) {
        const response = await fetch(path, {
            credentials: "same-origin",
            ...options,
            headers: { Accept: "application/json", ...(options && options.headers) }
        });
        const contentType = response.headers.get("content-type") || "";
        const body = contentType.includes("application/json")
            ? await response.json()
            : await response.text();

        if (!response.ok) {
            const detail = body && typeof body === "object"
                ? body.detail || body.message || body.error
                : body;
            throw new Error(detail || `요청에 실패했습니다. (${response.status})`);
        }
        return body;
    }

    async function mutation(path, method, payload) {
        if (!csrfToken) {
            csrfToken = await request("/api/csrf");
        }
        const headers = { [csrfToken.headerName]: csrfToken.token };
        if (payload !== undefined) {
            headers["Content-Type"] = "application/json";
        }
        return request(path, {
            method,
            headers,
            ...(payload === undefined ? {} : { body: JSON.stringify(payload) })
        });
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>'"]/g, function (character) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                "'": "&#39;",
                "\"": "&quot;"
            }[character];
        });
    }

    function safeHttpUrl(value) {
        if (!value) return null;
        try {
            const url = new URL(value, window.location.origin);
            return ["http:", "https:"].includes(url.protocol) ? url.href : null;
        } catch (_) {
            return null;
        }
    }

    function formatDate(value) {
        if (!value) return "미정";
        const date = new Date(`${value}T00:00:00`);
        if (Number.isNaN(date.getTime())) return value;
        return new Intl.DateTimeFormat("ko-KR", {
            year: "numeric",
            month: "long",
            day: "numeric",
            weekday: "short"
        }).format(date);
    }

    function formatMoney(value) {
        return value == null ? "정보 없음" : `${new Intl.NumberFormat("ko-KR").format(value)}원`;
    }

    window.ApplyHelperApi = {
        request,
        listPostings: params => request(`/api/job-postings?${params.toString()}`),
        getPosting: id => request(`/api/job-postings/${id}`),
        getFilterOptions: () => request("/api/filter-options"),
        requestJobPosting: sourceUrl => mutation(
            "/api/requested-job-postings",
            "POST",
            { sourceUrl }
        ),
        getConnection: () => request("/api/calendar/google/connection"),
        connectUrl: redirect => `/api/calendar/google/connect?redirect=${encodeURIComponent(redirect)}`,
        registerEvents: (id, rangeMode) => mutation(
            `/api/calendar/google/job-postings/${id}/events?rangeMode=${encodeURIComponent(rangeMode)}`,
            "POST"
        ),
        deleteEvents: id => mutation(`/api/calendar/google/job-postings/${id}/events`, "DELETE"),
        disconnect: async () => {
            const result = await mutation("/api/calendar/google/connection", "DELETE");
            csrfToken = null;
            return result;
        },
        escapeHtml,
        safeHttpUrl,
        formatDate,
        formatMoney
    };
})();
