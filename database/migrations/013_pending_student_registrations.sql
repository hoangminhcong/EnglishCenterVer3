-- ============================================================================
-- 013_pending_student_registrations.sql
-- Lưu đăng ký học viên tạm chờ xác nhận link Gmail khi email trùng hồ sơ
-- đã được Sale ghi danh khóa học (tránh chiếm tài khoản & tự nối khóa học).
-- ============================================================================

CREATE TABLE IF NOT EXISTS pending_student_registrations (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      VARCHAR(80) NOT NULL,
    email         VARCHAR(160) NOT NULL,
    password_hash TEXT NOT NULL,
    full_name     VARCHAR(160) NOT NULL,
    phone         VARCHAR(32) NOT NULL DEFAULT '',
    token_hash    CHAR(64) NOT NULL UNIQUE,
    expires_at    TIMESTAMPTZ NOT NULL,
    used_at       TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pending_student_registrations_email
    ON pending_student_registrations (LOWER(email))
    WHERE used_at IS NULL;
