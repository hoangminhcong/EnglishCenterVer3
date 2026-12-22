-- ============================================================================
-- 001_seed_core_data.sql
-- Dữ liệu khởi tạo chuẩn (idempotent — chạy lại nhiều lần không lỗi trùng)
-- Gồm: Fixed Roles, Permissions, Role-Permission Matrix, Schedule Slots,
-- Departments, Center Info, Branches, Courses, Combo & Bảng quy đổi TOEIC 0–100
-- ============================================================================

BEGIN;

-- 1. Vai trò ban đầu (migration 016 đã tạo ACCOUNTANT và quyền Kế toán)
INSERT INTO roles (code, label, short_badge, portal_type, default_scope_type, default_landing_route, description)
VALUES
    ('STUDENT',  'Học viên (Student)',             'Học viên',   'CLIENT', 'CLIENT', '/student',          'Học viên sử dụng cổng học tập, Vườn Từ và thi TOEIC Online.'),
    ('ADMIN',    'Quản trị hệ thống (Admin)',      'Admin',      'STAFF',  'ALL',    '/dashboard',        'Quản trị tài khoản nhân sự/học viên, CMS Website, khóa học & combo, bảng quy đổi TOEIC, đề thi online và báo cáo.'),
    ('SALES',    'Tư vấn tuyển sinh (Sale)',       'Sale',       'STAFF',  'OWN',    '/sales/dashboard',  'Quản lý khách hàng tiềm năng, nhận Lead từ website và lập hồ sơ đăng ký khóa lẻ/combo.'),
    ('ACADEMIC', 'Giáo vụ đào tạo',                'Giáo vụ',    'STAFF',  'ALL',    '/academic/students','Quản lý học viên, duyệt bảo lưu, hàng đợi xếp lớp, mở lớp, duyệt đơn giảng viên và khung buổi học.'),
    ('TEACHER',  'Giảng viên TOEIC',               'Giảng viên', 'STAFF',  'OWN',    '/teacher/dashboard','Quản lý kế hoạch dạy, điểm danh, giao/chấm bài tập, bảng điểm kiểm tra và lịch giảng dạy.')
ON CONFLICT (code) DO NOTHING;

