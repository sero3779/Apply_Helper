BEGIN;

INSERT INTO job_category (name)
SELECT category.name
FROM (VALUES
    ('건축'),
    ('경영'),
    ('경영기획'),
    ('경제'),
    ('계측'),
    ('글로벌'),
    ('기계'),
    ('기업평가(경영)'),
    ('기업평가(기술)'),
    ('디지털'),
    ('로봇-기계'),
    ('문헌정보'),
    ('바이오'),
    ('법정'),
    ('비상경계'),
    ('빅데이터·AI'),
    ('사무'),
    ('산업공학'),
    ('상경계'),
    ('설비'),
    ('원자력'),
    ('인간공학'),
    ('인공지능'),
    ('일반'),
    ('일반행정'),
    ('전기'),
    ('전산'),
    ('전산(AI인재)'),
    ('전자'),
    ('지질'),
    ('채권관리·준법지원'),
    ('토목'),
    ('토목-건축'),
    ('토목-교통'),
    ('토목-일반'),
    ('통계금융공학'),
    ('통신'),
    ('화공'),
    ('회계'),
    ('AI'),
    ('AI인재'),
    ('ICT'),
    ('IT'),
    ('IT 개발운영'),
    ('IT전산')
) AS category(name)
WHERE NOT EXISTS (SELECT 1 FROM job_category existing WHERE lower(existing.name) = lower(category.name));

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0183' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 한국도로공사';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '2026년 하반기 한국도로공사 일반직 신입(인턴)사원 채용 공고' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '2026년 하반기 한국도로공사 일반직 신입(인턴)사원 채용 공고', NULL, FALSE,
            NULL, 'https://ex.cairos.co.kr/ex/1459/Recruit/RecruitView.aspx', 'https://ex.cairos.co.kr/ex/1459/Recruit/RecruitView.aspx', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('경영', 10),
                ('법정', 7),
                ('AI인재', 6),
                ('토목-일반', 10),
                ('토목-교통', 8),
                ('전기', 5),
                ('기계', 3),
                ('설비', 2),
                ('전산(AI인재)', 3),
                ('전자', 2)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '원서접수', DATE '2026-09-15', TIME '10:00', DATE '2026-09-22', TIME '15:00', 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표', DATE '2026-10-08', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-24', NULL, NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기전형 합격자 발표', DATE '2026-11-02', NULL, NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW', 3, '면접전형', DATE '2026-11-11', NULL, DATE '2026-11-13', NULL, 5),
                (posting_id_value, 'FINAL_RESULT', 4, '최종합격자 발표', DATE '2026-11-23', NULL, NULL, NULL, 6);
        RAISE NOTICE '등록 완료: 한국도로공사';
    ELSE
        RAISE NOTICE '이미 등록됨: 한국도로공사';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0248' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 한국전력기술주식회사';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '2026년도 하반기 정규직(대졸수준) 채용' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '2026년도 하반기 정규직(대졸수준) 채용', NULL, FALSE,
            DATE '2026-09-07', 'https://kepco-enc.cairos.co.kr/kepco-enc/1464/Recruit/RecruitView.aspx', 'https://kepco-enc.cairos.co.kr/kepco-enc/1464/Recruit/RecruitView.aspx', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('사무', 6),
                ('기계', 21),
                ('전기', 17),
                ('토목', 9),
                ('계측', 7),
                ('원자력', 7),
                ('산업공학', 7),
                ('건축', 6),
                ('전산', 6),
                ('문헌정보', 1),
                ('화공', 1),
                ('인간공학', 1),
                ('지질', 1)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '입사지원서 접수', DATE '2026-09-14', NULL, DATE '2026-09-22', NULL, 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표', DATE '2026-10-14', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-24', NULL, NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기전형 합격자 발표', DATE '2026-11-05', NULL, NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW', 3, '면접전형', DATE '2026-11-16', NULL, DATE '2026-11-20', NULL, 5),
                (posting_id_value, 'FINAL_RESULT', 4, '최종합격자 발표', DATE '2026-12-07', NULL, NULL, NULL, 6);
        RAISE NOTICE '등록 완료: 한국전력기술주식회사';
    ELSE
        RAISE NOTICE '이미 등록됨: 한국전력기술주식회사';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE name IN ('(주)코스콤', '코스콤') ORDER BY id LIMIT 1;
    IF institution_id_value IS NULL THEN
        INSERT INTO institution (name) VALUES ('(주)코스콤')
        RETURNING id INTO institution_id_value;
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '2026년 하반기 신입직원 채용 공고' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '2026년 하반기 신입직원 채용 공고', NULL, FALSE,
            NULL, 'https://koscom.applyin.co.kr/jobs/23175', 'https://koscom.applyin.co.kr/jobs/23175', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('IT', NULL),
                ('경영', NULL)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '지원서 접수', DATE '2026-09-07', NULL, DATE '2026-09-21', NULL, 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표', DATE '2026-10-16', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '온라인 전공필기시험', DATE '2026-10-24', NULL, NULL, NULL, 3);
        RAISE NOTICE '등록 완료: (주)코스콤';
    ELSE
        RAISE NOTICE '이미 등록됨: (주)코스콤';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0091' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 신용보증기금';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '2026년도 하반기 신용보증기금 신입직원 채용' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '2026년도 하반기 신용보증기금 신입직원 채용', NULL, FALSE,
            NULL, 'https://kodit.saramin.co.kr/service/kodit/3936/applicant/apply/recruit_default.asp', 'https://kodit.saramin.co.kr/service/kodit/3936/applicant/apply/recruit_default.asp', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('상경계', 30),
                ('비상경계', 6),
                ('인공지능', 6),
                ('ICT', 9)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '원서접수', DATE '2026-09-02', NULL, DATE '2026-09-16', TIME '16:00', 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표', DATE '2026-10-02', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-17', NULL, NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기전형 합격자 발표', DATE '2026-10-30', NULL, NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW', 3, '면접전형', DATE '2026-11-16', NULL, DATE '2026-11-27', NULL, 5);
        RAISE NOTICE '등록 완료: 신용보증기금';
    ELSE
        RAISE NOTICE '이미 등록됨: 신용보증기금';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0147' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 한국가스공사';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '2026년 하반기 일반직 신입 채용 공고문' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '2026년 하반기 일반직 신입 채용 공고문', NULL, FALSE,
            NULL, 'https://kogas.incruit.com/hire/viewhire.asp?projectid=107', 'https://kogas.incruit.com/hire/viewhire.asp?projectid=107', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('경영', 13),
                ('경제', 2),
                ('회계', 6),
                ('기계', 46),
                ('전기', 32),
                ('화공', 16),
                ('토목', 7),
                ('건축', 2),
                ('전산', 4)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '지원서 접수', DATE '2026-09-08', TIME '17:00', DATE '2026-09-15', TIME '17:00', 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표', DATE '2026-10-02', TIME '17:00', NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-18', NULL, NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기전형 합격자 발표', DATE '2026-10-26', TIME '17:00', NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW', 3, '면접전형', DATE '2026-11-10', NULL, DATE '2026-11-12', NULL, 5),
                (posting_id_value, 'INTERVIEW_RESULT', 3, '면접전형 합격자 발표', DATE '2026-11-20', TIME '17:00', NULL, NULL, 6);
        RAISE NOTICE '등록 완료: 한국가스공사';
    ELSE
        RAISE NOTICE '이미 등록됨: 한국가스공사';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0415' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 한국장학재단';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '한국장학재단 2026년 하반기 종합직 채용' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '한국장학재단 2026년 하반기 종합직 채용', NULL, FALSE,
            DATE '2026-09-01', 'https://kosaf.scout.co.kr/jobinfo/jobinfo_view.asp?ID=1041', 'https://kosaf.scout.co.kr/jobinfo/jobinfo_view.asp?ID=1041', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('일반행정', 8),
                ('IT 개발운영', 4)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '지원서 접수', DATE '2026-09-01', NULL, DATE '2026-09-15', TIME '17:00', 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표', DATE '2026-10-02', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-18', NULL, NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기전형 합격자 발표', DATE '2026-10-30', NULL, NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW', 3, '실무면접', DATE '2026-11-09', NULL, DATE '2026-11-10', NULL, 5),
                (posting_id_value, 'INTERVIEW_RESULT', 3, '실무면접 합격자 발표', DATE '2026-11-20', NULL, NULL, NULL, 6),
                (posting_id_value, 'INTERVIEW', 3, '심층면접', DATE '2026-11-25', NULL, NULL, NULL, 7),
                (posting_id_value, 'FINAL_RESULT', 4, '최종합격자 발표', DATE '2026-12-04', NULL, NULL, NULL, 8);
        RAISE NOTICE '등록 완료: 한국장학재단';
    ELSE
        RAISE NOTICE '이미 등록됨: 한국장학재단';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0105' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 인천국제공항공사';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '인천국제공항공사 2026년 신입직원 채용공고' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '인천국제공항공사 2026년 신입직원 채용공고', NULL, FALSE,
            DATE '2026-09-01', 'https://airport.incruit.com/hire/viewhire.asp?projectid=102', 'https://airport.incruit.com/hire/viewhire.asp?projectid=102', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('사무', 7),
                ('건축', 2),
                ('기계', 5),
                ('전기', 4),
                ('전산', 2),
                ('통신', 7),
                ('토목', 1)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '입사지원서 접수', DATE '2026-09-08', NULL, DATE '2026-09-15', TIME '10:00', 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표(예정)', DATE '2026-09-23', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-04', NULL, NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기전형 합격자 발표(예정)', DATE '2026-10-07', NULL, NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW', 3, '1차 면접전형', DATE '2026-10-20', NULL, DATE '2026-10-23', NULL, 5),
                (posting_id_value, 'INTERVIEW_RESULT', 3, '1차 면접전형 합격자 발표(예정)', DATE '2026-10-28', NULL, NULL, NULL, 6),
                (posting_id_value, 'INTERVIEW', 3, '2차 면접전형(예정)', DATE '2026-11-03', NULL, NULL, NULL, 7),
                (posting_id_value, 'FINAL_RESULT', 4, '최종합격자 발표(예정)', DATE '2026-11-05', NULL, NULL, NULL, 8);
        RAISE NOTICE '등록 완료: 인천국제공항공사';
    ELSE
        RAISE NOTICE '이미 등록됨: 인천국제공항공사';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0210' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 한국산업은행';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '한국산업은행 2027년 5급 신입행원(일반) 채용공고' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '한국산업은행 2027년 5급 신입행원(일반) 채용공고', NULL, FALSE,
            NULL, 'https://kdb.incruit.com', 'https://kdb.incruit.com', 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('경영', 35),
                ('경제', 27),
                ('IT', 10),
                ('AI', 8),
                ('로봇-기계', 4),
                ('토목-건축', 3),
                ('바이오', 3)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '지원서 접수', DATE '2026-08-31', TIME '17:00', DATE '2026-09-14', TIME '16:00', 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류심사 합격자 발표', DATE '2026-09-29', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기시험', DATE '2026-10-24', NULL, NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기시험 합격자 발표', DATE '2026-10-30', NULL, NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW_RESULT', 3, '1차 면접 합격자 발표', DATE '2026-11-17', NULL, NULL, NULL, 5),
                (posting_id_value, 'FINAL_RESULT', 4, '채용예정자 발표', DATE '2026-12-02', NULL, NULL, NULL, 6);
        RAISE NOTICE '등록 완료: 한국산업은행';
    ELSE
        RAISE NOTICE '이미 등록됨: 한국산업은행';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0127' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 중소기업은행';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = 'IBK 기업은행 2026년 하반기 신입행원 채용공고' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, 'IBK 기업은행 2026년 하반기 신입행원 채용공고', NULL, FALSE,
            NULL, NULL, NULL, 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('일반', 95),
                ('디지털', 5),
                ('IT', 25)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '지원서 접수', DATE '2026-08-28', NULL, DATE '2026-09-14', TIME '10:00', 1),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-17', NULL, NULL, NULL, 2);
        RAISE NOTICE '등록 완료: 중소기업은행';
    ELSE
        RAISE NOTICE '이미 등록됨: 중소기업은행';
    END IF;
