-- Mã hiển thị dùng dãy số riêng theo nghiệp vụ. Không đổi UUID hay đánh lại số
-- chứng từ đã phát hành khi nâng cấp một cơ sở dữ liệu khác.
SET LOCAL lock_timeout = '5s';
LOCK TABLE student_profiles, leads, enrollments, student_academic_requests,
           tuition_receipts, tuition_refunds, accounting_expenses IN SHARE ROW EXCLUSIVE MODE;

CREATE SEQUENCE student_code_seq;
CREATE SEQUENCE enrollment_code_seq;
CREATE SEQUENCE academic_request_code_seq;
CREATE SEQUENCE receipt_code_seq;
CREATE SEQUENCE refund_code_seq;
CREATE SEQUENCE expense_code_seq;

-- Nhận tiếp dãy số đã có khi nhập dữ liệu trước khi migrate.
DO $init$
DECLARE
    series record;
    writer record;
BEGIN
    FOR series IN
        WITH codes(prefix, number) AS (
            SELECT 'HV', substring(student_code FROM '^HV([0-9]+)$') FROM student_profiles
            UNION ALL SELECT 'HV', substring(student_code FROM '^HV([0-9]+)$') FROM leads
            UNION ALL SELECT 'GD', substring(enrollment_code FROM '^GD([0-9]+)$') FROM enrollments
            UNION ALL SELECT 'YC', substring(request_code FROM '^YC([0-9]+)$') FROM student_academic_requests
            UNION ALL SELECT 'PT', substring(code FROM '^PT([0-9]+)$') FROM tuition_receipts
            UNION ALL SELECT 'HT', substring(code FROM '^HT([0-9]+)$') FROM tuition_refunds
            UNION ALL SELECT 'PC', substring(code FROM '^PC([0-9]+)$') FROM accounting_expenses
        )
        SELECT s.seq, coalesce(max(c.number::bigint), 0) + 1 AS first_number
        FROM (VALUES ('HV','student_code_seq'), ('GD','enrollment_code_seq'),
                     ('YC','academic_request_code_seq'), ('PT','receipt_code_seq'),
                     ('HT','refund_code_seq'), ('PC','expense_code_seq')) s(prefix,seq)
        LEFT JOIN codes c USING (prefix) GROUP BY s.seq
    LOOP
        PERFORM setval(series.seq::regclass, series.first_number, false);
    END LOOP;

    -- Kế thừa quyền cấp số của backend từ 016, không cấp quyền sửa bộ đếm.
    FOR writer IN
        SELECT DISTINCT r.rolname
        FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
        JOIN pg_roles r ON r.oid=a.grantee
        WHERE c.oid='accounting_document_seq'::regclass AND a.privilege_type='USAGE'
          AND r.oid<>c.relowner AND r.rolname NOT IN ('anon','authenticated')
    LOOP
        EXECUTE format('GRANT USAGE ON SEQUENCE student_code_seq, enrollment_code_seq,
            academic_request_code_seq, receipt_code_seq, refund_code_seq, expense_code_seq TO %I', writer.rolname);
    END LOOP;
    FOR writer IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')
    LOOP
        EXECUTE format('REVOKE ALL ON SEQUENCE student_code_seq, enrollment_code_seq,
            academic_request_code_seq, receipt_code_seq, refund_code_seq, expense_code_seq FROM %I', writer.rolname);
    END LOOP;
END $init$;

-- Tối thiểu bốn chữ số, không cắt mất phần cuối từ số 10000 trở đi.
CREATE FUNCTION business_code(prefix text, n bigint) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT prefix || lpad(n::text, greatest(4, length(n::text)), '0')
$$;

ALTER TABLE tuition_receipts ALTER COLUMN code SET DEFAULT business_code('PT',nextval('receipt_code_seq'));
ALTER TABLE tuition_refunds ALTER COLUMN code SET DEFAULT business_code('HT',nextval('refund_code_seq'));
ALTER TABLE accounting_expenses ALTER COLUMN code SET DEFAULT business_code('PC',nextval('expense_code_seq'));

-- Hỗ trợ cả backend cũ gửi sẵn mã UUID và các lệnh INSERT không truyền mã.
CREATE FUNCTION assign_business_code() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
    CASE TG_TABLE_NAME
        WHEN 'student_profiles' THEN
            NEW.student_code := business_code('HV',nextval('student_code_seq'));
        WHEN 'leads' THEN
            IF NEW.linked_student_id IS NOT NULL THEN
                SELECT student_code INTO STRICT NEW.student_code
                FROM student_profiles WHERE id=NEW.linked_student_id FOR NO KEY UPDATE;
                -- Một học viên có thể có nhiều hồ sơ tư vấn. Giữ mã riêng cho
                -- hồ sơ phụ vì leads.student_code phải duy nhất.
                IF NOT EXISTS (SELECT FROM leads WHERE student_code=NEW.student_code AND id<>NEW.id) THEN
                    RETURN NEW;
                END IF;
            END IF;
            IF NEW.bucket='WEB_UNASSIGNED' THEN
                NEW.student_code := NULL;
            ELSIF TG_OP='INSERT' OR OLD.student_code IS NULL OR
                    (OLD.linked_student_id IS NOT NULL AND NEW.linked_student_id IS DISTINCT FROM OLD.linked_student_id) THEN
                NEW.student_code := business_code('HV',nextval('student_code_seq'));
            ELSE
                NEW.student_code := OLD.student_code;
            END IF;
        WHEN 'enrollments' THEN
            NEW.enrollment_code := business_code('GD',nextval('enrollment_code_seq'));
        WHEN 'student_academic_requests' THEN
            NEW.request_code := business_code('YC',nextval('academic_request_code_seq'));
    END CASE;
    RETURN NEW;
END $$;

CREATE TRIGGER assign_student_code BEFORE INSERT ON student_profiles
    FOR EACH ROW EXECUTE FUNCTION assign_business_code();
CREATE TRIGGER assign_lead_code BEFORE INSERT OR UPDATE OF bucket, student_code, linked_student_id ON leads
    FOR EACH ROW EXECUTE FUNCTION assign_business_code();
CREATE TRIGGER assign_enrollment_code BEFORE INSERT ON enrollments
    FOR EACH ROW EXECUTE FUNCTION assign_business_code();
CREATE TRIGGER assign_request_code BEFORE INSERT ON student_academic_requests
    FOR EACH ROW EXECUTE FUNCTION assign_business_code();