-- 2. Danh mục quyền chi tiết (khớp 100% các màn hình đang mount)
INSERT INTO permissions (code, module_group, label)
VALUES
    -- Admin & Governance
    ('dashboard.view',            'Dashboard',           'Xem Admin Dashboard tổng quan'),
    ('training.view',             'Dashboard',           'Xem giám sát tổng quan lớp đào tạo & lịch khai giảng'),
    ('reports.view',              'Reports',             'Xem báo cáo thống kê tổng hợp'),
    ('accounts.view',             'Accounts & Roles',    'Xem danh sách tài khoản & hồ sơ nhân sự'),
    ('accounts.create',           'Accounts & Roles',    'Tạo tài khoản nhân sự mới theo Role cố định'),
    ('accounts.update',           'Accounts & Roles',    'Chỉnh sửa hồ sơ nhân sự'),
    ('accounts.lock',             'Accounts & Roles',    'Khóa / Mở khóa tài khoản nhân sự và học viên'),
    ('accounts.reset_password',   'Accounts & Roles',    'Đặt lại mật khẩu / cấp mật khẩu tạm thời'),
    ('accounts.grant_admin',      'Accounts & Roles',    'Được phép chọn Role ADMIN khi tạo tài khoản'),
    ('roles.view',                'Accounts & Roles',    'Xem ma trận Role cố định & quyền tương ứng'),
    ('courses.view',              'Courses',             'Xem danh mục khóa học & combo'),
    ('courses.create',            'Courses',             'Tạo khóa học & combo mới'),
    ('courses.update',            'Courses',             'Chỉnh sửa khóa học & combo'),
    ('courses.publish',           'Courses',             'Xuất bản / Tạm dừng khóa học trên Website'),
    ('center_info.view',          'Content CMS',         'Xem thông tin trung tâm'),
    ('center_info.update',        'Content CMS',         'Cập nhật thông tin trung tâm'),
    ('branches.view',             'Content CMS',         'Xem hệ thống cơ sở'),
    ('branches.create',           'Content CMS',         'Tạo cơ sở mới'),
    ('branches.update',           'Content CMS',         'Cập nhật thông tin cơ sở'),
    ('news.view',                 'Content CMS',         'Xem tin tức & thông báo'),
    ('news.create',               'Content CMS',         'Soạn tin tức mới'),
    ('news.update',               'Content CMS',         'Chỉnh sửa tin tức'),
    ('news.publish',              'Content CMS',         'Xuất bản / Lưu trữ tin tức'),
    ('achievements.view',         'Content CMS',         'Xem vinh danh học viên'),
    ('achievements.create',       'Content CMS',         'Thêm hồ sơ thành tích'),
    ('achievements.update',       'Content CMS',         'Cập nhật hồ sơ thành tích'),
    ('achievements.publish',      'Content CMS',         'Xuất bản vinh danh học viên'),
    ('tests.view',                'Learning Content',    'Xem đề thi Test Online'),
    ('tests.create',              'Learning Content',    'Tạo đề thi TOEIC'),
    ('tests.update',              'Learning Content',    'Biên tập đề thi TOEIC'),
    ('tests.publish',             'Learning Content',    'Kiểm định & Xuất bản đề thi'),
    ('toeic_config.view',         'TOEIC Configuration', 'Xem bảng quy đổi điểm TOEIC'),
    ('toeic_config.create',       'TOEIC Configuration', 'Tạo bảng quy đổi điểm TOEIC'),
    ('toeic_config.update',       'TOEIC Configuration', 'Sửa / Xóa bảng quy đổi điểm TOEIC'),
    ('toeic_config.activate',     'TOEIC Configuration', 'Kích hoạt bảng quy đổi điểm TOEIC'),

    -- Sales CRM
    ('sales.dashboard.view',      'Sales',               'Xem Sales Dashboard'),
    ('sales.leads.view',          'Sales',               'Xem khách hàng tiềm năng theo phạm vi'),
    ('sales.leads.create',        'Sales',               'Tạo mới khách hàng tiềm năng'),
    ('sales.leads.update',        'Sales',               'Cập nhật & nhận chăm sóc Lead Web'),
    ('sales.courses.view',        'Sales',               'Xem danh mục khóa học & combo để tư vấn'),
    ('sales.classes.view',        'Sales',               'Xem các lớp đang mở tuyển sinh toàn hệ thống'),
    ('sales.registrations.view',  'Sales',               'Xem danh sách đăng ký khóa học'),
    ('sales.registrations.create','Sales',               'Lập hồ sơ đăng ký khóa lẻ / combo'),
    ('sales.registrations.update','Sales',               'Cập nhật / Hủy hồ sơ đăng ký khóa học'),

    -- Academic
    ('academic.dashboard.view',   'Academic',            'Xem Academic Dashboard'),
    ('students.view',             'Academic',            'Xem danh sách & hồ sơ học viên'),
    ('students.create',           'Academic',            'Tạo hồ sơ học viên mới'),
    ('students.update',           'Academic',            'Cập nhật hồ sơ & trạng thái học viên'),
    ('classes.view',              'Academic',            'Xem danh sách & chi tiết lớp học'),
    ('classes.create',            'Academic',            'Mở lớp học mới'),
    ('classes.update',            'Academic',            'Duyệt mở lớp & phân công giảng viên'),
    ('classes.assign_students',   'Academic',            'Gán học viên vào lớp'),
    ('classes.transfer_students', 'Academic',            'Điều chuyển lớp học viên'),
    ('class-placement.view',      'Academic',            'Xem hàng đợi xếp lớp'),
    ('class-placement.assign',    'Academic',            'Xếp lớp & sửa cam kết đầu ra'),
    ('student-status.view',       'Academic',            'Xem yêu cầu học vụ của học viên'),
    ('student-status.manage',     'Academic',            'Duyệt bảo lưu & xử lý trạng thái học tập'),
    ('course-content.view',       'Academic',            'Xem nội dung buổi học theo khóa'),
    ('course-content.update',     'Academic',            'Tạo / Sửa nội dung buổi học theo khóa'),

    -- Teacher
    ('teacher.dashboard.view',    'Teacher',             'Xem Teacher Dashboard'),
    ('teacher.classes.view',      'Teacher',             'Xem các lớp được phân công'),
    ('teacher.schedule.view',     'Teacher',             'Xem lịch giảng dạy & lớp đang mở'),
    ('teacher.schedule.request',  'Teacher',             'Nộp đơn nhận dạy lớp đang mở'),
    ('teaching-plan.view',        'Teacher',             'Xem kế hoạch giảng dạy'),
    ('attendance.view',           'Teacher',             'Xem điểm danh buổi học'),
    ('attendance.create',         'Teacher',             'Điểm danh buổi học'),
    ('attendance.update',         'Teacher',             'Chỉnh sửa điểm danh kèm Audit Log'),
    ('assignments.view',          'Teacher',             'Xem bài tập về nhà & danh sách bài nộp'),
    ('assignments.create',        'Teacher',             'Giao bài tập về nhà mới cho lớp'),
    ('assignments.update',        'Teacher',             'Chỉnh sửa bài tập đã giao'),
    ('assignments.grade',         'Teacher',             'Đánh giá & nhận xét bài tập học viên'),
    ('grades.view',               'Teacher',             'Xem bảng điểm kiểm tra MID/FINAL'),
    ('grades.create',             'Teacher',             'Nhập điểm kiểm tra chính thức'),
    ('grades.update',             'Teacher',             'Cập nhật điểm kiểm tra kèm Audit Log')
