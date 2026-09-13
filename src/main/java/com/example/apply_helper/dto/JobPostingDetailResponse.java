package com.example.apply_helper.dto;

import com.example.apply_helper.enums.JobPostingTargetType;
import com.example.apply_helper.enums.RecruitmentEventType;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;

public record JobPostingDetailResponse(
        Long id,
        Long institutionId,
        String institutionName,
        String title,
        String thumbnailUrl,
        Boolean requiresCoverLetter,
        LocalDate publishedDate,
        String sourceUrl,
        String applicationUrl,
        Long viewCount,
        Set<JobPostingTargetType> targetTypes,
        List<JobCategoryResponse> jobCategories,
        List<RecruitmentEventResponse> recruitmentEvents,
        SalaryResponse salary,
        List<StageStatisticResponse> stageStatistics
) {
    public record JobCategoryResponse(
            Long id,
            String name,
            Integer recruitmentCount
    ) {
    }

    public record RecruitmentEventResponse(
            Long id,
            RecruitmentEventType eventType,
            Integer stageNumber,
            String stageName,
            LocalDate startDate,
            LocalTime startTime,
            LocalDate endDate,
            LocalTime endTime,
            Integer displayOrder
    ) {
    }

    public record SalaryResponse(
            Integer salaryBaseYear,
            Long baseSalary,
            Long fixedAllowance,
            Long performanceAllowance,
            Long welfareBenefit,
            Long performanceBonus,
            Long managementEvaluationBonus,
            Long totalStartingSalary,
            Long realStartingSalary
    ) {
    }

    public record StageStatisticResponse(
            Long id,
            String stageType,
            Integer stageNumber,
            String stageName,
            Integer applicantCount,
            Integer participantCount,
            Integer passedCount
    ) {
    }
}
