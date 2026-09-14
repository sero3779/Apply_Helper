package com.example.apply_helper.repository;

import com.example.apply_helper.entity.JobPosting;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobPostingRepository
        extends JpaRepository<JobPosting, Long>,
        JobPostingSearchRepository {

    boolean existsBySourceUrl(String sourceUrl);
}
