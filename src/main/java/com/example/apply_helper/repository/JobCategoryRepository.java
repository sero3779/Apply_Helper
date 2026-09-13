package com.example.apply_helper.repository;

import com.example.apply_helper.entity.JobCategory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface JobCategoryRepository
        extends JpaRepository<JobCategory, Long> {

    Optional<JobCategory> findByNameIgnoreCase(String name);
}
