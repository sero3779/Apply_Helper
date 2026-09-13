package com.example.apply_helper.repository;

import com.example.apply_helper.entity.JobPostingJobCategory;
import com.example.apply_helper.entity.JobPostingJobCategoryId;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface JobPostingJobCategoryRepository
        extends JpaRepository<JobPostingJobCategory, JobPostingJobCategoryId> {

    @EntityGraph(attributePaths = "jobCategory")
    List<JobPostingJobCategory> findByJobPosting_Id(Long jobPostingId);
}
