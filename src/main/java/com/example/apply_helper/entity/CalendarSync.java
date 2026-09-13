package com.example.apply_helper.entity;

import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Entity
public class CalendarSync {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "calendar_connection_id")
    private CalendarConnection calendarConnection;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recruitment_event_id")
    private RecruitmentEvent recruitmentEvent;

    private String externalEventId;
    private LocalDateTime syncedAt;

    protected CalendarSync() {
    }

    public CalendarSync(
            CalendarConnection calendarConnection,
            RecruitmentEvent recruitmentEvent,
            String externalEventId
    ) {
        this.calendarConnection = calendarConnection;
        this.recruitmentEvent = recruitmentEvent;
        this.externalEventId = externalEventId;
        this.syncedAt = LocalDateTime.now(ZoneOffset.UTC);
    }

    public String getExternalEventId() {
        return externalEventId;
    }
}
