-- ============================================================================
-- 008_toeic_config_and_tests.sql
-- Cấu hình Bảng quy đổi điểm TOEIC (0–100 câu đúng -> 5–495 điểm),
-- Ngân hàng đề thi TOEIC Online, Phiên bản đề bất biến, Part 1–7, Câu hỏi & Đáp án
-- Phục vụ API #21–23, #74–87
-- ============================================================================

-- 1. Bảng quy đổi điểm TOEIC (đã bỏ Khung thang điểm & Mốc điểm dư thừa)
CREATE TABLE toeic_conversion_tables (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version_code        VARCHAR(60) NOT NULL UNIQUE,
    title               VARCHAR(220) NOT NULL,
    effective_from      DATE NOT NULL DEFAULT CURRENT_DATE,
    status              VARCHAR(16) NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'active', 'archived')),
    created_by_user_id  UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Chỉ duy nhất 1 bảng quy đổi được phép ở trạng thái active tại một thời điểm
CREATE UNIQUE INDEX uq_toeic_conversion_tables_single_active
    ON toeic_conversion_tables (status) WHERE status = 'active';

CREATE TRIGGER trg_toeic_conversion_tables_updated_at
    BEFORE UPDATE ON toeic_conversion_tables
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Chi tiết 101 dòng quy đổi (0..100 câu đúng -> Listening 5–495 & Reading 5–495)
CREATE TABLE toeic_conversion_rows (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversion_table_id     UUID NOT NULL REFERENCES toeic_conversion_tables(id) ON DELETE CASCADE,
    raw_correct_count       INTEGER NOT NULL CHECK (raw_correct_count BETWEEN 0 AND 100),
    correct_count_label     VARCHAR(40) NOT NULL DEFAULT '',
    listening_scaled_score  INTEGER NOT NULL CHECK (listening_scaled_score BETWEEN 5 AND 495 AND listening_scaled_score % 5 = 0),
    reading_scaled_score    INTEGER NOT NULL CHECK (reading_scaled_score BETWEEN 5 AND 495 AND reading_scaled_score % 5 = 0),
    UNIQUE (conversion_table_id, raw_correct_count)
);

CREATE INDEX idx_toeic_conversion_rows_table
    ON toeic_conversion_rows (conversion_table_id, raw_correct_count);

