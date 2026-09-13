package com.example.apply_helper.entity;

import jakarta.persistence.*;

@Entity
@IdClass(JobPostingJobCategoryId.class)
@Table(name = "job_posting_job_category")
public class JobPostingJobCategory {

    @Id
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_posting_id")
    private JobPosting jobPosting;

    @Id
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_category_id")
    private JobCategory jobCategory;

    private Integer recruitmentCount;

    protected JobPostingJobCategory() {
    }

    public JobPostingJobCategory(
            JobPosting jobPosting,
            JobCategory jobCategory,
            Integer recruitmentCount
    ) {
        this.jobPosting = jobPosting;
        this.jobCategory = jobCategory;
        this.recruitmentCount = recruitmentCount;
    }

    public JobCategory getJobCategory() {
        return jobCategory;
    }

    public Integer getRecruitmentCount() {
        return recruitmentCount;
    }
}
