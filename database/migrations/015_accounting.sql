-- Các quyền hệ thống cần có cả khi nâng cấp DB đã seed trước đây.
ALTER TABLE roles DROP CONSTRAINT roles_code_check;
ALTER TABLE roles ADD CONSTRAINT roles_code_check
    CHECK (code IN ('STUDENT','ADMIN','SALES','ACADEMIC','TEACHER','ACCOUNTANT'));

INSERT INTO roles(code,label,short_badge,portal_type,default_scope_type,default_landing_route,description)
VALUES ('ACCOUNTANT','Kế toán','Kế toán','STAFF','ALL','/accounting/overview',
        'Đối soát học phí, hoàn tiền, trả lương và quản lý sổ quỹ.');
INSERT INTO departments(code,name) VALUES ('ACCOUNTING','Phòng Kế toán') ON CONFLICT DO NOTHING;
INSERT INTO permissions(code,module_group,label) VALUES
    ('finance.dashboard.view', 'Accounting', 'Xem tổng quan tài chính'),
    ('finance.payments.view', 'Accounting', 'Tra cứu phiếu thu và hoàn tiền'),
    ('finance.payments.update', 'Accounting', 'Duyệt phiếu thu'),
    ('finance.refunds.create', 'Accounting', 'Lập phiếu hoàn tiền'),
    ('finance.payroll.view', 'Accounting', 'Xem bảng lương'),
    ('finance.payroll.update', 'Accounting', 'Cập nhật đơn giá và bảng lương'),
    ('finance.payroll.pay', 'Accounting', 'Xác nhận chi lương'),
    ('finance.payroll.lock', 'Accounting', 'Khóa và mở lại kỳ lương'),
    ('finance.expenses.view', 'Accounting', 'Xem chi phí và sổ quỹ'),
    ('finance.expenses.create', 'Accounting', 'Lập phiếu chi')
ON CONFLICT (code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code='ACCOUNTANT' AND p.code IN ('finance.dashboard.view',
    'finance.payments.view',
    'finance.payments.update',
    'finance.refunds.create',
    'finance.payroll.view',
    'finance.payroll.update',
    'finance.payroll.pay',
    'finance.payroll.lock',
    'finance.expenses.view',
    'finance.expenses.create');

ALTER TABLE enrollments ADD COLUMN payment_method text CHECK (payment_method IN ('BANK','CASH')),
    ADD COLUMN original_price_vnd bigint CHECK (original_price_vnd >= 0);

CREATE SEQUENCE accounting_document_seq;
CREATE TABLE tuition_receipts (
    enrollment_id uuid PRIMARY KEY REFERENCES enrollments,
    code text NOT NULL UNIQUE DEFAULT ('PT-' || nextval('accounting_document_seq')),
    student_name text NOT NULL, phone text NOT NULL, product text NOT NULL,
    branch_id uuid NOT NULL REFERENCES branches, sale_id uuid REFERENCES user_accounts,
    original_vnd bigint NOT NULL CHECK (original_vnd >= 0),
    amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
    method text NOT NULL CHECK (method IN ('CASH','BANK')),
    reference text NOT NULL,
    booked_on date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid NOT NULL REFERENCES user_accounts
);
CREATE INDEX receipt_month ON tuition_receipts(booked_on,sale_id);
CREATE UNIQUE INDEX receipt_bank_ref ON tuition_receipts(lower(reference)) WHERE method='BANK' AND reference<>'';

CREATE TABLE tuition_refunds (
    id uuid PRIMARY KEY,
    code text NOT NULL UNIQUE DEFAULT ('HT-' || nextval('accounting_document_seq')),
    enrollment_id uuid NOT NULL REFERENCES tuition_receipts,
    amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
    method text NOT NULL CHECK (method IN ('CASH','BANK')),
    reason text NOT NULL, booked_on date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), created_by uuid NOT NULL REFERENCES user_accounts
);
CREATE INDEX refund_original ON tuition_refunds(enrollment_id);
CREATE INDEX refund_month ON tuition_refunds(booked_on);

