package com.example.apply_helper.dto;

import java.time.LocalDate;

public record JobPostingListResponse(
        Long id,
        String institutionName,
        String title,
        String thumbnailUrl,
        LocalDate publishedDate,
        Long viewCount,
        LocalDate applicationStartDate,
        LocalDate applicationEndDate
) {
}
