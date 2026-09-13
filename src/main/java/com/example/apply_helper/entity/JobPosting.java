package com.example.apply_helper.entity;

import com.example.apply_helper.enums.JobPostingTargetType;
import jakarta.persistence.*;

import java.time.LocalDate;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
public class JobPosting {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "institution_id")
    private Institution institution;

    private String title;
    private String thumbnailUrl;
    private Boolean requiresCoverLetter;
    private LocalDate publishedDate;
    private String sourceUrl;
    private String applicationUrl;
    private Long viewCount;

    @ElementCollection
    @CollectionTable(
            name = "job_posting_target",
            joinColumns = @JoinColumn(name = "job_posting_id")
    )
    @Column(name = "target_type")
    @Enumerated(EnumType.STRING)
    private Set<JobPostingTargetType> targetTypes;

    protected JobPosting() {
    }

    public JobPosting(
            Institution institution,
            String title,
            String sourceUrl,
            String applicationUrl,
            Set<JobPostingTargetType> targetTypes
    ) {
        this.institution = institution;
        this.title = title;
        this.sourceUrl = sourceUrl;
        this.applicationUrl = applicationUrl;
        this.targetTypes = targetTypes == null ? new LinkedHashSet<>() : new LinkedHashSet<>(targetTypes);
        this.requiresCoverLetter = false;
        this.viewCount = 0L;
    }

    public Long getId() {
        return id;
    }

    public Institution getInstitution() {
        return institution;
    }

    public String getTitle() {
        return title;
    }

    public String getThumbnailUrl() {
        return thumbnailUrl;
    }

    public LocalDate getPublishedDate() {
        return publishedDate;
    }

    public Long getViewCount() {
        return viewCount;
    }

    public Boolean getRequiresCoverLetter() {
        return requiresCoverLetter;
    }

    public String getSourceUrl() {
        return sourceUrl;
    }

    public String getApplicationUrl() {
        return applicationUrl;
    }

    public Set<JobPostingTargetType> getTargetTypes() {
        return targetTypes;
    }
}
