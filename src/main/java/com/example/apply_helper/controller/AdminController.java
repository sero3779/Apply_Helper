package com.example.apply_helper.controller;

import com.example.apply_helper.dto.AdminJobPostingRequest;
import com.example.apply_helper.dto.AdminJobPostingResponse;
import com.example.apply_helper.dto.AdminOptionsResponse;
import com.example.apply_helper.service.AdminJobPostingService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;

@RestController
@ConditionalOnProperty(name = "app.admin.enabled", havingValue = "true")
public class AdminController {

    private static final Set<String> LOOPBACK_ADDRESSES = Set.of(
            "127.0.0.1", "0:0:0:0:0:0:0:1", "::1"
    );

    private final AdminJobPostingService adminJobPostingService;

    public AdminController(AdminJobPostingService adminJobPostingService) {
        this.adminJobPostingService = adminJobPostingService;
    }

    @GetMapping(value = {"/admin", "/admin/"}, produces = MediaType.TEXT_HTML_VALUE)
    public Resource page(HttpServletRequest request) {
        requireLocal(request);
        return new ClassPathResource("admin/admin.html");
    }

    @GetMapping("/admin/api/options")
    public AdminOptionsResponse options(HttpServletRequest request) {
        requireLocal(request);
        return adminJobPostingService.findOptions();
    }

    @GetMapping("/admin/api/csrf")
    public CsrfToken csrf(HttpServletRequest request, CsrfToken csrfToken) {
        requireLocal(request);
        return csrfToken;
    }

    @PostMapping("/admin/api/job-postings")
    public AdminJobPostingResponse create(
            HttpServletRequest servletRequest,
            @Valid @RequestBody AdminJobPostingRequest request
    ) {
        requireLocal(servletRequest);
        return adminJobPostingService.create(request);
    }

    private void requireLocal(HttpServletRequest request) {
        boolean forwarded = request.getHeader("Forwarded") != null
                || request.getHeader("X-Forwarded-For") != null;
        if (forwarded || !LOOPBACK_ADDRESSES.contains(request.getRemoteAddr())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }
}
