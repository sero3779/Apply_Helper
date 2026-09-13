package com.example.apply_helper.service;

import com.example.apply_helper.client.GoogleCalendarClient;
import com.example.apply_helper.client.GoogleOAuthTokenClient;
import com.example.apply_helper.dto.CalendarDeleteResponse;
import com.example.apply_helper.dto.CalendarDisconnectResponse;
import com.example.apply_helper.dto.CalendarSyncResponse;
import com.example.apply_helper.entity.CalendarConnection;
import com.example.apply_helper.entity.CalendarSync;
import com.example.apply_helper.entity.RecruitmentEvent;
import com.example.apply_helper.enums.CalendarProvider;
import com.example.apply_helper.enums.CalendarRangeMode;
import com.example.apply_helper.repository.CalendarConnectionRepository;
import com.example.apply_helper.repository.CalendarSyncRepository;
import com.example.apply_helper.repository.JobPostingRepository;
import com.example.apply_helper.repository.RecruitmentEventRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.client.OAuth2AuthorizedClientService;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

@Service
public class CalendarSyncService {

    private final CalendarConnectionRepository calendarConnectionRepository;
    private final CalendarSyncRepository calendarSyncRepository;
    private final JobPostingRepository jobPostingRepository;
    private final RecruitmentEventRepository recruitmentEventRepository;
    private final GoogleCalendarClient googleCalendarClient;
    private final GoogleOAuthTokenClient googleOAuthTokenClient;
    private final OAuth2AuthorizedClientService authorizedClientService;

    public CalendarSyncService(
            CalendarConnectionRepository calendarConnectionRepository,
            CalendarSyncRepository calendarSyncRepository,
            JobPostingRepository jobPostingRepository,
            RecruitmentEventRepository recruitmentEventRepository,
            GoogleCalendarClient googleCalendarClient,
            GoogleOAuthTokenClient googleOAuthTokenClient,
            OAuth2AuthorizedClientService authorizedClientService
    ) {
        this.calendarConnectionRepository = calendarConnectionRepository;
        this.calendarSyncRepository = calendarSyncRepository;
        this.jobPostingRepository = jobPostingRepository;
        this.recruitmentEventRepository = recruitmentEventRepository;
        this.googleCalendarClient = googleCalendarClient;
        this.googleOAuthTokenClient = googleOAuthTokenClient;
        this.authorizedClientService = authorizedClientService;
    }

    public CalendarSyncResponse registerJobPostingEvents(
            String providerAccountId,
            Long jobPostingId,
            CalendarRangeMode rangeMode
    ) {
        if (!jobPostingRepository.existsById(jobPostingId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "공고를 찾을 수 없습니다.");
        }

        CalendarConnection connection = findGoogleConnection(providerAccountId);
        String accessToken = refreshAccessTokenIfNeeded(connection);

        List<RecruitmentEvent> events = recruitmentEventRepository
                .findWithJobPostingByJobPosting_IdOrderByDisplayOrderAsc(jobPostingId);
        int registeredCount = 0;
        int alreadyRegisteredCount = 0;
        int totalCount = 0;

        for (RecruitmentEvent event : events) {
            int expectedCount = rangeMode == CalendarRangeMode.START_END_ONLY
                    && event.getEndDate() != null
                    && event.getEndDate().isAfter(event.getStartDate()) ? 2 : 1;
            totalCount += expectedCount;
            if (calendarSyncRepository
                    .existsByCalendarConnectionAndRecruitmentEvent(connection, event)) {
                alreadyRegisteredCount += expectedCount;
                continue;
            }

            List<String> externalEventIds = googleCalendarClient.createEvents(
                    accessToken,
                    event,
                    rangeMode
            );
            calendarSyncRepository.save(new CalendarSync(
                    connection,
                    event,
                    String.join(",", externalEventIds)
            ));
            registeredCount += externalEventIds.size();
        }

        return new CalendarSyncResponse(
                jobPostingId,
                totalCount,
                registeredCount,
                alreadyRegisteredCount
        );
    }

    public CalendarDeleteResponse deleteJobPostingEvents(
            String providerAccountId,
            Long jobPostingId
    ) {
        if (!jobPostingRepository.existsById(jobPostingId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "공고를 찾을 수 없습니다.");
        }

        CalendarConnection connection = findGoogleConnection(providerAccountId);
        List<CalendarSync> syncs = calendarSyncRepository
                .findByCalendarConnectionAndRecruitmentEvent_JobPosting_Id(
                        connection,
                        jobPostingId
                );
        int deletedCount = deleteSyncedEvents(connection, syncs);

        return new CalendarDeleteResponse(
                jobPostingId,
                syncs.size(),
                deletedCount
        );
    }

    public CalendarDisconnectResponse disconnectGoogleConnection(String providerAccountId) {
        CalendarConnection connection = findGoogleConnection(providerAccountId);
        List<CalendarSync> syncs = calendarSyncRepository
                .findByCalendarConnection(connection);
        int deletedEventCount = deleteSyncedEvents(connection, syncs);

        String revocationToken = connection.getRefreshToken() == null
                || connection.getRefreshToken().isBlank()
                ? connection.getAccessToken()
                : connection.getRefreshToken();
        if (revocationToken != null && !revocationToken.isBlank()) {
            googleOAuthTokenClient.revoke(revocationToken);
        }

        calendarConnectionRepository.delete(connection);
        authorizedClientService.removeAuthorizedClient("google", providerAccountId);
        return new CalendarDisconnectResponse(false, deletedEventCount);
    }

    private int deleteSyncedEvents(
            CalendarConnection connection,
            List<CalendarSync> syncs
    ) {
        if (syncs.isEmpty()) {
            return 0;
        }

        String accessToken = refreshAccessTokenIfNeeded(connection);
        int deletedCount = 0;
        for (CalendarSync sync : syncs) {
            for (String externalEventId : sync.getExternalEventId().split(",")) {
                if (!externalEventId.isBlank()) {
                    googleCalendarClient.deleteEvent(accessToken, externalEventId);
                    deletedCount++;
                }
            }
            calendarSyncRepository.delete(sync);
        }
        return deletedCount;
    }

    private CalendarConnection findGoogleConnection(String providerAccountId) {
        return calendarConnectionRepository
                .findByProviderAndProviderAccountId(
                        CalendarProvider.GOOGLE,
                        providerAccountId
                )
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Google 계정 연결이 필요합니다."
                ));
    }

    private String refreshAccessTokenIfNeeded(CalendarConnection connection) {
        LocalDateTime expiresAt = connection.getAccessTokenExpiresAt();
        if (expiresAt == null
                || expiresAt.isAfter(LocalDateTime.now(ZoneOffset.UTC).plusSeconds(30))) {
            return connection.getAccessToken();
        }
        if (connection.getRefreshToken() == null || connection.getRefreshToken().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Google 연결을 갱신할 수 없습니다. 다시 연결해 주세요."
            );
        }

        GoogleOAuthTokenClient.RefreshedAccessToken refreshed =
                googleOAuthTokenClient.refresh(connection.getRefreshToken());
        connection.updateTokens(
                refreshed.accessToken(),
                null,
                refreshed.expiresAt()
        );
        calendarConnectionRepository.save(connection);
        return refreshed.accessToken();
    }
}
