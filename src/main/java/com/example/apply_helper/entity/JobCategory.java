package com.example.apply_helper.entity;

import jakarta.persistence.*;

@Entity
public class JobCategory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "standard_group_code", insertable = false, updatable = false)
    private JobCategoryGroup standardGroup;

    protected JobCategory() {
    }

    public JobCategory(String name) {
        this.name = name;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public JobCategoryGroup getStandardGroup() {
        return standardGroup;
    }
}
