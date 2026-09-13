package com.example.apply_helper.client;

import com.example.apply_helper.entity.JobPosting;
import com.example.apply_helper.entity.RecruitmentEvent;
import com.example.apply_helper.enums.CalendarRangeMode;
import com.example.apply_helper.enums.RecruitmentEventType;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class GoogleCalendarClient {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final Pattern INTERVIEW_NUMBER = Pattern.compile("([1-9]차)");

    private final RestClient restClient;

    public GoogleCalendarClient() {
        this(RestClient.builder()
                .baseUrl("https://www.googleapis.com/calendar/v3")
                .build());
    }

    GoogleCalendarClient(RestClient restClient) {
        this.restClient = restClient;
    }

    public List<String> createEvents(
            String accessToken,
            RecruitmentEvent event,
            CalendarRangeMode rangeMode
    ) {
        if (rangeMode == CalendarRangeMode.START_END_ONLY
                && event.getEndDate() != null
                && event.getEndDate().isAfter(event.getStartDate())) {
            String endSuffix = event.getEventType() == RecruitmentEventType.APPLICATION
                    ? " 마감" : " 종료";
            return List.of(
                    createEvent(accessToken, createBoundaryRequest(event, false, " 시작")),
                    createEvent(accessToken, createBoundaryRequest(event, true, endSuffix))
            );
        }
        return List.of(createEvent(accessToken, createRequest(event)));
    }

    private String createEvent(String accessToken, Map<String, Object> request) {
        try {
            GoogleEventResponse response = restClient.post()
                    .uri("/calendars/primary/events")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(request)
                    .retrieve()
                    .body(GoogleEventResponse.class);

            if (response == null || response.id() == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Google Calendar 일정 ID를 받지 못했습니다."
                );
            }
            return response.id();
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 401) {
                throw new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Google 연결이 만료되었습니다. 다시 연결해 주세요."
                );
            }
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Google Calendar 일정 등록에 실패했습니다."
            );
        }
    }

    public void deleteEvent(String accessToken, String eventId) {
        try {
            restClient.delete()
                    .uri("/calendars/primary/events/{eventId}", eventId)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            if (status == 404 || status == 410) {
                return;
            }
            if (status == 401) {
                throw new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Google 연결이 만료되었습니다. 다시 연결해 주세요."
                );
            }
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Google Calendar 일정 삭제에 실패했습니다."
            );
        }
    }

    Map<String, Object> createRequest(RecruitmentEvent event) {
        JobPosting posting = event.getJobPosting();
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("summary", createSummary(event, posting, ""));

        String description = createDescription(posting);
        if (!description.isBlank()) {
            request.put("description", description);
        }

        if (event.getStartTime() == null) {
            LocalDate endDate = event.getEndDate() == null
                    ? event.getStartDate()
                    : event.getEndDate();
            request.put("start", Map.of("date", event.getStartDate().toString()));
            request.put("end", Map.of("date", endDate.plusDays(1).toString()));
            return request;
        }

        LocalDateTime start = LocalDateTime.of(event.getStartDate(), event.getStartTime());
        LocalDateTime end = event.getEndTime() == null
                ? start.plusHours(1)
                : LocalDateTime.of(
                        event.getEndDate() == null ? event.getStartDate() : event.getEndDate(),
                        event.getEndTime()
                );
        request.put("start", dateTime(start));
        request.put("end", dateTime(end));
        return request;
    }

    private Map<String, Object> createBoundaryRequest(
            RecruitmentEvent event,
            boolean endBoundary,
            String suffix
    ) {
        JobPosting posting = event.getJobPosting();
        LocalDate date = endBoundary ? event.getEndDate() : event.getStartDate();
        var time = endBoundary ? event.getEndTime() : event.getStartTime();

        Map<String, Object> request = new LinkedHashMap<>();
        request.put("summary", createSummary(event, posting, suffix));
        String description = createDescription(posting);
        if (!description.isBlank()) {
            request.put("description", description);
        }

        if (time == null) {
            request.put("start", Map.of("date", date.toString()));
            request.put("end", Map.of("date", date.plusDays(1).toString()));
        } else {
            LocalDateTime start = LocalDateTime.of(date, time);
            request.put("start", dateTime(start));
            request.put("end", dateTime(start.plusHours(1)));
        }
        return request;
    }

    private String createSummary(RecruitmentEvent event, JobPosting posting, String suffix) {
        return "[" + posting.getInstitution().getName() + "] - "
                + shortEventName(event) + suffix;
    }

    private String shortEventName(RecruitmentEvent event) {
        return switch (event.getEventType()) {
            case APPLICATION -> "지원서 접수";
            case DOCUMENT_RESULT -> "서류 발표";
            case WRITTEN_EXAM -> "필기 시험";
            case WRITTEN_RESULT -> "필기 발표";
            case INTERVIEW -> interviewName(event.getStageName(), false);
            case INTERVIEW_RESULT -> interviewName(event.getStageName(), true);
            case FINAL_RESULT -> "최종 발표";
        };
    }

    private String interviewName(String stageName, boolean result) {
        String suffix = result ? "면접 발표" : "면접";
        if (stageName == null || stageName.isBlank()) {
            return suffix;
        }
        Matcher matcher = INTERVIEW_NUMBER.matcher(stageName);
        if (matcher.find()) {
            return matcher.group(1) + " " + suffix;
        }
        if (!result) {
            if (stageName.contains("실무")) return "실무 면접";
            if (stageName.contains("심층")) return "심층 면접";
            if (stageName.contains("임원")) return "임원 면접";
        }
        return suffix;
    }

    private String createDescription(JobPosting posting) {
        StringBuilder description = new StringBuilder();
        if (posting.getSourceUrl() != null && !posting.getSourceUrl().isBlank()) {
            description.append("채용공고: ").append(posting.getSourceUrl());
        }
        if (posting.getApplicationUrl() != null && !posting.getApplicationUrl().isBlank()) {
            if (!description.isEmpty()) {
                description.append('\n');
            }
            description.append("지원하기: ").append(posting.getApplicationUrl());
        }
        return description.toString();
    }

    private Map<String, String> dateTime(LocalDateTime dateTime) {
        return Map.of(
                "dateTime", dateTime.atZone(SEOUL)
                        .format(DateTimeFormatter.ISO_OFFSET_DATE_TIME),
                "timeZone", SEOUL.getId()
        );
    }

    private record GoogleEventResponse(String id) {
    }
}
