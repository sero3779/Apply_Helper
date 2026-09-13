package com.example.apply_helper.dto;

import java.util.List;

public record FilterOptionsResponse(
        List<OptionResponse> institutions,
        List<JobCategoryGroupOptionResponse> jobCategoryGroups
) {
    public record OptionResponse(Long id, String name) {
    }

    public record JobCategoryGroupOptionResponse(String code, String name) {
    }
}
