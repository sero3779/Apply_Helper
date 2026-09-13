package com.example.apply_helper.entity;

import com.example.apply_helper.enums.CalendarProvider;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Entity
public class CalendarConnection {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    private CalendarProvider provider;

    private String providerAccountId;

    @Column(columnDefinition = "TEXT")
    private String accessToken;

    @Column(columnDefinition = "TEXT")
    private String refreshToken;

    private LocalDateTime accessTokenExpiresAt;
    private LocalDateTime createdAt;

    protected CalendarConnection() {
    }

    public CalendarConnection(
            CalendarProvider provider,
            String providerAccountId,
            String accessToken,
            String refreshToken,
            LocalDateTime accessTokenExpiresAt
    ) {
        this.provider = provider;
        this.providerAccountId = providerAccountId;
        this.accessToken = accessToken;
        this.refreshToken = refreshToken;
        this.accessTokenExpiresAt = accessTokenExpiresAt;
        this.createdAt = LocalDateTime.now(ZoneOffset.UTC);
    }

    public void updateTokens(
            String accessToken,
            String refreshToken,
            LocalDateTime accessTokenExpiresAt
    ) {
        this.accessToken = accessToken;
        if (refreshToken != null) {
            this.refreshToken = refreshToken;
        }
        this.accessTokenExpiresAt = accessTokenExpiresAt;
    }

    public CalendarProvider getProvider() {
        return provider;
    }

    public LocalDateTime getAccessTokenExpiresAt() {
        return accessTokenExpiresAt;
    }

    public String getAccessToken() {
        return accessToken;
    }

    public String getRefreshToken() {
        return refreshToken;
    }
}
