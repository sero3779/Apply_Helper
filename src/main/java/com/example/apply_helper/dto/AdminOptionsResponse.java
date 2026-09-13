package com.example.apply_helper.dto;

import java.util.List;

public record AdminOptionsResponse(
        List<InstitutionOption> institutions,
        List<String> jobCategoryNames
) {
    public record InstitutionOption(Long id, String name) {
    }
}
