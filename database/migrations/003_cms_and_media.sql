-- ============================================================================
-- 003_cms_and_media.sql
-- Media Assets, Center Info, News Posts, Student Achievements (Vinh danh)
-- Phục vụ API #11, #17–19 (Public CMS), #60–67 (Admin CMS), #88 (Media Upload)
-- ============================================================================

-- 1. Kho tệp Media tải lên (ảnh khóa học, tin tức, chứng chỉ vinh danh, ảnh & audio đề TOEIC)
CREATE TABLE media_assets (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploaded_by_user_id UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    category            VARCHAR(32) NOT NULL DEFAULT 'GENERAL'
                        CHECK (category IN ('COURSE', 'NEWS', 'ACHIEVEMENT', 'TEST_IMAGE', 'TEST_AUDIO', 'GENERAL')),
    original_filename   VARCHAR(255) NOT NULL,
    mime_type           VARCHAR(120) NOT NULL,
    file_size_bytes     BIGINT NOT NULL CHECK (file_size_bytes > 0),
    storage_key         TEXT NOT NULL UNIQUE,
    public_url          TEXT NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_media_assets_category ON media_assets (category, created_at DESC);

-- 2. Thông tin chung của Trung tâm (Singleton)
CREATE TABLE center_info (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    singleton_key       VARCHAR(16) NOT NULL UNIQUE DEFAULT 'DEFAULT'
                        CHECK (singleton_key = 'DEFAULT'),
    name                VARCHAR(160) NOT NULL,
    slogan              VARCHAR(240) NOT NULL DEFAULT '',
    intro               TEXT NOT NULL DEFAULT '',
    hotline             VARCHAR(40) NOT NULL DEFAULT '',
    email               VARCHAR(160) NOT NULL DEFAULT '',
    address             TEXT NOT NULL DEFAULT '',
    working_hours       JSONB NOT NULL DEFAULT '[]'::jsonb,
    social_links        JSONB NOT NULL DEFAULT '{}'::jsonb,
    copyright_text      VARCHAR(240) NOT NULL DEFAULT '',
    updated_by_user_id  UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_center_info_updated_at
    BEFORE UPDATE ON center_info
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Tin tức & Thông báo Website
CREATE TABLE news_posts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                VARCHAR(200) NOT NULL UNIQUE,
    title               VARCHAR(240) NOT NULL,
    excerpt             TEXT NOT NULL DEFAULT '',
    category            VARCHAR(80) NOT NULL DEFAULT 'Thông báo',
    thumbnail_url       TEXT NOT NULL DEFAULT '',
    blocks              JSONB NOT NULL DEFAULT '[]'::jsonb,
    status              VARCHAR(16) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'published', 'archived')),
    published_date      DATE NOT NULL DEFAULT CURRENT_DATE,
    author_name         VARCHAR(120) NOT NULL DEFAULT 'Ban biên tập English Center',
    created_by_user_id  UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_news_posts_status_date ON news_posts (status, published_date DESC);

CREATE TRIGGER trg_news_posts_updated_at
    BEFORE UPDATE ON news_posts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Vinh danh thành tích học viên (có điểm Listening & Reading 5–495, tổng điểm tự tính)
CREATE TABLE student_achievements (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                    VARCHAR(200) NOT NULL UNIQUE,
    student_id              UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    student_full_name       VARCHAR(160) NOT NULL,
    anonymize_name          BOOLEAN NOT NULL DEFAULT FALSE,
    course_name             VARCHAR(160) NOT NULL DEFAULT '',
    exam_year               INTEGER NOT NULL CHECK (exam_year BETWEEN 2015 AND 2100),
    listening_score         INTEGER NOT NULL CHECK (listening_score BETWEEN 5 AND 495 AND listening_score % 5 = 0),
    reading_score           INTEGER NOT NULL CHECK (reading_score BETWEEN 5 AND 495 AND reading_score % 5 = 0),
    total_score             INTEGER GENERATED ALWAYS AS (listening_score + reading_score) STORED,
    certificate_image_url   TEXT NOT NULL DEFAULT '',
    share_quote             TEXT NOT NULL DEFAULT '',
    public_consent_granted  BOOLEAN NOT NULL DEFAULT TRUE,
    consent_note            TEXT NOT NULL DEFAULT '',
    status                  VARCHAR(16) NOT NULL DEFAULT 'published'
                            CHECK (status IN ('draft', 'published', 'hidden', 'archived')),
    published_date          DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by_user_id      UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_student_achievements_status_score
    ON student_achievements (status, exam_year DESC, total_score DESC);

CREATE TRIGGER trg_student_achievements_updated_at
    BEFORE UPDATE ON student_achievements
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