ON CONFLICT (code) DO NOTHING;

-- 3. Ánh xạ Role <-> Permission cố định (ADMIN không kiêm tác nghiệp Sale/Academic/Teacher)
WITH matrix(role_code, perm_code) AS (
    VALUES
        -- ADMIN
        ('ADMIN', 'dashboard.view'), ('ADMIN', 'training.view'), ('ADMIN', 'reports.view'),
        ('ADMIN', 'accounts.view'), ('ADMIN', 'accounts.create'), ('ADMIN', 'accounts.update'),
        ('ADMIN', 'accounts.lock'), ('ADMIN', 'accounts.reset_password'), ('ADMIN', 'accounts.grant_admin'),
        ('ADMIN', 'roles.view'),
        ('ADMIN', 'courses.view'), ('ADMIN', 'courses.create'), ('ADMIN', 'courses.update'), ('ADMIN', 'courses.publish'),
        ('ADMIN', 'center_info.view'), ('ADMIN', 'center_info.update'),
        ('ADMIN', 'branches.view'), ('ADMIN', 'branches.create'), ('ADMIN', 'branches.update'),
        ('ADMIN', 'news.view'), ('ADMIN', 'news.create'), ('ADMIN', 'news.update'), ('ADMIN', 'news.publish'),
        ('ADMIN', 'achievements.view'), ('ADMIN', 'achievements.create'), ('ADMIN', 'achievements.update'), ('ADMIN', 'achievements.publish'),
        ('ADMIN', 'tests.view'), ('ADMIN', 'tests.create'), ('ADMIN', 'tests.update'), ('ADMIN', 'tests.publish'),
        ('ADMIN', 'toeic_config.view'), ('ADMIN', 'toeic_config.create'), ('ADMIN', 'toeic_config.update'), ('ADMIN', 'toeic_config.activate'),
        -- SALES
        ('SALES', 'sales.dashboard.view'), ('SALES', 'sales.leads.view'), ('SALES', 'sales.leads.create'),
        ('SALES', 'sales.leads.update'), ('SALES', 'sales.courses.view'), ('SALES', 'sales.classes.view'),
        ('SALES', 'sales.registrations.view'), ('SALES', 'sales.registrations.create'), ('SALES', 'sales.registrations.update'),
        -- ACADEMIC
        ('ACADEMIC', 'academic.dashboard.view'), ('ACADEMIC', 'students.view'), ('ACADEMIC', 'students.create'),
        ('ACADEMIC', 'students.update'), ('ACADEMIC', 'classes.view'), ('ACADEMIC', 'classes.create'),
        ('ACADEMIC', 'classes.update'), ('ACADEMIC', 'classes.assign_students'), ('ACADEMIC', 'classes.transfer_students'),
        ('ACADEMIC', 'class-placement.view'), ('ACADEMIC', 'class-placement.assign'),
        ('ACADEMIC', 'student-status.view'), ('ACADEMIC', 'student-status.manage'),
        ('ACADEMIC', 'course-content.view'), ('ACADEMIC', 'course-content.update'),
        -- TEACHER
        ('TEACHER', 'teacher.dashboard.view'), ('TEACHER', 'teacher.classes.view'),
        ('TEACHER', 'teacher.schedule.view'), ('TEACHER', 'teacher.schedule.request'),
        ('TEACHER', 'teaching-plan.view'), ('TEACHER', 'attendance.view'),
        ('TEACHER', 'attendance.create'), ('TEACHER', 'attendance.update'),
        ('TEACHER', 'assignments.view'), ('TEACHER', 'assignments.create'),
        ('TEACHER', 'assignments.update'), ('TEACHER', 'assignments.grade'),
        ('TEACHER', 'grades.view'), ('TEACHER', 'grades.create'), ('TEACHER', 'grades.update')
)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM matrix m
JOIN roles r ON r.code = m.role_code
JOIN permissions p ON p.code = m.perm_code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 4. Phòng ban nội bộ
INSERT INTO departments (code, name)
VALUES
    ('ADMIN',    'Ban Quản trị Hệ thống'),
    ('SALES',    'Phòng Tư vấn Tuyển sinh'),
    ('ACADEMIC', 'Phòng Giáo vụ Đào tạo'),
    ('TEACHING', 'Ban Chuyên môn & Giảng viên')
