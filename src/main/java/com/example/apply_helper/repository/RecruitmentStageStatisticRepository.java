package com.example.apply_helper.repository;

import com.example.apply_helper.entity.RecruitmentStageStatistic;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RecruitmentStageStatisticRepository
        extends JpaRepository<RecruitmentStageStatistic, Long> {

    List<RecruitmentStageStatistic> findByJobPosting_Id(Long jobPostingId);
}