-- ============================================================================
-- 007_teaching_attendance_grades.sql
-- Điểm danh buổi học, Bài tập về nhà (Rich HTML + Giao toàn lớp),
-- Bài nộp & Chấm bài tập, Bảng điểm kiểm tra chính thức MID/FINAL (8 phần TOEIC)
-- Phục vụ API #34, #126–134
-- ============================================================================

-- 1. Điểm danh buổi học (API #126–127)
CREATE TABLE attendance_records (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id                UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    session_id              UUID NOT NULL REFERENCES class_sessions(id) ON DELETE RESTRICT,
    enrollment_id           UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    student_id              UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    status                  VARCHAR(16) NOT NULL
                            CHECK (status IN ('Present', 'Late', 'Excused', 'Unexcused')),
    note                    TEXT NOT NULL DEFAULT '',
    recorded_by_teacher_id  UUID REFERENCES employee_profiles(id) ON DELETE RESTRICT,
    version                 INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (session_id, enrollment_id)
);

CREATE INDEX idx_attendance_records_class_student
    ON attendance_records (class_id, student_id);

CREATE TRIGGER trg_attendance_records_updated_at
    BEFORE UPDATE ON attendance_records
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Nhật ký chỉnh sửa điểm danh
CREATE TABLE attendance_audit_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attendance_id       UUID NOT NULL REFERENCES attendance_records(id) ON DELETE RESTRICT,
    session_id          UUID NOT NULL REFERENCES class_sessions(id) ON DELETE RESTRICT,
    enrollment_id       UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    old_status          VARCHAR(16),
    new_status          VARCHAR(16) NOT NULL,
    old_note            TEXT NOT NULL DEFAULT '',
    new_note            TEXT NOT NULL DEFAULT '',
    changed_by_user_id  UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    changed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_attendance_audit_logs_attendance ON attendance_audit_logs (attendance_id, changed_at DESC);

-- 3. Bài tập về nhà của lớp (BTVN01, BTVN02... — do Giảng viên giao, tách biệt khỏi buổi học)
-- rich_content lưu HTML đã lọc an toàn (giữ màu chữ, in đậm, liên kết, xuống dòng)
CREATE TABLE class_assignments (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id               UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    assignment_number      INTEGER NOT NULL CHECK (assignment_number >= 1),
    rich_content           TEXT NOT NULL,
    is_demo_test           BOOLEAN NOT NULL DEFAULT FALSE,
    due_at                 TIMESTAMPTZ,
    is_closed              BOOLEAN NOT NULL DEFAULT FALSE,
    created_by_teacher_id  UUID REFERENCES employee_profiles(id) ON DELETE RESTRICT,
    version                INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (class_id, assignment_number)
);

CREATE INDEX idx_class_assignments_class ON class_assignments (class_id, assignment_number DESC);

CREATE TRIGGER trg_class_assignments_updated_at
    BEFORE UPDATE ON class_assignments
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Bài nộp & Đánh giá bài tập của từng học viên (khởi tạo tự động cho mọi HV đang học khi giao bài)
CREATE TABLE assignment_submissions (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id         UUID NOT NULL REFERENCES class_assignments(id) ON DELETE RESTRICT,
    enrollment_id         UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    student_id            UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    submission_url        TEXT,
    student_note          TEXT NOT NULL DEFAULT '',
    lc_correct            INTEGER CHECK (lc_correct IS NULL OR (lc_correct BETWEEN 0 AND 100)),
    rc_correct            INTEGER CHECK (rc_correct IS NULL OR (rc_correct BETWEEN 0 AND 100)),
    demo_lc_score         INTEGER CHECK (demo_lc_score IS NULL OR (demo_lc_score BETWEEN 0 AND 495)),
    demo_rc_score         INTEGER CHECK (demo_rc_score IS NULL OR (demo_rc_score BETWEEN 0 AND 495)),
    has_submission        BOOLEAN NOT NULL DEFAULT FALSE,
    submitted_at          TIMESTAMPTZ,
    grade_status          VARCHAR(16) NOT NULL DEFAULT ''
                          CHECK (grade_status IN ('', 'PASS', 'FAIL', 'COMPLETED', 'MISSING')),
    teacher_comment       TEXT NOT NULL DEFAULT '',
    graded_by_teacher_id  UUID REFERENCES employee_profiles(id) ON DELETE RESTRICT,
    graded_at             TIMESTAMPTZ,
    version               INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (assignment_id, enrollment_id)
);

CREATE INDEX idx_assignment_submissions_student ON assignment_submissions (student_id, assignment_id);

CREATE TRIGGER trg_assignment_submissions_updated_at
    BEFORE UPDATE ON assignment_submissions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5. Bảng điểm kiểm tra chính thức Giữa kỳ (MID) & Cuối kỳ (FINAL) — chi tiết 8 phần TOEIC (API #132–134)
CREATE TABLE official_exam_grades (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id               UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    enrollment_id          UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    student_id             UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    category               VARCHAR(16) NOT NULL CHECK (category IN ('MID', 'FINAL')),
    p1                     INTEGER NOT NULL DEFAULT 0 CHECK (p1  BETWEEN 0 AND 6),
    p2                     INTEGER NOT NULL DEFAULT 0 CHECK (p2  BETWEEN 0 AND 25),
    p3                     INTEGER NOT NULL DEFAULT 0 CHECK (p3  BETWEEN 0 AND 39),
    p4                     INTEGER NOT NULL DEFAULT 0 CHECK (p4  BETWEEN 0 AND 30),
    p5                     INTEGER NOT NULL DEFAULT 0 CHECK (p5  BETWEEN 0 AND 30),
    p6                     INTEGER NOT NULL DEFAULT 0 CHECK (p6  BETWEEN 0 AND 16),
    p7s                    INTEGER NOT NULL DEFAULT 0 CHECK (p7s BETWEEN 0 AND 29),
    p7d                    INTEGER NOT NULL DEFAULT 0 CHECK (p7d BETWEEN 0 AND 25),
    listening_correct      INTEGER GENERATED ALWAYS AS (p1 + p2 + p3 + p4) STORED,
    reading_correct        INTEGER GENERATED ALWAYS AS (p5 + p6 + p7s + p7d) STORED,
    total_correct          INTEGER GENERATED ALWAYS AS (p1 + p2 + p3 + p4 + p5 + p6 + p7s + p7d) STORED,
    listening_score        INTEGER NOT NULL CHECK (listening_score BETWEEN 5 AND 495 AND listening_score % 5 = 0),
    reading_score          INTEGER NOT NULL CHECK (reading_score BETWEEN 5 AND 495 AND reading_score % 5 = 0),
    total_score            INTEGER GENERATED ALWAYS AS (listening_score + reading_score) STORED,
    updated_by_teacher_id  UUID REFERENCES employee_profiles(id) ON DELETE RESTRICT,
    version                INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (class_id, enrollment_id, category)
);

CREATE INDEX idx_official_exam_grades_enrollment ON official_exam_grades (enrollment_id, category);

CREATE TRIGGER trg_official_exam_grades_updated_at
    BEFORE UPDATE ON official_exam_grades
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6. Nhật ký chỉnh sửa bảng điểm kiểm tra
CREATE TABLE grade_audit_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grade_id            UUID NOT NULL REFERENCES official_exam_grades(id) ON DELETE RESTRICT,
    changed_by_user_id  UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    change_reason       TEXT NOT NULL DEFAULT '',
    old_parts           JSONB NOT NULL DEFAULT '{}'::jsonb,
    new_parts           JSONB NOT NULL DEFAULT '{}'::jsonb,
    old_total_score     INTEGER,
    new_total_score     INTEGER NOT NULL,
    changed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_grade_audit_logs_grade ON grade_audit_logs (grade_id, changed_at DESC);
