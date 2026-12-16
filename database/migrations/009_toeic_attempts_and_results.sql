-- ============================================================================
-- 009_toeic_attempts_and_results.sql
-- Lượt thi TOEIC Online, Đáp án đã chọn, Trạng thái Audio One-Shot & Kết quả thi
-- Phục vụ API #24–32 (Test Attempts & Test History)
-- ============================================================================

-- 1. Lượt thi TOEIC Online của học viên
CREATE TABLE toeic_test_attempts (
    id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id                      UUID NOT NULL REFERENCES student_profiles(id) ON DELETE RESTRICT,
    user_id                         UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    test_id                         UUID NOT NULL REFERENCES toeic_tests(id) ON DELETE RESTRICT,
    test_version_id                 UUID NOT NULL REFERENCES toeic_test_versions(id) ON DELETE RESTRICT,
    practice_mode                   VARCHAR(16) NOT NULL DEFAULT 'full'
                                    CHECK (practice_mode IN ('full', 'custom_parts')),
    selected_parts                  INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',
    selected_duration_minutes       INTEGER NOT NULL CHECK (selected_duration_minutes > 0),
    started_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deadline_at                     TIMESTAMPTZ NOT NULL,
    timer_paused_at                 TIMESTAMPTZ,
    submitted_at                    TIMESTAMPTZ,
    status                          VARCHAR(16) NOT NULL DEFAULT 'in_progress'
                                    CHECK (status IN ('in_progress', 'submitted', 'expired', 'discarded')),
    introduced_parts                INTEGER[] NOT NULL DEFAULT '{}',
    current_part_number             INTEGER NOT NULL DEFAULT 1 CHECK (current_part_number BETWEEN 1 AND 7),
    current_stage                   VARCHAR(16) NOT NULL DEFAULT 'part_intro'
                                    CHECK (current_stage IN ('part_intro', 'questions')),
    current_question_id             UUID REFERENCES toeic_questions(id) ON DELETE SET NULL,
    listening_completed             BOOLEAN NOT NULL DEFAULT FALSE,
    listening_just_completed_notice BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Mỗi học viên tối đa 1 lượt thi đang làm dở (in_progress) cho cùng 1 đề tại một thời điểm
CREATE UNIQUE INDEX uq_toeic_attempts_single_in_progress
    ON toeic_test_attempts (student_id, test_id)
    WHERE status = 'in_progress';

CREATE INDEX idx_toeic_attempts_student_history
    ON toeic_test_attempts (student_id, status, started_at DESC);

CREATE TRIGGER trg_toeic_test_attempts_updated_at
    BEFORE UPDATE ON toeic_test_attempts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Đáp án đã chọn & cờ đánh dấu xem lại từng câu hỏi trong lượt thi
CREATE TABLE toeic_attempt_answers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id          UUID NOT NULL REFERENCES toeic_test_attempts(id) ON DELETE CASCADE,
    question_id         UUID NOT NULL REFERENCES toeic_questions(id) ON DELETE RESTRICT,
    selected_option_id  UUID REFERENCES toeic_question_options(id) ON DELETE RESTRICT,
    is_flagged          BOOLEAN NOT NULL DEFAULT FALSE,
    answered_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (attempt_id, question_id)
);

CREATE INDEX idx_toeic_attempt_answers_attempt ON toeic_attempt_answers (attempt_id);

-- 3. Trạng thái phát Audio Listening theo nhóm (đảm bảo reload trang không được nghe lại)
CREATE TABLE toeic_attempt_audio_states (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id       UUID NOT NULL REFERENCES toeic_test_attempts(id) ON DELETE CASCADE,
    audio_group_key  VARCHAR(120) NOT NULL,
    part_number      INTEGER NOT NULL CHECK (part_number BETWEEN 1 AND 4),
    audio_url        TEXT NOT NULL DEFAULT '',
    playback_status  VARCHAR(16) NOT NULL DEFAULT 'NOT_PLAYED'
                     CHECK (playback_status IN ('NOT_PLAYED', 'PLAYING', 'COMPLETED', 'LOCKED')),
    started_at       TIMESTAMPTZ,
    completed_at     TIMESTAMPTZ,
    UNIQUE (attempt_id, audio_group_key)
);

-- 4. Kết quả chấm điểm chính thức trên Server sau khi nộp bài / hết giờ
CREATE TABLE toeic_test_results (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id                  UUID NOT NULL UNIQUE REFERENCES toeic_test_attempts(id) ON DELETE RESTRICT,
    test_version_id             UUID NOT NULL REFERENCES toeic_test_versions(id) ON DELETE RESTRICT,
    conversion_table_id         UUID REFERENCES toeic_conversion_tables(id) ON DELETE RESTRICT,
    is_full_test_score_eligible BOOLEAN NOT NULL DEFAULT FALSE,
    actual_duration_seconds     INTEGER NOT NULL DEFAULT 0 CHECK (actual_duration_seconds >= 0),
    total_questions             INTEGER NOT NULL CHECK (total_questions >= 0),
    answered_count              INTEGER NOT NULL CHECK (answered_count >= 0),
    correct_count               INTEGER NOT NULL CHECK (correct_count >= 0),
    incorrect_count             INTEGER NOT NULL CHECK (incorrect_count >= 0),
    unanswered_count            INTEGER NOT NULL CHECK (unanswered_count >= 0),
    accuracy_percent            NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (accuracy_percent BETWEEN 0 AND 100),
    listening_correct           INTEGER NOT NULL DEFAULT 0 CHECK (listening_correct >= 0),
    listening_total             INTEGER NOT NULL DEFAULT 0 CHECK (listening_total >= 0),
    reading_correct             INTEGER NOT NULL DEFAULT 0 CHECK (reading_correct >= 0),
    reading_total               INTEGER NOT NULL DEFAULT 0 CHECK (reading_total >= 0),
    converted_listening_score   INTEGER CHECK (converted_listening_score IS NULL OR (converted_listening_score BETWEEN 5 AND 495)),
    converted_reading_score     INTEGER CHECK (converted_reading_score IS NULL OR (converted_reading_score BETWEEN 5 AND 495)),
    converted_total_score       INTEGER CHECK (converted_total_score IS NULL OR (converted_total_score BETWEEN 10 AND 990)),
    part_stats                  JSONB NOT NULL DEFAULT '[]'::jsonb,
    strong_parts                INTEGER[] NOT NULL DEFAULT '{}',
    improvement_parts           INTEGER[] NOT NULL DEFAULT '{}',
    graded_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (correct_count + incorrect_count + unanswered_count = total_questions)
);

CREATE INDEX idx_toeic_test_results_graded_at ON toeic_test_results (graded_at DESC);
