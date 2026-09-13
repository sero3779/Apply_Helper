package com.example.apply_helper.repository;

import com.example.apply_helper.entity.JobCategoryGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface JobCategoryGroupRepository extends JpaRepository<JobCategoryGroup, String> {

    List<JobCategoryGroup> findAllByCodeNotOrderByDisplayOrderAsc(String excludedCode);
}
