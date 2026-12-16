-- ============================================================================
-- 006_sales_leads_registrations.sql
-- Sales CRM (Leads), Đăng ký khóa lẻ/Combo (Enrollments), Hàng đợi xếp lớp,
-- Yêu cầu học vụ của Học viên, Lịch sử chuyển lớp & Idempotency Keys
-- Phục vụ API #20, #33, #35, #94–107, #114–120
-- ============================================================================

-- 1. Khách hàng tiềm năng (Leads — từ form Web hoặc Sale tự tạo)
CREATE TABLE leads (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_code            VARCHAR(40) UNIQUE,
    full_name               VARCHAR(160) NOT NULL,
    phone                   VARCHAR(32) NOT NULL DEFAULT '',
    email                   VARCHAR(160) NOT NULL DEFAULT '',
    school_or_work          VARCHAR(200) NOT NULL DEFAULT '',
    facebook_url            TEXT NOT NULL DEFAULT '',
    purpose                 VARCHAR(160) NOT NULL DEFAULT '',
    current_level           VARCHAR(120) NOT NULL DEFAULT '',
    target_score_text       VARCHAR(120) NOT NULL DEFAULT '',
    entry_test_score        INTEGER CHECK (entry_test_score IS NULL OR (entry_test_score BETWEEN 0 AND 990)),
    interested_course_id    UUID REFERENCES courses(id) ON DELETE RESTRICT,
    interested_course_label VARCHAR(180) NOT NULL DEFAULT '',
    preferred_branch_id     UUID REFERENCES branches(id) ON DELETE RESTRICT,
    preferred_contact_time  VARCHAR(120) NOT NULL DEFAULT '',
    bucket                  VARCHAR(24) NOT NULL DEFAULT 'WEB_UNASSIGNED'
                            CHECK (bucket IN ('WEB_UNASSIGNED', 'MINE')),
    owner_user_id           UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    linked_student_id       UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    note                    TEXT NOT NULL DEFAULT '',
    version                 INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (bucket = 'WEB_UNASSIGNED' AND owner_user_id IS NULL) OR
        (bucket = 'MINE'           AND owner_user_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_leads_email_nonempty
    ON leads (LOWER(email)) WHERE email <> '';
CREATE INDEX idx_leads_bucket_owner ON leads (bucket, owner_user_id, created_at DESC);
CREATE INDEX idx_leads_phone        ON leads (phone) WHERE phone <> '';

CREATE TRIGGER trg_leads_updated_at
    BEFORE UPDATE ON leads
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Hồ sơ Đăng ký & Ghi danh lớp học (Enrollments — hỗ trợ Khóa lẻ & Combo)
-- Quy tắc hiển thị trên Student Portal (#33):
--   1) Ưu tiên bản ghi academic_status = 'STUDYING' mới nhất (hasEnrollment = true)
--   2) Nếu không có, lấy bản ghi 'ON_HOLD' hoặc 'COMPLETED' cuối cùng (hasEnrollment = true)
--   3) Nếu chưa có bản ghi nào hoặc trạng thái mới nhất là 'STOPPED' -> hasEnrollment = false
CREATE TABLE enrollments (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_code         VARCHAR(40) NOT NULL UNIQUE,
    lead_id                 UUID REFERENCES leads(id) ON DELETE RESTRICT,
    student_id              UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    class_id                UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    course_id               UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    branch_id               UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    kind                    VARCHAR(16) NOT NULL DEFAULT 'SINGLE'
                            CHECK (kind IN ('SINGLE', 'COMBO')),
    combo_id                UUID REFERENCES course_combos(id) ON DELETE RESTRICT,
    owner_sale_user_id      UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    previous_enrollment_id  UUID REFERENCES enrollments(id) ON DELETE RESTRICT,
    commitment_status       VARCHAR(16) NOT NULL DEFAULT 'UNDETERMINED'
                            CHECK (commitment_status IN ('VALID', 'LOST', 'UNDETERMINED')),
    agreed_tuition_vnd      BIGINT NOT NULL DEFAULT 0 CHECK (agreed_tuition_vnd >= 0),
    offer_version_snapshot  INTEGER NOT NULL DEFAULT 1 CHECK (offer_version_snapshot >= 1),
    registration_status     VARCHAR(16) NOT NULL DEFAULT 'ENROLLED'
                            CHECK (registration_status IN ('ENROLLED', 'CANCELLED')),
    academic_status         VARCHAR(16) NOT NULL DEFAULT 'STUDYING'
                            CHECK (academic_status IN ('STUDYING', 'ON_HOLD', 'COMPLETED', 'STOPPED', 'TRANSFERRED')),
    registered_at           DATE NOT NULL DEFAULT CURRENT_DATE,
    ended_at                TIMESTAMPTZ,
    note                    TEXT NOT NULL DEFAULT '',
    version                 INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (kind = 'SINGLE' AND combo_id IS NULL) OR
        (kind = 'COMBO'  AND combo_id IS NOT NULL)
    )
);

