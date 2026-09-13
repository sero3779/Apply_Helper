package com.example.apply_helper.entity;

import java.io.Serializable;
import java.util.Objects;

public class JobPostingJobCategoryId implements Serializable {

    private Long jobPosting;
    private Long jobCategory;

    public JobPostingJobCategoryId() {
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof JobPostingJobCategoryId that)) return false;

        return Objects.equals(jobPosting, that.jobPosting)
                && Objects.equals(jobCategory, that.jobCategory);
    }

    @Override
    public int hashCode() {
        return Objects.hash(jobPosting, jobCategory);
    }
}