-- 3. Định nghĩa đề thi TOEIC Online (Metadata đề thi + Bộ sưu tập)
CREATE TABLE toeic_tests (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                        VARCHAR(60) NOT NULL UNIQUE,
    slug                        VARCHAR(200) NOT NULL UNIQUE,
    title                       VARCHAR(220) NOT NULL,
    collection_group            VARCHAR(120) NOT NULL DEFAULT '2026 (New)',
    skill_category              VARCHAR(32) NOT NULL DEFAULT 'listening_reading'
                                CHECK (skill_category IN ('listening_reading')),
    difficulty                  VARCHAR(60) NOT NULL DEFAULT 'Trung bình',
    duration_minutes            INTEGER NOT NULL DEFAULT 120 CHECK (duration_minutes > 0),
    standard_total_questions    INTEGER NOT NULL DEFAULT 200 CHECK (standard_total_questions > 0),
    allow_part_selection        BOOLEAN NOT NULL DEFAULT TRUE,
    available_duration_options  JSONB NOT NULL DEFAULT '[15, 30, 45, 60, 90, 120]'::jsonb,
    thumbnail_url               TEXT NOT NULL DEFAULT '',
    sample_check_audio_url      TEXT NOT NULL DEFAULT '',
    conversion_table_id         UUID REFERENCES toeic_conversion_tables(id) ON DELETE RESTRICT,
    status                      VARCHAR(16) NOT NULL DEFAULT 'draft'
                                CHECK (status IN ('draft', 'published', 'hidden', 'archived')),
    active_version_number       INTEGER NOT NULL DEFAULT 0 CHECK (active_version_number >= 0),
    attempts_count              INTEGER NOT NULL DEFAULT 0 CHECK (attempts_count >= 0),
    created_by_user_id          UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    version                     INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_toeic_tests_status_collection ON toeic_tests (status, collection_group);

CREATE TRIGGER trg_toeic_tests_updated_at
    BEFORE UPDATE ON toeic_tests
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Phiên bản đề thi bất biến khi xuất bản (bảo toàn lịch sử bài thi cũ)
CREATE TABLE toeic_test_versions (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_id               UUID NOT NULL REFERENCES toeic_tests(id) ON DELETE RESTRICT,
    version_number        INTEGER NOT NULL CHECK (version_number >= 1),
    version_code          VARCHAR(80) NOT NULL,
    conversion_table_id   UUID REFERENCES toeic_conversion_tables(id) ON DELETE RESTRICT,
    total_questions       INTEGER NOT NULL DEFAULT 0 CHECK (total_questions >= 0),
    is_published          BOOLEAN NOT NULL DEFAULT FALSE,
    published_by_user_id  UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    published_at          TIMESTAMPTZ,
    change_note           TEXT NOT NULL DEFAULT '',
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (test_id, version_number)
);

-- 5. Cấu trúc Part 1–7 của một phiên bản đề
CREATE TABLE toeic_test_parts (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_version_id             UUID NOT NULL REFERENCES toeic_test_versions(id) ON DELETE CASCADE,
    part_number                 INTEGER NOT NULL CHECK (part_number BETWEEN 1 AND 7),
    part_name                   VARCHAR(120) NOT NULL,
    section                     VARCHAR(16) NOT NULL CHECK (section IN ('listening', 'reading')),
    grouped_mode                BOOLEAN NOT NULL DEFAULT FALSE,
    allow_standalone_selection  BOOLEAN NOT NULL DEFAULT TRUE,
    instructions                TEXT NOT NULL DEFAULT '',
    display_order               INTEGER NOT NULL DEFAULT 1,
    UNIQUE (test_version_id, part_number),
    CHECK (
        (part_number BETWEEN 1 AND 4 AND section = 'listening') OR
        (part_number BETWEEN 5 AND 7 AND section = 'reading')
    )
);

-- 6. Nhóm câu hỏi dùng chung nguồn Audio / Đoạn văn (Part 3, 4, 6, 7 hoặc đơn lẻ Part 1, 2, 5)
CREATE TABLE toeic_question_groups (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_version_id         UUID NOT NULL REFERENCES toeic_test_versions(id) ON DELETE CASCADE,
    test_part_id            UUID NOT NULL REFERENCES toeic_test_parts(id) ON DELETE CASCADE,
    part_number             INTEGER NOT NULL CHECK (part_number BETWEEN 1 AND 7),
    group_title             VARCHAR(200) NOT NULL DEFAULT '',
    audio_group_key         VARCHAR(120),
    passage_text            TEXT NOT NULL DEFAULT '',
    passages                JSONB NOT NULL DEFAULT '[]'::jsonb,
    audio_url               TEXT NOT NULL DEFAULT '',
    audio_duration_seconds  INTEGER CHECK (audio_duration_seconds IS NULL OR audio_duration_seconds >= 0),
    image_url               TEXT NOT NULL DEFAULT '',
    image_alt               VARCHAR(240) NOT NULL DEFAULT '',
    display_order           INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_toeic_question_groups_part ON toeic_question_groups (test_part_id, display_order);

-- 7. Câu hỏi trong đề (tuyệt đối KHÔNG chứa đáp án đúng ở bảng này)
CREATE TABLE toeic_questions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_version_id         UUID NOT NULL REFERENCES toeic_test_versions(id) ON DELETE CASCADE,
    test_part_id            UUID NOT NULL REFERENCES toeic_test_parts(id) ON DELETE CASCADE,
    question_group_id       UUID NOT NULL REFERENCES toeic_question_groups(id) ON DELETE CASCADE,
    question_number         INTEGER NOT NULL CHECK (question_number >= 1),
    part_number             INTEGER NOT NULL CHECK (part_number BETWEEN 1 AND 7),
    question_text           TEXT NOT NULL DEFAULT '',
    audio_url               TEXT NOT NULL DEFAULT '',
    audio_duration_seconds  INTEGER CHECK (audio_duration_seconds IS NULL OR audio_duration_seconds >= 0),
    image_url               TEXT NOT NULL DEFAULT '',
    image_alt               VARCHAR(240) NOT NULL DEFAULT '',
    display_order           INTEGER NOT NULL DEFAULT 1,
    UNIQUE (test_version_id, question_number)
);

CREATE INDEX idx_toeic_questions_group ON toeic_questions (question_group_id, display_order);

-- 8. Các phương án lựa chọn A, B, C, D của từng câu hỏi
CREATE TABLE toeic_question_options (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id   UUID NOT NULL REFERENCES toeic_questions(id) ON DELETE CASCADE,
    option_label  CHAR(1) NOT NULL CHECK (option_label IN ('A', 'B', 'C', 'D')),
    option_text   TEXT NOT NULL DEFAULT '',
    image_url     TEXT NOT NULL DEFAULT '',
    UNIQUE (question_id, option_label)
);

-- 9. Bảng đáp án & lời giải tách biệt bảo mật (chỉ server dùng để chấm & trả về sau khi nộp bài)
CREATE TABLE toeic_answer_keys (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id        UUID NOT NULL UNIQUE REFERENCES toeic_questions(id) ON DELETE CASCADE,
    correct_option_id  UUID NOT NULL REFERENCES toeic_question_options(id) ON DELETE RESTRICT,
    explanation        TEXT NOT NULL DEFAULT '',
    transcript         TEXT NOT NULL DEFAULT '',
    translation        TEXT NOT NULL DEFAULT ''
);

-- 10. Bản nháp chỉnh sửa (Working Draft) khi Admin sửa đề đang xuất bản (API #84–85)
CREATE TABLE toeic_test_working_drafts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_id             UUID NOT NULL UNIQUE REFERENCES toeic_tests(id) ON DELETE CASCADE,
    base_version_number INTEGER NOT NULL CHECK (base_version_number >= 0),
    draft_payload       JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by_user_id  UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_toeic_test_working_drafts_updated_at
    BEFORE UPDATE ON toeic_test_working_drafts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
