-- ============================================================================
-- 011_add_missing_workflow_columns.sql
-- Migration bổ sung thuần (additive) các cột còn thiếu để đồng nhất 100%
-- giữa UI (client-web & staff-web), OpenAPI Phase 01–13 và PostgreSQL.
-- KHÔNG chỉnh sửa các migration 001–010 đã được Flyway áp dụng.
-- ============================================================================

-- 1. Phase 09 & 10: Lưu ngày thi chính thức (exam_date) trên bảng điểm MID/FINAL
ALTER TABLE official_exam_grades
    ADD COLUMN IF NOT EXISTS exam_date DATE;

-- 2. Phase 10 & 08: Lưu hình thức quay lại học (CONTINUE | REPEAT) khi học viên gửi yêu cầu RETURN
ALTER TABLE student_academic_requests
    ADD COLUMN IF NOT EXISTS resume_mode VARCHAR(16);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_student_academic_requests_resume_mode'
    ) THEN
        ALTER TABLE student_academic_requests
            ADD CONSTRAINT chk_student_academic_requests_resume_mode
            CHECK (resume_mode IS NULL OR resume_mode IN ('CONTINUE', 'REPEAT'));
    END IF;
END $$;

-- 3. Phase 13: Đồng nhất độ dài cột từ vựng Vườn Từ với giới hạn nhập liệu trên UI (180 / 400 / 180)
ALTER TABLE vocab_words
    ALTER COLUMN en  TYPE VARCHAR(180),
    ALTER COLUMN vi  TYPE VARCHAR(400),
    ALTER COLUMN ipa TYPE VARCHAR(180);
