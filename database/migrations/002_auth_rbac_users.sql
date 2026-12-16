-- ============================================================================
-- 002_auth_rbac_users.sql
-- Auth, Fixed RBAC Matrix, Branches, Departments, Staff & Student Profiles
-- Phục vụ API #1–10 (Auth), #12 & #57–59 (Branches), #50–56 (Accounts/Roles)
-- ============================================================================

-- 1. Cơ sở đào tạo (Branches)
CREATE TABLE branches (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code              VARCHAR(40) NOT NULL UNIQUE,
    name              VARCHAR(160) NOT NULL,
    short_label       VARCHAR(80) NOT NULL,
    study_mode        VARCHAR(16) NOT NULL DEFAULT 'Offline'
                      CHECK (study_mode IN ('Offline', 'Online')),
    city              VARCHAR(80) NOT NULL DEFAULT 'Hà Nội',
    district          VARCHAR(80) NOT NULL DEFAULT '',
    address           TEXT NOT NULL DEFAULT '',
    phone             VARCHAR(32) NOT NULL DEFAULT '',
    email             VARCHAR(160) NOT NULL DEFAULT '',
    working_hours     VARCHAR(120) NOT NULL DEFAULT '08:00–21:00',
    lat               DOUBLE PRECISION,
    lng               DOUBLE PRECISION,
    image_url         TEXT,
    google_maps_url   TEXT NOT NULL DEFAULT '',
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    show_on_map       BOOLEAN NOT NULL DEFAULT TRUE,
    show_in_schedule  BOOLEAN NOT NULL DEFAULT TRUE,
    display_order     INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 0),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_branches_active_order ON branches (is_active, display_order);

CREATE TRIGGER trg_branches_updated_at
    BEFORE UPDATE ON branches
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Phòng ban nội bộ
CREATE TABLE departments (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(40) NOT NULL UNIQUE,
    name        VARCHAR(120) NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_departments_updated_at
    BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Danh mục vai trò cố định (STUDENT + 4 Staff Roles: ADMIN, SALES, ACADEMIC, TEACHER)
CREATE TABLE roles (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                  VARCHAR(32) NOT NULL UNIQUE
                          CHECK (code IN ('STUDENT', 'ADMIN', 'SALES', 'ACADEMIC', 'TEACHER')),
    label                 VARCHAR(120) NOT NULL,
    short_badge           VARCHAR(40) NOT NULL,
    portal_type           VARCHAR(16) NOT NULL CHECK (portal_type IN ('CLIENT', 'STAFF')),
    default_scope_type    VARCHAR(16) NOT NULL CHECK (default_scope_type IN ('CLIENT', 'OWN', 'TEAM', 'BRANCH', 'ALL')),
    default_landing_route VARCHAR(120) NOT NULL,
    description           TEXT NOT NULL DEFAULT '',
    is_system_fixed       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Danh mục quyền chi tiết (module.action)
CREATE TABLE permissions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code          VARCHAR(80) NOT NULL UNIQUE,
    module_group  VARCHAR(60) NOT NULL,
    label         VARCHAR(200) NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Ma trận Role <-> Permission cố định
CREATE TABLE role_permissions (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id        UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    permission_id  UUID NOT NULL REFERENCES permissions(id) ON DELETE RESTRICT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (role_id, permission_id)
);

-- 6. Tài khoản người dùng gốc (Học viên & Nhân sự)
CREATE TABLE user_accounts (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username              VARCHAR(80) NOT NULL,
    email                 VARCHAR(160) NOT NULL,
    password_hash         TEXT NOT NULL,
    full_name             VARCHAR(160) NOT NULL,
    phone                 VARCHAR(32) NOT NULL DEFAULT '',
    account_type          VARCHAR(16) NOT NULL CHECK (account_type IN ('STUDENT', 'STAFF')),
    portal_type           VARCHAR(16) NOT NULL CHECK (portal_type IN ('CLIENT', 'STAFF')),
    status                VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
                          CHECK (status IN ('ACTIVE', 'LOCKED', 'DEACTIVATED')),
    must_change_password  BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at         TIMESTAMPTZ,
    version               INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (account_type = 'STUDENT' AND portal_type = 'CLIENT') OR
        (account_type = 'STAFF'   AND portal_type = 'STAFF')
    )
);

CREATE UNIQUE INDEX uq_user_accounts_username_lower ON user_accounts (LOWER(username));
CREATE UNIQUE INDEX uq_user_accounts_email_lower    ON user_accounts (LOWER(email));
CREATE INDEX idx_user_accounts_type_status          ON user_accounts (account_type, status);

CREATE TRIGGER trg_user_accounts_updated_at
    BEFORE UPDATE ON user_accounts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7. Gán vai trò cho tài khoản
CREATE TABLE user_role_assignments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    role_id             UUID NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    assigned_by_user_id UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    assigned_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, role_id)
);

