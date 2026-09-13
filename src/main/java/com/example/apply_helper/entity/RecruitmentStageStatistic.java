package com.example.apply_helper.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "recruitment_stage_statistic")
public class RecruitmentStageStatistic {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_posting_id")
    private JobPosting jobPosting;

    private String stageType;
    private Integer stageNumber;
    private String stageName;

    private Integer applicantCount;
    private Integer participantCount;
    private Integer passedCount;

    protected RecruitmentStageStatistic() {
    }

    public Long getId() {
        return id;
    }

    public String getStageType() {
        return stageType;
    }

    public Integer getStageNumber() {
        return stageNumber;
    }

    public String getStageName() {
        return stageName;
    }

    public Integer getApplicantCount() {
        return applicantCount;
    }

    public Integer getParticipantCount() {
        return participantCount;
    }

    public Integer getPassedCount() {
        return passedCount;
    }
}
