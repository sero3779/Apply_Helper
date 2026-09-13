package com.example.apply_helper.dto;

import com.example.apply_helper.enums.CalendarProvider;

import java.time.LocalDateTime;

public record CalendarConnectionResponse(
        boolean connected,
        CalendarProvider provider,
        LocalDateTime accessTokenExpiresAt
) {
    public static CalendarConnectionResponse disconnected() {
        return new CalendarConnectionResponse(false, null, null);
    }
}
