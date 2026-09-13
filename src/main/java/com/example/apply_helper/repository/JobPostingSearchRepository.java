package com.example.apply_helper.repository;

import com.example.apply_helper.dto.JobPostingSearchCondition;
import com.example.apply_helper.entity.JobPosting;

import java.util.List;

public interface JobPostingSearchRepository {

    List<JobPosting> search(JobPostingSearchCondition condition);
}
