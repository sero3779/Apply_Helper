package com.example.apply_helper.entity;

import jakarta.persistence.*;

@Entity
public class Institution {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    private Integer salaryBaseYear;
    private Long baseSalary;
    private Long fixedAllowance;
    private Long performanceAllowance;
    private Long welfareBenefit;
    private Long performanceBonus;
    private Long managementEvaluationBonus;
    private Long totalStartingSalary;

    protected Institution() {
    }

    public String getName() {
        return name;
    }

    public Long getId() {
        return id;
    }

    public Integer getSalaryBaseYear() {
        return salaryBaseYear;
    }

    public Long getBaseSalary() {
        return baseSalary;
    }

    public Long getFixedAllowance() {
        return fixedAllowance;
    }

    public Long getPerformanceAllowance() {
        return performanceAllowance;
    }

    public Long getWelfareBenefit() {
        return welfareBenefit;
    }

    public Long getPerformanceBonus() {
        return performanceBonus;
    }

    public Long getManagementEvaluationBonus() {
        return managementEvaluationBonus;
    }

    public Long getTotalStartingSalary() {
        return totalStartingSalary;
    }

    public Long getRealStartingSalary() {
        if (baseSalary == null || fixedAllowance == null) {
            return null;
        }
        return baseSalary + fixedAllowance;
    }
}