-- Không cho ghi danh trùng cùng khách/học viên vào cùng 1 lớp đang active
CREATE UNIQUE INDEX uq_enrollments_active_lead_class
    ON enrollments (lead_id, class_id)
    WHERE lead_id IS NOT NULL AND registration_status = 'ENROLLED';

CREATE UNIQUE INDEX uq_enrollments_active_student_class
    ON enrollments (student_id, class_id)
    WHERE student_id IS NOT NULL AND registration_status = 'ENROLLED';

CREATE INDEX idx_enrollments_class_status   ON enrollments (class_id, registration_status, academic_status);
CREATE INDEX idx_enrollments_student_portal ON enrollments (student_id, registration_status, academic_status, registered_at DESC);
CREATE INDEX idx_enrollments_sale_month     ON enrollments (owner_sale_user_id, registered_at DESC);

CREATE TRIGGER trg_enrollments_updated_at
    BEFORE UPDATE ON enrollments
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Yêu cầu học vụ của Học viên (Học lại, Bảo lưu, Bảo lưu quay lại, Học tiếp — API #35, #117)
CREATE TABLE student_academic_requests (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_code            VARCHAR(40) NOT NULL UNIQUE,
    student_id              UUID NOT NULL REFERENCES student_profiles(id) ON DELETE RESTRICT,
    enrollment_id           UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    current_class_id        UUID REFERENCES classes(id) ON DELETE RESTRICT,
    current_course_id       UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    request_type            VARCHAR(16) NOT NULL
                            CHECK (request_type IN ('REPEAT', 'HOLD', 'RETURN', 'CONTINUE')),
    desired_branch_id       UUID REFERENCES branches(id) ON DELETE RESTRICT,
    desired_shift           VARCHAR(16) CHECK (desired_shift IS NULL OR desired_shift IN ('18h', '20h')),
    desired_schedule_days   VARCHAR(16) CHECK (desired_schedule_days IS NULL OR desired_schedule_days IN ('2-4-6', '3-5-7')),
    reason                  TEXT NOT NULL DEFAULT '',
    detail_note             TEXT NOT NULL DEFAULT '',
    status                  VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                            CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED')),
    reviewed_by_user_id     UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    reviewed_at             TIMESTAMPTZ,
    resolution_note         TEXT NOT NULL DEFAULT '',
    version                 INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_student_academic_requests_student ON student_academic_requests (student_id, created_at DESC);
CREATE INDEX idx_student_academic_requests_status  ON student_academic_requests (status, request_type);

CREATE TRIGGER trg_student_academic_requests_updated_at
    BEFORE UPDATE ON student_academic_requests
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Hàng đợi xếp lớp & yêu cầu bảo lưu cho Giáo vụ (API #115–119)
CREATE TABLE placement_queue (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id           UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    student_id              UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    source_request_id       UUID REFERENCES student_academic_requests(id) ON DELETE RESTRICT,
    queue_type              VARCHAR(16) NOT NULL
                            CHECK (queue_type IN ('NEW', 'CONTINUE', 'RETAKE', 'RETURN', 'HOLD')),
    target_course_id        UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    desired_branch_id       UUID REFERENCES branches(id) ON DELETE RESTRICT,
    commitment_status       VARCHAR(16) NOT NULL DEFAULT 'VALID'
                            CHECK (commitment_status IN ('VALID', 'LOST')),
    status                  VARCHAR(16) NOT NULL DEFAULT 'WAITING'
                            CHECK (status IN ('WAITING', 'RESOLVED', 'CANCELLED')),
    resolved_enrollment_id  UUID REFERENCES enrollments(id) ON DELETE RESTRICT,
    version                 INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_placement_queue_status_branch
    ON placement_queue (status, desired_branch_id, queue_type);

CREATE TRIGGER trg_placement_queue_updated_at
    BEFORE UPDATE ON placement_queue
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5. Lịch sử điều chuyển lớp (API #120)
CREATE TABLE class_transfer_history (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id           UUID NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
    student_id              UUID REFERENCES student_profiles(id) ON DELETE RESTRICT,
    course_id               UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    from_class_id           UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    to_class_id             UUID NOT NULL REFERENCES classes(id) ON DELETE RESTRICT,
    reason                  TEXT NOT NULL DEFAULT '',
    transferred_by_user_id  UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    transferred_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (from_class_id <> to_class_id)
);

CREATE INDEX idx_class_transfer_history_enrollment
    ON class_transfer_history (enrollment_id, transferred_at DESC);

-- 6. Lưu khóa Idempotency-Key chống gửi trùng đăng ký & xếp lớp (API #105, #119)
CREATE TABLE idempotency_keys (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id    UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    endpoint_key     VARCHAR(120) NOT NULL,
    idempotency_key  VARCHAR(120) NOT NULL,
    request_hash     TEXT NOT NULL DEFAULT '',
    response_status  INTEGER NOT NULL,
    response_body    JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at       TIMESTAMPTZ NOT NULL,
    UNIQUE (actor_user_id, endpoint_key, idempotency_key)
);

CREATE INDEX idx_idempotency_keys_expires ON idempotency_keys (expires_at);
