-- ============================================================================
-- 004_courses_and_combos.sql
-- Danh mục Khóa học, Combo khóa học theo thứ tự lộ trình & Nội dung buổi học
-- Phục vụ API #13–14 (Public Courses), #68–73 (Courses & Combos), #101, #111–113
-- ============================================================================

-- 1. Danh mục khóa học TOEIC (không còn phụ thuộc toeic_milestones — dùng trực tiếp min_entry_score & passing_score)
CREATE TABLE courses (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                VARCHAR(40) NOT NULL UNIQUE,
    slug                VARCHAR(160) NOT NULL UNIQUE,
    name                VARCHAR(180) NOT NULL,
    schedule_title      VARCHAR(180) NOT NULL DEFAULT '',
    schedule_subtitle   VARCHAR(240) NOT NULL DEFAULT '',
    target_score_label  VARCHAR(120) NOT NULL DEFAULT '',
    min_entry_score     INTEGER CHECK (min_entry_score IS NULL OR (min_entry_score BETWEEN 0 AND 990)),
    passing_score       INTEGER CHECK (passing_score IS NULL OR (passing_score BETWEEN 10 AND 990)),
    level_label         VARCHAR(120) NOT NULL DEFAULT '',
    duration_label      VARCHAR(80) NOT NULL DEFAULT '',
    sessions_count      INTEGER NOT NULL CHECK (sessions_count > 0),
    listed_tuition_vnd  BIGINT NOT NULL CHECK (listed_tuition_vnd >= 0),
    short_description   TEXT NOT NULL DEFAULT '',
    description         TEXT NOT NULL DEFAULT '',
    highlights          JSONB NOT NULL DEFAULT '[]'::jsonb,
    thumbnail_url       TEXT NOT NULL DEFAULT '',
    status              VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
                        CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED')),
    is_featured         BOOLEAN NOT NULL DEFAULT FALSE,
    display_order       INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 0),
    version             INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (min_entry_score IS NULL OR passing_score IS NULL OR passing_score >= min_entry_score)
);

CREATE INDEX idx_courses_status_featured ON courses (status, is_featured DESC, display_order);

CREATE TRIGGER trg_courses_updated_at
    BEFORE UPDATE ON courses
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Bổ sung khóa ngoại tùy chọn từ student_achievements -> courses
ALTER TABLE student_achievements
    ADD COLUMN course_id UUID REFERENCES courses(id) ON DELETE RESTRICT;

CREATE INDEX idx_student_achievements_course ON student_achievements (course_id);

-- 2. Combo khóa học (tối thiểu 2 khóa khác nhau theo thứ tự lộ trình)
CREATE TABLE course_combos (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(60) NOT NULL UNIQUE,
    name        VARCHAR(200) NOT NULL,
    price_vnd   BIGINT NOT NULL CHECK (price_vnd >= 0),
    status      VARCHAR(16) NOT NULL DEFAULT 'ACTIVE'
                CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED')),
    version     INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_course_combos_status ON course_combos (status);

CREATE TRIGGER trg_course_combos_updated_at
    BEFORE UPDATE ON course_combos
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Chi tiết thứ tự các khóa trong Combo (step_order = 1 là khóa xếp lớp đầu tiên)
CREATE TABLE course_combo_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    combo_id    UUID NOT NULL REFERENCES course_combos(id) ON DELETE CASCADE,
    course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    step_order  INTEGER NOT NULL CHECK (step_order >= 1),
    UNIQUE (combo_id, step_order),
    UNIQUE (combo_id, course_id)
);

CREATE INDEX idx_course_combo_items_course ON course_combo_items (course_id);

-- 4. Nội dung đào tạo theo từng buổi học của khóa học (Giáo vụ quản lý — không gắn BTVN số)
CREATE TABLE course_syllabus_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    session_number  INTEGER NOT NULL CHECK (session_number >= 1),
    title           VARCHAR(200) NOT NULL,
    content         TEXT NOT NULL DEFAULT '',
    activity_type   VARCHAR(16) NOT NULL DEFAULT 'class'
                    CHECK (activity_type IN ('class', 'review', 'demo', 'mid', 'final')),
    version         INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (course_id, session_number)
);

CREATE INDEX idx_course_syllabus_sessions_course ON course_syllabus_sessions (course_id, session_number);

CREATE TRIGGER trg_course_syllabus_sessions_updated_at
    BEFORE UPDATE ON course_syllabus_sessions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
