package com.example.apply_helper.dto;

public record CalendarDeleteResponse(
        Long jobPostingId,
        int registeredCount,
        int deletedCount
) {
}
