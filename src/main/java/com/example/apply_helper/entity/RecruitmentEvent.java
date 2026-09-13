package com.example.apply_helper.entity;

import com.example.apply_helper.enums.RecruitmentEventType;
import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.LocalTime;

@Entity
public class RecruitmentEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_posting_id")
    private JobPosting jobPosting;

    @Enumerated(EnumType.STRING)
    private RecruitmentEventType eventType;

    private Integer stageNumber;
    private String stageName;

    private LocalDate startDate;
    private LocalTime startTime;

    private LocalDate endDate;
    private LocalTime endTime;

    private Integer displayOrder;

    protected RecruitmentEvent() {
    }

    public RecruitmentEvent(
            JobPosting jobPosting,
            RecruitmentEventType eventType,
            Integer stageNumber,
            String stageName,
            LocalDate startDate,
            LocalTime startTime,
            LocalDate endDate,
            LocalTime endTime,
            Integer displayOrder
    ) {
        this.jobPosting = jobPosting;
        this.eventType = eventType;
        this.stageNumber = stageNumber;
        this.stageName = stageName;
        this.startDate = startDate;
        this.startTime = startTime;
        this.endDate = endDate;
        this.endTime = endTime;
        this.displayOrder = displayOrder;
    }

    public Long getId() {
        return id;
    }

    public JobPosting getJobPosting() {
        return jobPosting;
    }

    public RecruitmentEventType getEventType() {
        return eventType;
    }

    public Integer getStageNumber() {
        return stageNumber;
    }

    public String getStageName() {
        return stageName;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public LocalTime getStartTime() {
        return startTime;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public LocalTime getEndTime() {
        return endTime;
    }

    public Integer getDisplayOrder() {
        return displayOrder;
    }
}
