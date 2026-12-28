-- ============================================================================
-- 018_single_role_per_user.sql
-- Cố định ràng buộc mỗi tài khoản (user_id) chỉ được gán duy nhất 1 vai trò
-- trong bảng user_role_assignments.
-- ============================================================================

ALTER TABLE user_role_assignments
    DROP CONSTRAINT IF EXISTS user_role_assignments_user_id_role_id_key;

ALTER TABLE user_role_assignments
    ADD CONSTRAINT user_role_assignments_user_id_key UNIQUE (user_id);