END
$apply_helper$;

DO $apply_helper$
DECLARE
    institution_id_value bigint;
    posting_id_value bigint;
BEGIN
    SELECT id INTO institution_id_value FROM institution
     WHERE alio_institution_code = 'C0130' LIMIT 1;
    IF institution_id_value IS NULL THEN
        RAISE EXCEPTION '기관을 찾을 수 없습니다: 중소벤처기업진흥공단';
    END IF;
    SELECT id INTO posting_id_value FROM job_posting
     WHERE institution_id = institution_id_value AND title = '2026년 하반기 중소벤처기업진흥공단 채용 공고' LIMIT 1;
    IF posting_id_value IS NULL THEN
        INSERT INTO job_posting (
            institution_id, title, thumbnail_url, requires_cover_letter,
            published_date, source_url, application_url, view_count
        ) VALUES (
            institution_id_value, '2026년 하반기 중소벤처기업진흥공단 채용 공고', NULL, FALSE,
            DATE '2026-08-26', NULL, NULL, 0
        ) RETURNING id INTO posting_id_value;

        INSERT INTO job_posting_target (job_posting_id, target_type)
        VALUES (posting_id_value, 'GENERAL'), (posting_id_value, 'UNIVERSITY_GRADUATE');

        INSERT INTO job_posting_job_category (job_posting_id, job_category_id, recruitment_count)
        SELECT posting_id_value, matched.id, category.recruitment_count::integer
        FROM (VALUES
                ('경영기획', 12),
                ('기업평가(경영)', 8),
                ('기업평가(기술)', 11),
                ('글로벌', 3),
                ('채권관리·준법지원', 4),
                ('통계금융공학', 2),
                ('IT전산', 5),
                ('빅데이터·AI', 2)
        ) AS category(name, recruitment_count)
        CROSS JOIN LATERAL (
            SELECT id FROM job_category WHERE lower(name) = lower(category.name) ORDER BY id LIMIT 1
        ) AS matched;

        INSERT INTO recruitment_event (
            job_posting_id, event_type, stage_number, stage_name,
            start_date, start_time, end_date, end_time, display_order
        ) VALUES
                (posting_id_value, 'APPLICATION', NULL, '원서접수', DATE '2026-08-28', TIME '10:00', DATE '2026-09-10', TIME '17:00', 1),
                (posting_id_value, 'DOCUMENT_RESULT', 1, '서류전형 합격자 발표', DATE '2026-10-02', NULL, NULL, NULL, 2),
                (posting_id_value, 'WRITTEN_EXAM', 2, '필기전형', DATE '2026-10-10', TIME '14:00', NULL, NULL, 3),
                (posting_id_value, 'WRITTEN_RESULT', 2, '필기전형 합격자 발표', DATE '2026-10-15', NULL, NULL, NULL, 4),
                (posting_id_value, 'INTERVIEW', 3, '1차 실무면접', DATE '2026-10-26', NULL, DATE '2026-10-28', NULL, 5),
                (posting_id_value, 'INTERVIEW_RESULT', 3, '1차 실무면접 합격자 발표', DATE '2026-11-05', NULL, NULL, NULL, 6),
                (posting_id_value, 'INTERVIEW', 3, '2차 임원면접', DATE '2026-11-24', NULL, DATE '2026-11-27', NULL, 7),
                (posting_id_value, 'FINAL_RESULT', 4, '최종합격자 발표', DATE '2026-12-18', NULL, NULL, NULL, 8);
        RAISE NOTICE '등록 완료: 중소벤처기업진흥공단';
    ELSE
        RAISE NOTICE '이미 등록됨: 중소벤처기업진흥공단';
    END IF;
END
$apply_helper$;

COMMIT;

