package com.example.apply_helper.service;

import com.example.apply_helper.dto.FilterOptionsResponse;
import com.example.apply_helper.repository.InstitutionRepository;
import com.example.apply_helper.repository.JobCategoryGroupRepository;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FilterOptionsService {

    private static final Sort NAME_ASC = Sort.by(Sort.Direction.ASC, "name");
    private static final String OTHER_GROUP_CODE = "OTHER";

    private final InstitutionRepository institutionRepository;
    private final JobCategoryGroupRepository jobCategoryGroupRepository;

    public FilterOptionsService(
            InstitutionRepository institutionRepository,
            JobCategoryGroupRepository jobCategoryGroupRepository
    ) {
        this.institutionRepository = institutionRepository;
        this.jobCategoryGroupRepository = jobCategoryGroupRepository;
    }

    @Transactional(readOnly = true)
    public FilterOptionsResponse findAll() {
        return new FilterOptionsResponse(
                institutionRepository.findAllWithJobPostings().stream()
                        .map(institution -> new FilterOptionsResponse.OptionResponse(
                                institution.getId(), institution.getName()))
                        .toList(),
                jobCategoryGroupRepository.findAllByCodeNotOrderByDisplayOrderAsc(OTHER_GROUP_CODE).stream()
                        .map(group -> new FilterOptionsResponse.JobCategoryGroupOptionResponse(
                                group.getCode(), group.getName()))
                        .toList()
        );
    }
}
