package com.example.apply_helper.dto;

public record CalendarDisconnectResponse(
        boolean connected,
        int deletedEventCount
) {
}
