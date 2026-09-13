package com.example.apply_helper.oauth;

import com.example.apply_helper.service.CalendarConnectionService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClient;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientService;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
public class GoogleOAuthSuccessHandler implements AuthenticationSuccessHandler {

    public static final String REDIRECT_SESSION_ATTRIBUTE =
            GoogleOAuthSuccessHandler.class.getName() + ".REDIRECT";

    private final OAuth2AuthorizedClientService authorizedClientService;
    private final CalendarConnectionService calendarConnectionService;

    public GoogleOAuthSuccessHandler(
            OAuth2AuthorizedClientService authorizedClientService,
            CalendarConnectionService calendarConnectionService
    ) {
        this.authorizedClientService = authorizedClientService;
        this.calendarConnectionService = calendarConnectionService;
    }

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException, ServletException {
        OAuth2AuthenticationToken oauthToken = (OAuth2AuthenticationToken) authentication;
        OAuth2AuthorizedClient authorizedClient = authorizedClientService.loadAuthorizedClient(
                oauthToken.getAuthorizedClientRegistrationId(),
                oauthToken.getName()
        );
        if (authorizedClient == null) {
            throw new ServletException("Google OAuth 토큰을 찾을 수 없습니다.");
        }

        String refreshToken = authorizedClient.getRefreshToken() == null
                ? null
                : authorizedClient.getRefreshToken().getTokenValue();
        calendarConnectionService.saveGoogleConnection(
                oauthToken.getName(),
                authorizedClient.getAccessToken().getTokenValue(),
                refreshToken,
                authorizedClient.getAccessToken().getExpiresAt()
        );

        response.sendRedirect(request.getContextPath() + redirectPath(request));
    }

    private String redirectPath(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null) {
            return "/api/calendar/google/connection";
        }

        Object redirect = session.getAttribute(REDIRECT_SESSION_ATTRIBUTE);
        session.removeAttribute(REDIRECT_SESSION_ATTRIBUTE);
        if (redirect instanceof String redirectPath) {
            return redirectPath;
        }
        return "/api/calendar/google/connection";
    }
}
