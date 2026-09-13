package com.example.apply_helper.dto;

public record CalendarSyncResponse(
        Long jobPostingId,
        int totalCount,
        int registeredCount,
        int alreadyRegisteredCount
) {
}