CREATE TABLE accounting_expenses (
    id uuid PRIMARY KEY,
    code text NOT NULL UNIQUE DEFAULT ('PC-' || nextval('accounting_document_seq')),
    category text NOT NULL CHECK (category IN ('PRINT','UTILITIES','MARKETING','RENT','EQUIPMENT','OTHER')),
    description text NOT NULL, branch_id uuid REFERENCES branches,
    method text NOT NULL CHECK (method IN ('CASH','BANK')),
    amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
    booked_on date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid NOT NULL REFERENCES user_accounts
);
CREATE INDEX expense_month ON accounting_expenses(booked_on);

-- Chỉ lấy ghi danh còn hiệu lực và chưa duyệt. Không sinh thêm phiếu khi chuyển lớp.
CREATE VIEW pending_tuition AS
SELECT e.id AS enrollment_id,e.version,e.enrollment_code AS code,e.branch_id,
       e.owner_sale_user_id AS sale_id,coalesce(l.full_name,s.full_name,'') AS student_name,
       coalesce(l.phone,s.phone,'') AS phone,coalesce(cb.name,c.name) AS product,
       coalesce(e.original_price_vnd,e.agreed_tuition_vnd) AS original_vnd,
       e.agreed_tuition_vnd AS amount_vnd,e.payment_method AS method,e.registered_at AS booked_on
FROM enrollments e JOIN courses c ON c.id=e.course_id
LEFT JOIN course_combos cb ON cb.id=e.combo_id
LEFT JOIN leads l ON l.id=e.lead_id LEFT JOIN student_profiles s ON s.id=e.student_id
WHERE e.registration_status='ENROLLED' AND e.agreed_tuition_vnd>0
  AND NOT EXISTS (SELECT 1 FROM tuition_receipts t WHERE t.enrollment_id=e.id);

CREATE TABLE payroll_settings (
    singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
    version integer NOT NULL DEFAULT 1,
    rates jsonb NOT NULL, updated_by uuid REFERENCES user_accounts
);
INSERT INTO payroll_settings(rates) VALUES
('{"teacher":{},"academicBase":0,"perClass":0,"salesBase":0,"percent":0}');

-- Dữ liệu chốt của từng kỳ, bao gồm đơn giá và số lượng tại thời điểm chi hoặc khóa.
CREATE TABLE payroll_periods (
    period date PRIMARY KEY CHECK (extract(day from period)=1),
    version integer NOT NULL, locked boolean NOT NULL, lines jsonb NOT NULL,
    updated_by uuid NOT NULL REFERENCES user_accounts, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE salary_payments (
    period date NOT NULL REFERENCES payroll_periods, employee_id uuid NOT NULL REFERENCES employee_profiles,
    branch_id uuid REFERENCES branches, amount_vnd bigint NOT NULL CHECK (amount_vnd>0),
    created_by uuid NOT NULL REFERENCES user_accounts, created_at timestamptz NOT NULL DEFAULT now(),
    booked_on date NOT NULL, PRIMARY KEY(period,employee_id)
);
CREATE INDEX salary_month ON salary_payments(booked_on);

CREATE VIEW accounting_ledger AS
SELECT booked_on,branch_id,method,'RECEIPT' AS kind, amount_vnd AS delta FROM tuition_receipts
UNION ALL SELECT f.booked_on,r.branch_id,f.method,'REFUND',-f.amount_vnd
    FROM tuition_refunds f JOIN tuition_receipts r USING (enrollment_id)
UNION ALL SELECT booked_on,branch_id,method,'EXPENSE',-amount_vnd FROM accounting_expenses
UNION ALL SELECT booked_on,branch_id,'BANK','SALARY',-amount_vnd FROM salary_payments;

-- Trên Supabase, không cho client đọc hoặc ghi trực tiếp các sổ và view tài chính.
DO $$
DECLARE client_role text;
BEGIN
    FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
        EXECUTE format('REVOKE ALL ON tuition_receipts, tuition_refunds, accounting_expenses,
            payroll_settings, payroll_periods, salary_payments, pending_tuition, accounting_ledger FROM %I', client_role);
        EXECUTE format('REVOKE ALL ON SEQUENCE accounting_document_seq FROM %I', client_role);
    END LOOP;
END $$;
