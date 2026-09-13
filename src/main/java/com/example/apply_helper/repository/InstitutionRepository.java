package com.example.apply_helper.repository;

import com.example.apply_helper.entity.Institution;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface InstitutionRepository
        extends JpaRepository<Institution, Long> {

    @Query("select distinct institution from JobPosting posting join posting.institution institution order by institution.name")
    List<Institution> findAllWithJobPostings();
}
