package com.example.apply_helper.repository;

import com.example.apply_helper.dto.JobPostingSearchCondition;
import com.example.apply_helper.entity.Institution;
import com.example.apply_helper.entity.JobPosting;
import com.example.apply_helper.entity.JobPostingJobCategory;
import com.example.apply_helper.entity.RecruitmentEvent;
import com.example.apply_helper.enums.JobPostingSortType;
import com.example.apply_helper.enums.JobPostingTargetType;
import com.example.apply_helper.enums.RecruitmentEventType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Fetch;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Repository
public class JobPostingSearchRepositoryImpl implements JobPostingSearchRepository {

    private final EntityManager entityManager;

    public JobPostingSearchRepositoryImpl(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    @SuppressWarnings("unchecked")
    public List<JobPosting> search(JobPostingSearchCondition condition) {
        CriteriaBuilder criteriaBuilder = entityManager.getCriteriaBuilder();
        CriteriaQuery<JobPosting> query = criteriaBuilder.createQuery(JobPosting.class);
        Root<JobPosting> jobPosting = query.from(JobPosting.class);
        Fetch<JobPosting, Institution> institutionFetch = jobPosting.fetch("institution", JoinType.LEFT);
        Join<JobPosting, Institution> institution = (Join<JobPosting, Institution>) institutionFetch;
        List<Predicate> predicates = new ArrayList<>();

        if (condition.institutionId() != null) {
            predicates.add(criteriaBuilder.equal(institution.get("id"), condition.institutionId()));
        }
        if (!condition.jobCategoryGroupCodes().isEmpty()) {
            predicates.add(hasAnyJobCategoryGroup(
                    query,
                    criteriaBuilder,
                    jobPosting,
                    condition.jobCategoryGroupCodes()
            ));
        }
        if (!condition.targetTypes().isEmpty()) {
            predicates.add(hasAnyTargetType(query, criteriaBuilder, jobPosting, condition.targetTypes()));
        }
        if (condition.recruitingOnly()) {
            predicates.add(isRecruiting(query, criteriaBuilder, jobPosting, LocalDate.now()));
        }

        query.select(jobPosting)
                .where(predicates.toArray(Predicate[]::new))
                .orderBy(createOrders(query, criteriaBuilder, jobPosting, institution, condition.sortType()));

        return entityManager.createQuery(query).getResultList();
    }

    private Predicate hasAnyJobCategoryGroup(
            CriteriaQuery<JobPosting> query,
            CriteriaBuilder criteriaBuilder,
            Root<JobPosting> jobPosting,
            Set<String> groupCodes
    ) {
        Subquery<Integer> subquery = query.subquery(Integer.class);
        Root<JobPostingJobCategory> category = subquery.from(JobPostingJobCategory.class);
        subquery.select(criteriaBuilder.literal(1))
                .where(
                        criteriaBuilder.equal(category.get("jobPosting").get("id"), jobPosting.get("id")),
                        category.get("jobCategory").get("standardGroup").get("code").in(groupCodes)
                );
        return criteriaBuilder.exists(subquery);
    }

    private Predicate hasAnyTargetType(
            CriteriaQuery<JobPosting> query,
            CriteriaBuilder criteriaBuilder,
            Root<JobPosting> jobPosting,
            Set<JobPostingTargetType> targetTypes
    ) {
        Subquery<Integer> subquery = query.subquery(Integer.class);
        Root<JobPosting> targetPosting = subquery.from(JobPosting.class);
        Join<JobPosting, JobPostingTargetType> targetType = targetPosting.join("targetTypes");
        subquery.select(criteriaBuilder.literal(1))
                .where(
                        criteriaBuilder.equal(targetPosting.get("id"), jobPosting.get("id")),
                        targetType.in(targetTypes)
                );
        return criteriaBuilder.exists(subquery);
    }

    private Predicate isRecruiting(
            CriteriaQuery<JobPosting> query,
            CriteriaBuilder criteriaBuilder,
            Root<JobPosting> jobPosting,
            LocalDate today
    ) {
        Subquery<Integer> subquery = query.subquery(Integer.class);
        Root<RecruitmentEvent> event = subquery.from(RecruitmentEvent.class);
        Predicate startsByToday = criteriaBuilder.lessThanOrEqualTo(event.get("startDate"), today);
        Predicate hasNotEnded = criteriaBuilder.or(
                criteriaBuilder.greaterThanOrEqualTo(event.get("endDate"), today),
                criteriaBuilder.and(
                        criteriaBuilder.isNull(event.get("endDate")),
                        criteriaBuilder.equal(event.get("startDate"), today)
                )
        );
        subquery.select(criteriaBuilder.literal(1))
                .where(
                        criteriaBuilder.equal(event.get("jobPosting").get("id"), jobPosting.get("id")),
                        criteriaBuilder.equal(event.get("eventType"), RecruitmentEventType.APPLICATION),
                        startsByToday,
                        hasNotEnded
                );
        return criteriaBuilder.exists(subquery);
    }

    private List<Order> createOrders(
            CriteriaQuery<JobPosting> query,
            CriteriaBuilder criteriaBuilder,
            Root<JobPosting> jobPosting,
            Join<JobPosting, Institution> institution,
            JobPostingSortType sortType
    ) {
        Expression<?> sortExpression = switch (sortType) {
            case RECRUITMENT_COUNT -> totalRecruitmentCount(query, criteriaBuilder, jobPosting);
            case POPULARITY -> jobPosting.get("viewCount");
            case REAL_STARTING_SALARY -> criteriaBuilder.sum(
                    institution.<Long>get("baseSalary"),
                    institution.<Long>get("fixedAllowance")
            );
            case LATEST -> jobPosting.get("publishedDate");
        };

        Expression<Integer> nullRank = criteriaBuilder.<Integer>selectCase()
                .when(criteriaBuilder.isNull(sortExpression), 1)
                .otherwise(0);
        return List.of(
                criteriaBuilder.asc(nullRank),
                criteriaBuilder.desc(sortExpression),
                criteriaBuilder.desc(jobPosting.get("id"))
        );
    }

    private Expression<Long> totalRecruitmentCount(
            CriteriaQuery<JobPosting> query,
            CriteriaBuilder criteriaBuilder,
            Root<JobPosting> jobPosting
    ) {
        Subquery<Long> subquery = query.subquery(Long.class);
        Root<JobPostingJobCategory> category = subquery.from(JobPostingJobCategory.class);
        subquery.select(criteriaBuilder.sumAsLong(category.get("recruitmentCount")))
                .where(criteriaBuilder.equal(category.get("jobPosting").get("id"), jobPosting.get("id")));
        return criteriaBuilder.coalesce(subquery, 0L);
    }
}
