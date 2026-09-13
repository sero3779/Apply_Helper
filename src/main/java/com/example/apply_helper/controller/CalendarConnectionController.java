package com.example.apply_helper.controller;

import com.example.apply_helper.dto.CalendarConnectionResponse;
import com.example.apply_helper.dto.CalendarDeleteResponse;
import com.example.apply_helper.dto.CalendarDisconnectResponse;
import com.example.apply_helper.dto.CalendarSyncResponse;
import com.example.apply_helper.enums.CalendarRangeMode;
import com.example.apply_helper.oauth.GoogleOAuthSuccessHandler;
import com.example.apply_helper.service.CalendarConnectionService;
import com.example.apply_helper.service.CalendarSyncService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;

@RestController
@RequestMapping("/api/calendar/google")
public class CalendarConnectionController {

    private final CalendarConnectionService calendarConnectionService;
    private final CalendarSyncService calendarSyncService;

    public CalendarConnectionController(
            CalendarConnectionService calendarConnectionService,
            CalendarSyncService calendarSyncService
    ) {
        this.calendarConnectionService = calendarConnectionService;
        this.calendarSyncService = calendarSyncService;
    }

    @GetMapping("/connect")
    public ResponseEntity<Void> connect(
            @RequestParam(required = false) String redirect,
            HttpServletRequest request
    ) {
        request.getSession().removeAttribute(GoogleOAuthSuccessHandler.REDIRECT_SESSION_ATTRIBUTE);
        if (isSafeRedirect(redirect)) {
            request.getSession().setAttribute(
                    GoogleOAuthSuccessHandler.REDIRECT_SESSION_ATTRIBUTE,
                    redirect
            );
        }
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create("/oauth2/authorization/google"))
                .build();
    }

    @GetMapping("/connection")
    public CalendarConnectionResponse connection(Authentication authentication) {
        if (!(authentication instanceof OAuth2AuthenticationToken oauthToken)
                || !"google".equals(oauthToken.getAuthorizedClientRegistrationId())) {
            return CalendarConnectionResponse.disconnected();
        }
        return calendarConnectionService.findGoogleConnection(oauthToken.getName());
    }

    @GetMapping("/csrf")
    public CsrfToken csrf(CsrfToken csrfToken) {
        return csrfToken;
    }

    @PostMapping("/job-postings/{jobPostingId}/events")
    public CalendarSyncResponse registerEvents(
            @PathVariable Long jobPostingId,
            @RequestParam(defaultValue = "FULL_RANGE") CalendarRangeMode rangeMode,
            Authentication authentication
    ) {
        return calendarSyncService.registerJobPostingEvents(
                googleAccountId(authentication),
                jobPostingId,
                rangeMode
        );
    }

    @DeleteMapping("/job-postings/{jobPostingId}/events")
    public CalendarDeleteResponse deleteEvents(
            @PathVariable Long jobPostingId,
            Authentication authentication
    ) {
        return calendarSyncService.deleteJobPostingEvents(
                googleAccountId(authentication),
                jobPostingId
        );
    }

    @DeleteMapping("/connection")
    public CalendarDisconnectResponse disconnect(
            Authentication authentication,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        CalendarDisconnectResponse result = calendarSyncService
                .disconnectGoogleConnection(googleAccountId(authentication));
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        return result;
    }

    private String googleAccountId(Authentication authentication) {
        if (!(authentication instanceof OAuth2AuthenticationToken oauthToken)
                || !"google".equals(oauthToken.getAuthorizedClientRegistrationId())) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Google 계정 연결이 필요합니다."
            );
        }
        return oauthToken.getName();
    }

    private boolean isSafeRedirect(String redirect) {
        return redirect != null
                && redirect.startsWith("/")
                && !redirect.startsWith("//")
                && !redirect.contains("\\");
    }
}