ON CONFLICT (code) DO NOTHING;

-- 5. Khung ca học chuẩn (GET /public/schedules/references)
INSERT INTO schedule_slots (id, label, study_days, start_time, end_time, display_order)
VALUES
    ('246-18', 'Thứ 2–4–6 · 18:00', 'Thứ 2 - Thứ 4 - Thứ 6', '18:00', '20:00', 1),
    ('246-20', 'Thứ 2–4–6 · 20:00', 'Thứ 2 - Thứ 4 - Thứ 6', '20:00', '22:00', 2),
    ('357-18', 'Thứ 3–5–7 · 18:00', 'Thứ 3 - Thứ 5 - Thứ 7', '18:00', '20:00', 3),
    ('357-20', 'Thứ 3–5–7 · 20:00', 'Thứ 3 - Thứ 5 - Thứ 7', '20:00', '22:00', 4)
ON CONFLICT (id) DO NOTHING;

-- 6. Thông tin chung của Trung tâm (Singleton)
INSERT INTO center_info (
    singleton_key, name, slogan, intro, hotline, email, address, working_hours, social_links, copyright_text
)
VALUES (
    'DEFAULT',
    'English Center',
    'Chỉ cần cố gắng – Học là đỗ',
    'Hệ thống đào tạo TOEIC thực chiến với lộ trình rõ ràng, bám sát đề thi ETS.',
    '0988 123 456',
    'contact@englishcenter.edu.vn',
    'Hà Nội, Việt Nam',
    '[{"id":"wh-1","label":"Thứ 2 – Chủ nhật","time":"08:00 – 21:00","note":"Tư vấn & kiểm tra trình độ đầu vào"}]'::jsonb,
    '{"facebook":"","zalo":"","messenger":"","instagram":"","youtube":"","tiktok":""}'::jsonb,
    '© 2026 English Center. All rights reserved.'
)
ON CONFLICT (singleton_key) DO NOTHING;

-- 7. Hệ thống cơ sở mẫu
INSERT INTO branches (code, name, short_label, study_mode, city, district, address, phone, email, display_order)
VALUES
    ('CS1-HD', 'Cơ sở 1 – Hà Đông',       'Hà Đông',      'Offline', 'Hà Nội', 'Hà Đông',       'Trần Phú, Hà Đông, Hà Nội',           '0243 000 0001', 'hadong@englishcenter.edu.vn',    1),
    ('CS2-NTL','Cơ sở 2 – Nam Từ Liêm',   'Nam Từ Liêm',  'Offline', 'Hà Nội', 'Nam Từ Liêm',   'Nhổn, Nam Từ Liêm, Hà Nội',           '0243 000 0002', 'namtuliem@englishcenter.edu.vn', 2),
    ('CS3-HBT','Cơ sở 3 – Hai Bà Trưng',  'Hai Bà Trưng', 'Offline', 'Hà Nội', 'Hai Bà Trưng',  'Tạ Quang Bửu, Hai Bà Trưng, Hà Nội',  '0243 000 0003', 'hbt@englishcenter.edu.vn',       3),
    ('CS4-TS', 'Cơ sở 4 – Tây Sơn',       'Tây Sơn',      'Offline', 'Hà Nội', 'Đống Đa',       'Tây Sơn, Đống Đa, Hà Nội',            '0243 000 0004', 'tayson@englishcenter.edu.vn',    4),
    ('ONL',    'TOEIC Online (Trực tuyến)','Online',      'Online',  'Toàn quốc', '',            'Zoom LMS trực tuyến tương tác',       '0988 123 456',  'online@englishcenter.edu.vn',    5)
ON CONFLICT (code) DO NOTHING;

