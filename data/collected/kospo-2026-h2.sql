BEGIN;

INSERT INTO job_category (name)
SELECT category.name
FROM (VALUES ('사무'), ('기계'), ('전기'), ('화학'), ('토목'), ('건축')) AS category(name)
WHERE NOT EXISTS (
    SELECT 1 FROM job_category existing WHERE existing.name = category.name
);

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id
      INTO institution_id_value
      FROM institution
     WHERE alio_institution_code = 'C0043';

    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '한국남부발전 기관을 찾을 수 없습니다.';
    END IF;

    SELECT id
      INTO posting_id_value
      FROM job_posting
     WHERE institution_id = institution_id_value
       AND title = '2026년 하반기 신입사원 및 별정직 채용공고';

    IF posting_id_value IS NOT NULL THEN
        RAISE NOTICE '이미 등록된 공고입니다. id=%', posting_id_value;
        RETURN;
    END IF;

    INSERT INTO job_posting (
        institution_id,
        title,
        thumbnail_url,
        requires_cover_letter,
        published_date,
        source_url,
        application_url,
        view_count
    ) VALUES (
        institution_id_value,
        '2026년 하반기 신입사원 및 별정직 채용공고',
        NULL,
        FALSE,
        DATE '2026-09-11',
        'https://kospo.machuda.kr/applicant/8/job-notice/detail?projectId=51',
        'https://kospo.machuda.kr/applicant/8/job-notice/detail?projectId=51',
        0
    ) RETURNING id INTO posting_id_value;

    INSERT INTO job_posting_target (job_posting_id, target_type)
    VALUES
        (posting_id_value, 'GENERAL'),
        (posting_id_value, 'UNIVERSITY_GRADUATE');

    INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
    SELECT posting_id_value, matched.id, category.recruitment_count
    FROM (
        VALUES
            ('사무', 10),
            ('기계', 15),
            ('전기', 15),
            ('화학', 6),
            ('토목', 2),
            ('건축', 1)
    ) AS category(name, recruitment_count)
    CROSS JOIN LATERAL (
        SELECT id
        FROM job_category
        WHERE name = category.name
        ORDER BY id
        LIMIT 1
    ) AS matched;

    INSERT INTO recruitment_event (
        job_posting_id,
        event_type,
        stage_number,
        stage_name,
        start_date,
        start_time,
        end_date,
        end_time,
        display_order
    ) VALUES
        (posting_id_value, 'APPLICATION', NULL, '지원서 접수', DATE '2026-09-18', TIME '10:00', DATE '2026-09-28', TIME '12:00', 1),
        (posting_id_value, 'DOCUMENT_RESULT', 1, '필기 대상자 발표', DATE '2026-10-07', NULL, NULL, NULL, 2),
        (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-18', NULL, NULL, NULL, 3),
        (posting_id_value, 'WRITTEN_RESULT', 2, '면접 대상자 발표', DATE '2026-10-23', NULL, NULL, NULL, 4),
        (posting_id_value, 'INTERVIEW', 3, '면접전형', DATE '2026-11-02', NULL, DATE '2026-11-04', NULL, 5),
        (posting_id_value, 'FINAL_RESULT', 3, '최종합격자 발표', DATE '2026-12-11', NULL, NULL, NULL, 6);

    RAISE NOTICE '한국남부발전 공고 등록 완료. id=%', posting_id_value;
END
$apply_helper$;

COMMIT;
