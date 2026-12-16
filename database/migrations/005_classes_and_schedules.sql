-- ============================================================================
-- 005_classes_and_schedules.sql
-- Khung ca học chuẩn, Lớp học, Đơn đăng ký nhận dạy của Giảng viên & Lịch buổi học
-- Phục vụ API #15–16, #89–91, #108–110, #121–125
-- ============================================================================

-- 1. Danh mục khung ca học chuẩn (246-18, 246-20, 357-18, 357-20)
CREATE TABLE schedule_slots (
    id            VARCHAR(32) PRIMARY KEY,
    label         VARCHAR(80) NOT NULL,
    study_days    VARCHAR(32) NOT NULL,
    start_time    TIME NOT NULL,
    end_time      TIME NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 1,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK (end_time > start_time)
);

-- 2. Lớp học cụ thể theo cơ sở, khóa học & đợt khai giảng
CREATE TABLE classes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_code          VARCHAR(40) NOT NULL UNIQUE,
    course_id           UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    branch_id           UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    schedule_slot_id    VARCHAR(32) NOT NULL REFERENCES schedule_slots(id) ON DELETE RESTRICT,
    teacher_id          UUID REFERENCES employee_profiles(id) ON DELETE RESTRICT,
    study_mode          VARCHAR(16) NOT NULL DEFAULT 'Offline'
                        CHECK (study_mode IN ('Offline', 'Online')),
    room_label          VARCHAR(80) NOT NULL DEFAULT '',
    start_date          DATE NOT NULL,
    end_date            DATE,
    capacity            INTEGER NOT NULL DEFAULT 18 CHECK (capacity > 0),
    status              VARCHAR(16) NOT NULL DEFAULT 'upcoming'
                        CHECK (status IN ('upcoming', 'open', 'full', 'ongoing', 'completed', 'cancelled')),
    teaching_status     VARCHAR(16) NOT NULL DEFAULT 'UPCOMING'
                        CHECK (teaching_status IN ('UPCOMING', 'TEACHING', 'COMPLETED')),
    approval_status     VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                        CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    recruitment_status  VARCHAR(16) NOT NULL DEFAULT 'CLOSED'
                        CHECK (recruitment_status IN ('OPEN', 'CLOSED')),
    is_published_on_web BOOLEAN NOT NULL DEFAULT TRUE,
    created_by_user_id  UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    version             INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX idx_classes_branch_start     ON classes (branch_id, start_date DESC);
CREATE INDEX idx_classes_course_status    ON classes (course_id, approval_status, recruitment_status);
CREATE INDEX idx_classes_teacher_status   ON classes (teacher_id, teaching_status);

CREATE TRIGGER trg_classes_updated_at
    BEFORE UPDATE ON classes
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Đơn nộp nhận dạy lớp đang mở của Giảng viên (Giáo vụ duyệt để chốt phân công)
CREATE TABLE teacher_class_applications (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id            UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    teacher_id          UUID NOT NULL REFERENCES employee_profiles(id) ON DELETE RESTRICT,
    status              VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewed_by_user_id UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    reviewed_at         TIMESTAMPTZ,
    note                TEXT NOT NULL DEFAULT '',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (class_id, teacher_id)
);

CREATE INDEX idx_teacher_class_applications_class_status
    ON teacher_class_applications (class_id, status);

CREATE TRIGGER trg_teacher_class_applications_updated_at
    BEFORE UPDATE ON teacher_class_applications
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Lịch buổi học thực tế của từng lớp (sinh tự động khi Giáo vụ duyệt mở lớp)
CREATE TABLE class_sessions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id            UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    syllabus_session_id UUID REFERENCES course_syllabus_sessions(id) ON DELETE RESTRICT,
    session_number      INTEGER NOT NULL CHECK (session_number >= 1),
    session_date        DATE NOT NULL,
    topic_title         VARCHAR(200) NOT NULL DEFAULT '',
    content             TEXT NOT NULL DEFAULT '',
    activity_type       VARCHAR(16) NOT NULL DEFAULT 'class'
                        CHECK (activity_type IN ('class', 'review', 'demo', 'mid', 'final')),
    session_status      VARCHAR(16) NOT NULL DEFAULT 'scheduled'
                        CHECK (session_status IN ('scheduled', 'completed', 'rescheduled', 'cancelled')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (class_id, session_number)
);

CREATE INDEX idx_class_sessions_class_date ON class_sessions (class_id, session_date);
CREATE INDEX idx_class_sessions_date       ON class_sessions (session_date);

CREATE TRIGGER trg_class_sessions_updated_at
    BEFORE UPDATE ON class_sessions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
