package com.example.apply_helper.controller;

import com.example.apply_helper.dto.JobPostingDetailResponse;
import com.example.apply_helper.dto.JobPostingListResponse;
import com.example.apply_helper.dto.JobPostingSearchCondition;
import com.example.apply_helper.service.JobPostingService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/job-postings")
public class JobPostingController {

    private final JobPostingService jobPostingService;

    public JobPostingController(JobPostingService jobPostingService) {
        this.jobPostingService = jobPostingService;
    }

    @GetMapping
    public List<JobPostingListResponse> findAll(@ModelAttribute JobPostingSearchCondition condition) {
        return jobPostingService.findAll(condition);
    }

    @GetMapping("/{id}")
    public JobPostingDetailResponse findById(@PathVariable Long id) {
        return jobPostingService.findById(id);
    }
}