CREATE INDEX idx_user_role_assignments_role ON user_role_assignments (role_id);

-- 8. Hồ sơ nhân sự (Admin, Sale, Giáo vụ, Giảng viên)
CREATE TABLE employee_profiles (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL UNIQUE REFERENCES user_accounts(id) ON DELETE RESTRICT,
    employee_code  VARCHAR(40) NOT NULL UNIQUE,
    branch_id      UUID REFERENCES branches(id) ON DELETE RESTRICT,
    department_id  UUID REFERENCES departments(id) ON DELETE RESTRICT,
    scope_type     VARCHAR(16) NOT NULL DEFAULT 'OWN'
                   CHECK (scope_type IN ('OWN', 'TEAM', 'BRANCH', 'ALL')),
    job_title      VARCHAR(120) NOT NULL DEFAULT '',
    version        INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_employee_profiles_branch ON employee_profiles (branch_id);

CREATE TRIGGER trg_employee_profiles_updated_at
    BEFORE UPDATE ON employee_profiles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 9. Hồ sơ học viên
CREATE TABLE student_profiles (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID UNIQUE REFERENCES user_accounts(id) ON DELETE RESTRICT,
    student_code      VARCHAR(40) NOT NULL UNIQUE,
    full_name         VARCHAR(160) NOT NULL,
    phone             VARCHAR(32) NOT NULL DEFAULT '',
    email             VARCHAR(160) NOT NULL DEFAULT '',
    date_of_birth     DATE,
    school_or_work    VARCHAR(200) NOT NULL DEFAULT '',
    branch_id         UUID REFERENCES branches(id) ON DELETE RESTRICT,
    entry_lc_score    INTEGER CHECK (entry_lc_score IS NULL OR (entry_lc_score BETWEEN 0 AND 495)),
    entry_rc_score    INTEGER CHECK (entry_rc_score IS NULL OR (entry_rc_score BETWEEN 0 AND 495)),
    entry_total_score INTEGER CHECK (entry_total_score IS NULL OR (entry_total_score BETWEEN 0 AND 990)),
    goal_lc_score     INTEGER CHECK (goal_lc_score IS NULL OR (goal_lc_score BETWEEN 0 AND 495)),
    goal_rc_score     INTEGER CHECK (goal_rc_score IS NULL OR (goal_rc_score BETWEEN 0 AND 495)),
    goal_total_score  INTEGER CHECK (goal_total_score IS NULL OR (goal_total_score BETWEEN 0 AND 990)),
    learning_status   VARCHAR(24) NOT NULL DEFAULT 'WAITING_PLACEMENT'
                      CHECK (learning_status IN ('WAITING_PLACEMENT', 'STUDYING', 'ON_HOLD', 'COMPLETED', 'STOPPED')),
    note              TEXT NOT NULL DEFAULT '',
    created_by_user_id UUID REFERENCES user_accounts(id) ON DELETE RESTRICT,
    version           INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_student_profiles_branch_status ON student_profiles (branch_id, learning_status);
CREATE INDEX idx_student_profiles_phone         ON student_profiles (phone);

CREATE TRIGGER trg_student_profiles_updated_at
    BEFORE UPDATE ON student_profiles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 10. Phiên đăng nhập (Refresh token session)
CREATE TABLE auth_sessions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    refresh_token_hash  TEXT NOT NULL UNIQUE,
    portal_type         VARCHAR(16) NOT NULL CHECK (portal_type IN ('CLIENT', 'STAFF')),
    user_agent          TEXT NOT NULL DEFAULT '',
    ip_address          INET,
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_auth_sessions_user_active ON auth_sessions (user_id) WHERE revoked_at IS NULL;

-- 11. Token đặt lại mật khẩu (Quên mật khẩu)
CREATE TABLE password_reset_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    token_hash  TEXT NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_password_reset_tokens_user ON password_reset_tokens (user_id) WHERE used_at IS NULL;

-- 12. Nhật ký tác động tài khoản (Tạo, sửa, khóa/mở khóa, đặt lại mật khẩu)
CREATE TABLE account_audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id   UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    target_user_id  UUID NOT NULL REFERENCES user_accounts(id) ON DELETE RESTRICT,
    action          VARCHAR(32) NOT NULL
                    CHECK (action IN ('CREATED', 'UPDATED', 'LOCKED', 'UNLOCKED', 'PASSWORD_RESET', 'FIRST_LOGIN_PASSWORD_CHANGED')),
    detail          JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_account_audit_logs_target ON account_audit_logs (target_user_id, created_at DESC);
