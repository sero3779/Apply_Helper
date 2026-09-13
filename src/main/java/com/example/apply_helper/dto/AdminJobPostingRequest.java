package com.example.apply_helper.dto;

import com.example.apply_helper.enums.RecruitmentEventType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record AdminJobPostingRequest(
        @NotNull Long institutionId,
        @NotBlank @Size(max = 255) String title,
        @Size(max = 2048) String sourceUrl,
        @Size(max = 2048) String applicationUrl,
        @Valid List<JobCategoryInput> jobCategories,
        @NotEmpty @Valid List<RecruitmentEventInput> recruitmentEvents
) {
    public record JobCategoryInput(
            @NotBlank @Size(max = 100) String name,
            @PositiveOrZero Integer recruitmentCount
    ) {
    }

    public record RecruitmentEventInput(
            @NotNull RecruitmentEventType eventType,
            Integer stageNumber,
            @NotBlank @Size(max = 255) String stageName,
            @NotNull LocalDate startDate,
            LocalTime startTime,
            LocalDate endDate,
            LocalTime endTime
    ) {
    }
}
