package com.example.apply_helper.service;

import com.example.apply_helper.dto.AdminJobPostingRequest;
import com.example.apply_helper.dto.AdminJobPostingResponse;
import com.example.apply_helper.dto.AdminOptionsResponse;
import com.example.apply_helper.entity.Institution;
import com.example.apply_helper.entity.JobCategory;
import com.example.apply_helper.entity.JobPosting;
import com.example.apply_helper.entity.JobPostingJobCategory;
import com.example.apply_helper.entity.RecruitmentEvent;
import com.example.apply_helper.enums.JobPostingTargetType;
import com.example.apply_helper.enums.RecruitmentEventType;
import com.example.apply_helper.repository.InstitutionRepository;
import com.example.apply_helper.repository.JobCategoryRepository;
import com.example.apply_helper.repository.JobPostingJobCategoryRepository;
import com.example.apply_helper.repository.JobPostingRepository;
import com.example.apply_helper.repository.RecruitmentEventRepository;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class AdminJobPostingService {

    private static final Sort NAME_ASC = Sort.by(Sort.Direction.ASC, "name");

    private final InstitutionRepository institutionRepository;
    private final JobPostingRepository jobPostingRepository;
    private final JobCategoryRepository jobCategoryRepository;
    private final JobPostingJobCategoryRepository jobPostingJobCategoryRepository;
    private final RecruitmentEventRepository recruitmentEventRepository;

    public AdminJobPostingService(
            InstitutionRepository institutionRepository,
            JobPostingRepository jobPostingRepository,
            JobCategoryRepository jobCategoryRepository,
            JobPostingJobCategoryRepository jobPostingJobCategoryRepository,
            RecruitmentEventRepository recruitmentEventRepository
    ) {
        this.institutionRepository = institutionRepository;
        this.jobPostingRepository = jobPostingRepository;
        this.jobCategoryRepository = jobCategoryRepository;
        this.jobPostingJobCategoryRepository = jobPostingJobCategoryRepository;
        this.recruitmentEventRepository = recruitmentEventRepository;
    }

    @Transactional(readOnly = true)
    public AdminOptionsResponse findOptions() {
        return new AdminOptionsResponse(
                institutionRepository.findAll(NAME_ASC).stream()
                        .map(institution -> new AdminOptionsResponse.InstitutionOption(
                                institution.getId(), institution.getName()))
                        .toList(),
                jobCategoryRepository.findAll(NAME_ASC).stream()
                        .map(JobCategory::getName)
                        .toList()
        );
    }

    @Transactional
    public AdminJobPostingResponse create(AdminJobPostingRequest request) {
        Institution institution = institutionRepository.findById(request.institutionId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "선택한 기관을 찾을 수 없습니다."));

        List<AdminJobPostingRequest.RecruitmentEventInput> eventInputs = request.recruitmentEvents();
        if (eventInputs.stream().noneMatch(input -> input.eventType() == RecruitmentEventType.APPLICATION)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "지원서 접수 일정을 하나 입력해 주세요.");
        }
        validateEvents(eventInputs);

        JobPosting jobPosting = jobPostingRepository.save(new JobPosting(
                institution,
                request.title().trim(),
                nullableText(request.sourceUrl()),
                nullableText(request.applicationUrl()),
                Set.of(JobPostingTargetType.GENERAL, JobPostingTargetType.UNIVERSITY_GRADUATE)
        ));

        saveJobCategories(jobPosting, request.jobCategories());
        saveRecruitmentEvents(jobPosting, eventInputs);

        return new AdminJobPostingResponse(jobPosting.getId(), "채용공고를 등록했습니다.");
    }

    private void saveJobCategories(
            JobPosting jobPosting,
            List<AdminJobPostingRequest.JobCategoryInput> inputs
    ) {
        if (inputs == null || inputs.isEmpty()) {
            return;
        }

        Set<String> names = new HashSet<>();
        for (AdminJobPostingRequest.JobCategoryInput input : inputs) {
            String name = input.name().trim();
            if (!names.add(name.toLowerCase())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "같은 모집 직무가 중복되었습니다: " + name);
            }

            JobCategory category = jobCategoryRepository.findByNameIgnoreCase(name)
                    .orElseGet(() -> jobCategoryRepository.save(new JobCategory(name)));
            jobPostingJobCategoryRepository.save(new JobPostingJobCategory(
                    jobPosting, category, input.recruitmentCount()));
        }
    }

    private void saveRecruitmentEvents(
            JobPosting jobPosting,
            List<AdminJobPostingRequest.RecruitmentEventInput> inputs
    ) {
        for (int index = 0; index < inputs.size(); index++) {
            AdminJobPostingRequest.RecruitmentEventInput input = inputs.get(index);
            recruitmentEventRepository.save(new RecruitmentEvent(
                    jobPosting,
                    input.eventType(),
                    input.stageNumber(),
                    input.stageName().trim(),
                    input.startDate(),
                    input.startTime(),
                    input.endDate(),
                    input.endTime(),
                    index + 1
            ));
        }
    }

    private void validateEvents(List<AdminJobPostingRequest.RecruitmentEventInput> inputs) {
        for (AdminJobPostingRequest.RecruitmentEventInput input : inputs) {
            if (input.endDate() != null && input.endDate().isBefore(input.startDate())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, input.stageName() + "의 종료일이 시작일보다 빠릅니다.");
            }
        }
    }

    private String nullableText(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
