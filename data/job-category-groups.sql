BEGIN;

CREATE TABLE IF NOT EXISTS job_category_group (
    code varchar(50) PRIMARY KEY,
    name varchar(100) UNIQUE NOT NULL,
    display_order integer NOT NULL
);

INSERT INTO job_category_group (code, name, display_order) VALUES
    ('BUSINESS_OFFICE', '경영·사무', 1),
    ('FINANCE_INSURANCE', '금융·보험', 2),
    ('LAW_ADMINISTRATION', '법률·행정', 3),
    ('IT_COMMUNICATION', 'IT·정보통신', 4),
    ('ELECTRICAL_ELECTRONICS', '전기·전자', 5),
    ('MECHANICAL_EQUIPMENT', '기계·설비', 6),
    ('CONSTRUCTION', '건설·토목·건축', 7),
    ('CHEMICAL_BIO', '화학·바이오', 8),
    ('ENVIRONMENT_ENERGY_SAFETY', '환경·에너지·안전', 9),
    ('RESEARCH_SPECIALIST', '연구·전문', 10),
    ('OTHER', '기타', 11)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    display_order = EXCLUDED.display_order;

ALTER TABLE job_category
    ADD COLUMN IF NOT EXISTS standard_group_code varchar(50);

UPDATE job_category
SET standard_group_code = 'OTHER'
WHERE standard_group_code IS NULL;

ALTER TABLE job_category
    ALTER COLUMN standard_group_code SET DEFAULT 'OTHER';

ALTER TABLE job_category
    ALTER COLUMN standard_group_code SET NOT NULL;

UPDATE job_category SET standard_group_code = 'BUSINESS_OFFICE'
WHERE name IN ('사무', '글로벌', '경영', '일반행정', '경영기획', '회계');

UPDATE job_category SET standard_group_code = 'FINANCE_INSURANCE'
WHERE name IN (
    '비상경계', '경제', '상경계', '통계금융공학', '채권관리·준법지원',
    '일반', '기업평가(경영)', '기업평가(기술)'
);

UPDATE job_category SET standard_group_code = 'LAW_ADMINISTRATION'
WHERE name IN ('법정');

UPDATE job_category SET standard_group_code = 'IT_COMMUNICATION'
WHERE name IN (
    'ICT', 'IT', '전산(AI인재)', '디지털', 'AI인재', '빅데이터·AI',
    'AI', '통신', '인공지능', 'IT전산', 'IT 개발운영', '전산'
);

UPDATE job_category SET standard_group_code = 'ELECTRICAL_ELECTRONICS'
WHERE name IN ('배전', '송변전', '전기', '계측', '전자');

UPDATE job_category SET standard_group_code = 'MECHANICAL_EQUIPMENT'
WHERE name IN ('기계', '로봇-기계', '설비');

UPDATE job_category SET standard_group_code = 'CONSTRUCTION'
WHERE name IN ('토목', '건축', '토목-교통', '토목-건축', '지질', '토목-일반');

UPDATE job_category SET standard_group_code = 'CHEMICAL_BIO'
WHERE name IN ('화학', '바이오', '화공');

UPDATE job_category SET standard_group_code = 'ENVIRONMENT_ENERGY_SAFETY'
WHERE name IN ('원자력');

UPDATE job_category SET standard_group_code = 'RESEARCH_SPECIALIST'
WHERE name IN ('산업공학', '문헌정보', '인간공학');

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_job_category_standard_group'
    ) THEN
        ALTER TABLE job_category
            ADD CONSTRAINT fk_job_category_standard_group
            FOREIGN KEY (standard_group_code)
            REFERENCES job_category_group (code);
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_job_category_standard_group
    ON job_category (standard_group_code);

GRANT SELECT ON TABLE job_category_group TO apply_helper;

COMMIT;
