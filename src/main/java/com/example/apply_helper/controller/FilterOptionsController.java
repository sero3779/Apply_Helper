package com.example.apply_helper.controller;

import com.example.apply_helper.dto.FilterOptionsResponse;
import com.example.apply_helper.service.FilterOptionsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/filter-options")
public class FilterOptionsController {

    private final FilterOptionsService filterOptionsService;

    public FilterOptionsController(FilterOptionsService filterOptionsService) {
        this.filterOptionsService = filterOptionsService;
    }

    @GetMapping
    public FilterOptionsResponse findAll() {
        return filterOptionsService.findAll();
    }
}
