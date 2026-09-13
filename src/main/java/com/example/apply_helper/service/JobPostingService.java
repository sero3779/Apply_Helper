package com.example.apply_helper.service;

import com.example.apply_helper.dto.JobPostingDetailResponse;
import com.example.apply_helper.dto.JobPostingDetailResponse.JobCategoryResponse;
import com.example.apply_helper.dto.JobPostingDetailResponse.RecruitmentEventResponse;
import com.example.apply_helper.dto.JobPostingDetailResponse.SalaryResponse;
import com.example.apply_helper.dto.JobPostingDetailResponse.StageStatisticResponse;
import com.example.apply_helper.dto.JobPostingListResponse;
import com.example.apply_helper.dto.JobPostingSearchCondition;
import com.example.apply_helper.entity.Institution;
import com.example.apply_helper.entity.JobPosting;
import com.example.apply_helper.entity.RecruitmentEvent;
import com.example.apply_helper.enums.RecruitmentEventType;
import com.example.apply_helper.repository.JobPostingJobCategoryRepository;
import com.example.apply_helper.repository.JobPostingRepository;
import com.example.apply_helper.repository.RecruitmentEventRepository;
import com.example.apply_helper.repository.RecruitmentStageStatisticRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class JobPostingService {

    private final JobPostingRepository jobPostingRepository;
    private final JobPostingJobCategoryRepository jobPostingJobCategoryRepository;
    private final RecruitmentEventRepository recruitmentEventRepository;
    private final RecruitmentStageStatisticRepository recruitmentStageStatisticRepository;

    public JobPostingService(
            JobPostingRepository jobPostingRepository,
            JobPostingJobCategoryRepository jobPostingJobCategoryRepository,
            RecruitmentEventRepository recruitmentEventRepository,
            RecruitmentStageStatisticRepository recruitmentStageStatisticRepository
    ) {
        this.jobPostingRepository = jobPostingRepository;
        this.jobPostingJobCategoryRepository = jobPostingJobCategoryRepository;
        this.recruitmentEventRepository = recruitmentEventRepository;
        this.recruitmentStageStatisticRepository = recruitmentStageStatisticRepository;
    }

    @Transactional(readOnly = true)
    public List<JobPostingListResponse> findAll(JobPostingSearchCondition condition) {
        List<JobPosting> jobPostings = jobPostingRepository.search(condition);
        if (jobPostings.isEmpty()) {
            return List.of();
        }

        Map<Long, RecruitmentEvent> applicationEvents = recruitmentEventRepository
                .findByJobPosting_IdInAndEventTypeOrderByDisplayOrderAsc(
                        jobPostings.stream().map(JobPosting::getId).toList(),
                        RecruitmentEventType.APPLICATION
                )
                .stream()
                .collect(Collectors.toMap(
                        event -> event.getJobPosting().getId(),
                        Function.identity(),
                        (first, ignored) -> first
                ));

        return jobPostings.stream()
                .map(jobPosting -> {
                    RecruitmentEvent applicationEvent = applicationEvents.get(jobPosting.getId());
                    return new JobPostingListResponse(
                        jobPosting.getId(),
                        jobPosting.getInstitution().getName(),
                        jobPosting.getTitle(),
                        jobPosting.getThumbnailUrl(),
                        jobPosting.getPublishedDate(),
                        jobPosting.getViewCount(),
                        applicationEvent == null ? null : applicationEvent.getStartDate(),
                        applicationEvent == null ? null : applicationEvent.getEndDate()
                    );
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public JobPostingDetailResponse findById(Long id) {
        JobPosting jobPosting = jobPostingRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "공고를 찾을 수 없습니다."));

        List<JobCategoryResponse> jobCategories = jobPostingJobCategoryRepository.findByJobPosting_Id(id)
                .stream()
                .map(category -> new JobCategoryResponse(
                        category.getJobCategory().getId(),
                        category.getJobCategory().getName(),
                        category.getRecruitmentCount()
                ))
                .toList();

        List<RecruitmentEventResponse> recruitmentEvents = recruitmentEventRepository
                .findByJobPosting_IdOrderByDisplayOrderAsc(id)
                .stream()
                .map(event -> new RecruitmentEventResponse(
                        event.getId(),
                        event.getEventType(),
                        event.getStageNumber(),
                        event.getStageName(),
                        event.getStartDate(),
                        event.getStartTime(),
                        event.getEndDate(),
                        event.getEndTime(),
                        event.getDisplayOrder()
                ))
                .toList();

        List<StageStatisticResponse> stageStatistics = recruitmentStageStatisticRepository
                .findByJobPosting_Id(id)
                .stream()
                .map(statistic -> new StageStatisticResponse(
                        statistic.getId(),
                        statistic.getStageType(),
                        statistic.getStageNumber(),
                        statistic.getStageName(),
                        statistic.getApplicantCount(),
                        statistic.getParticipantCount(),
                        statistic.getPassedCount()
                ))
                .toList();

        Institution institution = jobPosting.getInstitution();
        SalaryResponse salary = institution == null ? null : new SalaryResponse(
                institution.getSalaryBaseYear(),
                institution.getBaseSalary(),
                institution.getFixedAllowance(),
                institution.getPerformanceAllowance(),
                institution.getWelfareBenefit(),
                institution.getPerformanceBonus(),
                institution.getManagementEvaluationBonus(),
                institution.getTotalStartingSalary(),
                institution.getRealStartingSalary()
        );

        return new JobPostingDetailResponse(
                jobPosting.getId(),
                institution == null ? null : institution.getId(),
                institution == null ? null : institution.getName(),
                jobPosting.getTitle(),
                jobPosting.getThumbnailUrl(),
                jobPosting.getRequiresCoverLetter(),
                jobPosting.getPublishedDate(),
                jobPosting.getSourceUrl(),
                jobPosting.getApplicationUrl(),
                jobPosting.getViewCount(),
                jobPosting.getTargetTypes() == null ? Set.of() : Set.copyOf(jobPosting.getTargetTypes()),
                jobCategories,
                recruitmentEvents,
                salary,
                stageStatistics
        );
    }
}
