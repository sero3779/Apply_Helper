-- Apply Helper v2 Universal Schema (SQLite & PostgreSQL compatible core)
-- Supports all organization types (public, large corp, mid-sized, startup, finance, hospital),
-- universal job families/roles, career/employment/education tracks, and automated OCR/crawl ingestion.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS organization (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    normalized_name TEXT NOT NULL,
    org_type TEXT NOT NULL DEFAULT 'PUBLIC' CHECK (
        org_type IN ('PUBLIC', 'LARGE_CORP', 'MID_SIZED', 'FINANCE', 'STARTUP_IT', 'FOREIGN', 'HOSPITAL_RESEARCH', 'OTHER')
    ),
    industry TEXT,
    homepage_url TEXT,
    alio_institution_code TEXT,
    jasoseol_company_id TEXT,
    salary_base_year INTEGER,
    base_salary INTEGER,
    fixed_allowance INTEGER,
    performance_allowance INTEGER,
    welfare_benefit INTEGER,
    performance_bonus INTEGER,
    management_evaluation_bonus INTEGER,
    total_starting_salary INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_org_type ON organization(org_type);
CREATE INDEX IF NOT EXISTS idx_org_normalized ON organization(normalized_name);

CREATE TABLE IF NOT EXISTS job_family (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    display_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS job_role (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    job_family_code TEXT NOT NULL REFERENCES job_family(code),
    UNIQUE(name, job_family_code)
);

CREATE TABLE IF NOT EXISTS job_posting (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organization_id INTEGER NOT NULL REFERENCES organization(id),
    title TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'MANUAL' CHECK (
        source_type IN ('MANUAL', 'ALIO', 'DATA_GO_KR', 'JASOSEOL', 'SHEET_REPORT', 'DIRECT_PDF')
    ),
    external_id TEXT,
    source_url TEXT,
    application_url TEXT,
    thumbnail_url TEXT,
    published_date TEXT,
    requires_cover_letter INTEGER NOT NULL DEFAULT 0,
    employment_types_json TEXT NOT NULL DEFAULT '["FULL_TIME"]',
    career_levels_json TEXT NOT NULL DEFAULT '["ENTRY"]',
    education_levels_json TEXT NOT NULL DEFAULT '["ANY"]',
    special_tracks_json TEXT NOT NULL DEFAULT '["GENERAL"]',
    work_regions_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT,
    parse_confidence REAL,
    needs_review INTEGER NOT NULL DEFAULT 0,
    view_count INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(source_type, external_id)
);

CREATE INDEX IF NOT EXISTS idx_posting_org ON job_posting(organization_id);
CREATE INDEX IF NOT EXISTS idx_posting_hidden ON job_posting(hidden);

CREATE TABLE IF NOT EXISTS job_posting_role (
    job_posting_id INTEGER NOT NULL REFERENCES job_posting(id) ON DELETE CASCADE,
    job_role_id INTEGER NOT NULL REFERENCES job_role(id),
    recruitment_count INTEGER,
    PRIMARY KEY (job_posting_id, job_role_id)
);

CREATE TABLE IF NOT EXISTS job_posting_track (
    job_posting_id INTEGER NOT NULL REFERENCES job_posting(id) ON DELETE CASCADE,
    track_code TEXT NOT NULL CHECK (
        track_code IN ('GENERAL', 'VETERAN', 'DISABILITY', 'HIGH_SCHOOL', 'REGIONAL', 'TRANSFER')
    ),
    recruitment_count INTEGER,
    note TEXT,
    PRIMARY KEY (job_posting_id, track_code)
);

CREATE INDEX IF NOT EXISTS idx_posting_track_code ON job_posting_track(track_code);

CREATE TABLE IF NOT EXISTS recruitment_event (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_posting_id INTEGER NOT NULL REFERENCES job_posting(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'APPLICATION', 'DOCUMENT_RESULT', 'CODING_TEST', 'APTITUDE_TEST',
            'WRITTEN_EXAM', 'WRITTEN_RESULT', 'INTERVIEW', 'INTERVIEW_RESULT',
            'MEDICAL_CHECK', 'FINAL_RESULT', 'ONBOARDING', 'OTHER'
        )
    ),
    stage_name TEXT,
    stage_number INTEGER,
    display_order INTEGER NOT NULL DEFAULT 1,
    start_date TEXT,
    start_time TEXT,
    end_date TEXT,
    end_time TEXT,
    schedule_text TEXT
);

CREATE INDEX IF NOT EXISTS idx_event_posting ON recruitment_event(job_posting_id, display_order);

CREATE TABLE IF NOT EXISTS recruitment_stage_statistic (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_posting_id INTEGER NOT NULL REFERENCES job_posting(id) ON DELETE CASCADE,
    stage_type TEXT NOT NULL,
    stage_number INTEGER NOT NULL,
    stage_name TEXT,
    applicant_count INTEGER,
    participant_count INTEGER,
    passed_count INTEGER
);

CREATE INDEX IF NOT EXISTS idx_stat_posting ON recruitment_stage_statistic(job_posting_id);

CREATE TABLE IF NOT EXISTS posting_attachment (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_posting_id INTEGER REFERENCES job_posting(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK (file_type IN ('PDF', 'IMAGE', 'HTML', 'HWP')),
    content_hash TEXT,
    ocr_engine TEXT,
    extracted_text TEXT,
    extracted_json TEXT,
    confidence REAL,
    processed_at TEXT
);

CREATE TABLE IF NOT EXISTS crawl_run (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_type TEXT NOT NULL,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT,
    status TEXT NOT NULL DEFAULT 'RUNNING',
    fetched_count INTEGER NOT NULL DEFAULT 0,
    upserted_count INTEGER NOT NULL DEFAULT 0,
    error_message TEXT
);

-- Seed Universal Job Families (16 categories spanning public & private sectors)
INSERT OR IGNORE INTO job_family (code, name, display_order) VALUES
    ('BUSINESS_STRATEGY', '경영·기획·사무', 1),
    ('FINANCE_ACCOUNTING', '금융·재무·회계', 2),
    ('LAW_ADMIN', '법률·행정·인사', 3),
    ('IT_DEVELOPMENT', 'IT·개발·데이터', 4),
    ('MARKETING_PR', '마케팅·홍보', 5),
    ('SALES_CS', '영업·제휴·CS', 6),
    ('DESIGN_MEDIA', '디자인·콘텐츠', 7),
    ('ELECTRICAL_ELECTRONICS', '전기·전자·반도체', 8),
    ('MECHANICAL_MANUFACTURING', '기계·생산·설비', 9),
    ('CONSTRUCTION_CIVIL', '건설·토목·건축', 10),
    ('CHEMICAL_BIO', '화학·바이오·제약', 11),
    ('ENV_ENERGY_SAFETY', '환경·에너지·안전', 12),
    ('RESEARCH_RND', '연구·R&D', 13),
    ('MEDICAL_HEALTH', '보건·의료', 14),
    ('LOGISTICS_TRADE', '물류·무역·유통', 15),
    ('OTHER', '기타', 16);