-- 8. Danh mục khóa học TOEIC chuẩn
INSERT INTO courses (
    code, slug, name, schedule_title, target_score_label, min_entry_score, passing_score,
    level_label, duration_label, sessions_count, listed_tuition_vnd, short_description,
    thumbnail_url, status, is_featured, display_order
)
VALUES
    ('FD-TOEIC',  'foundation-toeic', 'FOUNDATION TOEIC (Xây nền)', 'Foundation TOEIC', 'Xây dựng nền tảng', 0,   300, 'Mất gốc / Xây nền (0 -> 300+)', '2 tháng (24 buổi)', 24, 2400000, 'Khóa xây nền ngữ âm, từ vựng cốt lõi và cấu trúc câu căn bản cho người mới bắt đầu.', '/images/courses/foundation.png', 'ACTIVE', TRUE, 1),
    ('BG-TOEIC',  'beginners-toeic',  'BEGINNER''S TOEIC 350+',     'Beginner''s TOEIC','350+ TOEIC',        250, 400, 'Sơ cấp (250 -> 400+)',          '2 tháng (24 buổi)', 24, 3000000, 'Làm quen định dạng đề thi TOEIC Listening & Reading chuẩn ETS, nắm chắc chiến thuật Part 1, 2, 5.', '/images/courses/beginners.png', 'ACTIVE', TRUE, 2),
    ('CB-TOEIC',  'camp-bomb-toeic',  'CAMP BOMB TOEIC 450+',       'Camp Bomb TOEIC',  '450–600+ TOEIC',    350, 550, 'Trung cấp (350 -> 550+)',       '2 tháng (24 buổi)', 24, 3600000, 'Tăng tốc giải đề, đạt chuẩn đầu ra Đại học 450–600+ TOEIC.', '/images/courses/camp-bomb.png', 'ACTIVE', TRUE, 3),
    ('SUB-TOEIC', 'submarine-toeic',  'SUBMARINE TOEIC 700+',       'Submarine TOEIC',  '700–900+ TOEIC',    500, 750, 'Chuyên sâu (500 -> 750+)',      '2 tháng (24 buổi)', 24, 4800000, 'Luyện chuyên sâu Part 3, 4, 6, 7 tốc độ cao chinh phục mục tiêu 700–900+ TOEIC.', '/images/courses/submarine.png', 'ACTIVE', TRUE, 4)
ON CONFLICT (code) DO NOTHING;

-- 9. Combo lộ trình khóa học mẫu
INSERT INTO course_combos (code, name, price_vnd, status)
VALUES ('COMBO-FD-CB', 'Lộ trình Foundation → Camp Bomb 550+', 5400000, 'ACTIVE')
ON CONFLICT (code) DO NOTHING;

INSERT INTO course_combo_items (combo_id, course_id, step_order)
SELECT cc.id, c.id, v.step_order
FROM (VALUES ('FD-TOEIC', 1), ('CB-TOEIC', 2)) AS v(course_code, step_order)
JOIN course_combos cc ON cc.code = 'COMBO-FD-CB'
JOIN courses c ON c.code = v.course_code
ON CONFLICT (combo_id, step_order) DO NOTHING;

-- 10. Bảng quy đổi điểm chuẩn TOEIC Listening & Reading (0–100 câu đúng -> 5–495 điểm)
INSERT INTO toeic_conversion_tables (version_code, title, effective_from, status)
VALUES (
    'ETS-CONV-2026',
    'Bảng quy đổi điểm chuẩn TOEIC Listening & Reading (0–100 câu)',
    DATE '2026-01-01',
    'active'
)
ON CONFLICT (version_code) DO NOTHING;

INSERT INTO toeic_conversion_rows (
    conversion_table_id, raw_correct_count, correct_count_label, listening_scaled_score, reading_scaled_score
)
SELECT
    t.id,
    n AS raw_correct_count,
    n || ' câu đúng' AS correct_count_label,
    CASE
        WHEN n = 0  THEN 5
        WHEN n <= 75 THEN (n + 2) * 5
        WHEN n <= 95 THEN (n + 3) * 5
        ELSE 495
    END AS listening_scaled_score,
    CASE
        WHEN n <= 2 THEN 5
        ELSE (n - 1) * 5
    END AS reading_scaled_score
FROM toeic_conversion_tables t
CROSS JOIN generate_series(0, 100) AS gs(n)
WHERE t.version_code = 'ETS-CONV-2026'
ON CONFLICT (conversion_table_id, raw_correct_count) DO NOTHING;

COMMIT;
