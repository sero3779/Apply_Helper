package com.example.apply_helper.repository;

import com.example.apply_helper.entity.CalendarConnection;
import com.example.apply_helper.entity.CalendarSync;
import com.example.apply_helper.entity.RecruitmentEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CalendarSyncRepository
        extends JpaRepository<CalendarSync, Long> {

    boolean existsByCalendarConnectionAndRecruitmentEvent(
            CalendarConnection calendarConnection,
            RecruitmentEvent recruitmentEvent
    );

    List<CalendarSync> findByCalendarConnectionAndRecruitmentEvent_JobPosting_Id(
            CalendarConnection calendarConnection,
            Long jobPostingId
    );

    List<CalendarSync> findByCalendarConnection(CalendarConnection calendarConnection);
}
