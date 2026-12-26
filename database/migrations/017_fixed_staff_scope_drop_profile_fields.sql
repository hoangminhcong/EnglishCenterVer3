-- ============================================================================
-- 017_fixed_staff_scope_drop_profile_fields.sql
-- Cố định phạm vi dữ liệu theo từng vai trò (ALL / OWN / CLIENT),
-- gỡ cơ sở công tác, phòng ban, chức danh và phạm vi tùy chỉnh khỏi hồ sơ nhân sự,
-- đồng thời xóa bảng departments.
-- ============================================================================

UPDATE roles
SET default_scope_type = CASE code
    WHEN 'STUDENT'    THEN 'CLIENT'
    WHEN 'ADMIN'      THEN 'ALL'
    WHEN 'ACADEMIC'   THEN 'ALL'
    WHEN 'ACCOUNTANT' THEN 'ALL'
    WHEN 'SALES'      THEN 'OWN'
    WHEN 'TEACHER'    THEN 'OWN'
    ELSE default_scope_type
END;

ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_default_scope_type_check;
ALTER TABLE roles ADD CONSTRAINT roles_default_scope_type_check
    CHECK (default_scope_type IN ('CLIENT', 'OWN', 'ALL'));

DROP INDEX IF EXISTS idx_employee_profiles_branch;

ALTER TABLE employee_profiles
    DROP COLUMN IF EXISTS branch_id,
    DROP COLUMN IF EXISTS department_id,
    DROP COLUMN IF EXISTS job_title,
    DROP COLUMN IF EXISTS scope_type;

DROP TABLE IF EXISTS departments;
