package com.example.apply_helper.repository;

import com.example.apply_helper.entity.RecruitmentEvent;
import com.example.apply_helper.enums.RecruitmentEventType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;

import java.util.Collection;
import java.util.List;

public interface RecruitmentEventRepository
        extends JpaRepository<RecruitmentEvent, Long> {

    List<RecruitmentEvent> findByJobPosting_IdOrderByDisplayOrderAsc(Long jobPostingId);

    List<RecruitmentEvent> findByJobPosting_IdInAndEventTypeOrderByDisplayOrderAsc(
            Collection<Long> jobPostingIds,
            RecruitmentEventType eventType
    );

    @EntityGraph(attributePaths = {"jobPosting", "jobPosting.institution"})
    List<RecruitmentEvent> findWithJobPostingByJobPosting_IdOrderByDisplayOrderAsc(Long jobPostingId);
}
