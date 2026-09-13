package com.example.apply_helper.dto;

import com.example.apply_helper.enums.JobPostingSortType;
import com.example.apply_helper.enums.JobPostingTargetType;

import java.util.Set;

public record JobPostingSearchCondition(
        Long institutionId,
        Set<String> jobCategoryGroupCodes,
        Boolean recruitingOnly,
        Set<JobPostingTargetType> targetTypes,
        JobPostingSortType sortType
) {
    public JobPostingSearchCondition {
        recruitingOnly = Boolean.TRUE.equals(recruitingOnly);
        jobCategoryGroupCodes = jobCategoryGroupCodes == null
                ? Set.of()
                : Set.copyOf(jobCategoryGroupCodes);
        targetTypes = targetTypes == null ? Set.of() : Set.copyOf(targetTypes);
        sortType = sortType == null ? JobPostingSortType.LATEST : sortType;
    }
}
