package com.example.apply_helper.service;

import com.example.apply_helper.dto.CalendarConnectionResponse;
import com.example.apply_helper.entity.CalendarConnection;
import com.example.apply_helper.enums.CalendarProvider;
import com.example.apply_helper.repository.CalendarConnectionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Service
public class CalendarConnectionService {

    private final CalendarConnectionRepository calendarConnectionRepository;

    public CalendarConnectionService(CalendarConnectionRepository calendarConnectionRepository) {
        this.calendarConnectionRepository = calendarConnectionRepository;
    }

    @Transactional
    public void saveGoogleConnection(
            String providerAccountId,
            String accessToken,
            String refreshToken,
            Instant accessTokenExpiresAt
    ) {
        LocalDateTime expiresAt = accessTokenExpiresAt == null
                ? null
                : LocalDateTime.ofInstant(accessTokenExpiresAt, ZoneOffset.UTC);
        CalendarConnection connection = calendarConnectionRepository
                .findByProviderAndProviderAccountId(CalendarProvider.GOOGLE, providerAccountId)
                .orElseGet(() -> new CalendarConnection(
                        CalendarProvider.GOOGLE,
                        providerAccountId,
                        accessToken,
                        refreshToken,
                        expiresAt
                ));
        connection.updateTokens(accessToken, refreshToken, expiresAt);
        calendarConnectionRepository.save(connection);
    }

    @Transactional(readOnly = true)
    public CalendarConnectionResponse findGoogleConnection(String providerAccountId) {
        return calendarConnectionRepository
                .findByProviderAndProviderAccountId(CalendarProvider.GOOGLE, providerAccountId)
                .map(connection -> new CalendarConnectionResponse(
                        true,
                        connection.getProvider(),
                        connection.getAccessTokenExpiresAt()
                ))
                .orElseGet(CalendarConnectionResponse::disconnected);
    }
}
