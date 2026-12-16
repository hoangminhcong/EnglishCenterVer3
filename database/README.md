# English Center V3 — PostgreSQL Database & Migrations

Thư mục này chứa các lệnh SQL khởi tạo cơ sở dữ liệu **PostgreSQL** cho **135 API** trong [SYSTEM_API_OVERVIEW.md](../frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md) và các hợp đồng dữ liệu của `client-web` và `staff-web`.

> Đã loại bỏ hoàn toàn các phân hệ không còn dùng (Study Zone, Kế toán/Học phí riêng, Tuyển dụng, Khung thang điểm & Mốc TOEIC, cột BTVN số trong khung buổi học) và bổ sung đầy đủ các tính năng mới (Vườn Từ 14 API, điểm Listening/Reading tự tính ở Vinh danh học viên, BTVN Rich-HTML giao toàn lớp, bảng quy đổi TOEIC 0–100 câu đúng).

---

## 1. Cấu trúc thư mục

```text
database/
├── migrations/
│   ├── 001_extensions_and_helpers.sql      # Extension pgcrypto, bảng _migrations, trigger updated_at
│   ├── 002_auth_rbac_users.sql             # Cơ sở, phòng ban, 5 roles cố định, RBAC, tài khoản, hồ sơ NV/HV, phiên & audit
│   ├── 003_cms_and_media.sql               # Media upload, thông tin trung tâm, tin tức, vinh danh học viên (LC/RC/Total)
│   ├── 004_courses_and_combos.sql          # Khóa học TOEIC, combo theo thứ tự lộ trình, nội dung buổi học
│   ├── 005_classes_and_schedules.sql       # Khung ca học, lớp học, đơn nhận dạy của giảng viên, lịch buổi học
│   ├── 006_sales_leads_registrations.sql   # Leads CRM, đăng ký khóa/combo, yêu cầu học vụ, hàng đợi xếp lớp, chuyển lớp, idempotency
│   ├── 007_teaching_attendance_grades.sql  # Điểm danh & audit, BTVN rich-HTML, bài nộp & chấm bài, bảng điểm 8 phần TOEIC
│   ├── 008_toeic_config_and_tests.sql      # Bảng quy đổi TOEIC 0–100, ngân hàng đề thi, phiên bản, Part 1–7, câu hỏi & đáp án tách biệt
│   ├── 009_toeic_attempts_and_results.sql  # Lượt thi TOEIC online, đáp án đã chọn, audio one-shot, kết quả chấm điểm
│   ├── 010_student_vocabulary_garden.sql   # Vườn Từ cá nhân: vườn từ, chậu từ, từ vựng (batch 5, level 0/3/6), Speed Review & streak
│   └── 011_add_missing_workflow_columns.sql # Bổ sung thuần: official_exam_grades.exam_date, student_academic_requests.resume_mode, mở rộng độ dài vocab_words
├── seed/
│   └── 001_seed_core_data.sql              # Dữ liệu khởi tạo chuẩn (roles, permissions, ca học, cơ sở, khóa học, bảng quy đổi TOEIC 0–100)
├── run_migrations.ps1                      # Script chạy tự động toàn bộ migrations + seed bằng psql
└── README.md
```

---

## 2. Cách chạy khởi tạo Database (PostgreSQL 15+)

Với backend hiện tại, dùng [Flyway trên PostgreSQL local](../backend/docs/DATABASE.md). Hai cách dưới đây dành cho môi trường cũ. Không dùng chung các cách này với Flyway trên cùng database vì lịch sử migration được theo dõi riêng.

### Cách 1: Chạy bằng script PowerShell
```powershell
# 1. Tạo database mới (nếu chưa có)
createdb -U postgres english_center_v3

# 2. Chạy toàn bộ 10 migrations + dữ liệu seed chuẩn
cd d:\EnglishCenterV3\database
.\run_migrations.ps1 -DatabaseUrl "postgresql://postgres:postgres@localhost:5432/english_center_v3" -Seed
```

### Cách 2: Chạy thủ công từng file bằng `psql`
```powershell
psql "postgresql://postgres:postgres@localhost:5432/english_center_v3" -v ON_ERROR_STOP=1 -f migrations/001_extensions_and_helpers.sql
psql "postgresql://postgres:postgres@localhost:5432/english_center_v3" -v ON_ERROR_STOP=1 -f migrations/002_auth_rbac_users.sql
# ... chạy lần lượt đến 010_student_vocabulary_garden.sql
psql "postgresql://postgres:postgres@localhost:5432/english_center_v3" -v ON_ERROR_STOP=1 -f seed/001_seed_core_data.sql
```

---

## 3. Đối chiếu 56 bảng với 135 API

| File Migration | Các bảng tạo mới | Phục vụ nhóm API |
| :--- | :--- | :--- |
| `001` | `_migrations` | Quản lý phiên bản migration |
| `002` | `branches`, `departments`, `roles`, `permissions`, `role_permissions`, `user_accounts`, `user_role_assignments`, `employee_profiles`, `student_profiles`, `auth_sessions`, `password_reset_tokens`, `account_audit_logs` | Auth (#1–10, #135), Public Branches (#12), Admin Accounts & Roles (#50–56), Admin Branches (#57–59) |
| `003` | `media_assets`, `center_info`, `news_posts`, `student_achievements` | Public CMS (#11, #17–19), Admin CMS (#60–67), Media Upload (#88) |
| `004` | `courses`, `course_combos`, `course_combo_items`, `course_syllabus_sessions` | Public Courses (#13–14), Admin Courses & Combos (#68–73), Sale Options (#101), Academic Syllabus (#111–113) |
| `005` | `schedule_slots`, `classes`, `teacher_class_applications`, `class_sessions` | Public Schedules (#15–16), Admin Training (#89–91), Academic Classes (#108–110), Teacher Schedule/Plans (#121–125) |
| `006` | `leads`, `enrollments`, `student_academic_requests`, `placement_queue`, `class_transfer_history`, `idempotency_keys` | Public Consultation (#20), Student Portal (#33, #35), Sales CRM (#94–107), Academic Students & Queue (#114–120) |
| `007` | `attendance_records`, `attendance_audit_logs`, `class_assignments`, `assignment_submissions`, `official_exam_grades`, `grade_audit_logs` | Student Assignment Submit (#34), Teacher Attendance/Assignments/Grades (#126–134) |
| `008` | `toeic_conversion_tables`, `toeic_conversion_rows`, `toeic_tests`, `toeic_test_versions`, `toeic_test_parts`, `toeic_question_groups`, `toeic_questions`, `toeic_question_options`, `toeic_answer_keys`, `toeic_test_working_drafts` | Public Tests (#21–23), Admin TOEIC Config (#74–78), Admin Test Authoring (#79–87) |
| `009` | `toeic_test_attempts`, `toeic_attempt_answers`, `toeic_attempt_audio_states`, `toeic_test_results` | Test Online Attempts & History (#24–32), Reports (#92–93) |
| `010` | `vocab_courses`, `vocab_pots`, `vocab_words`, `vocab_speed_review_wins`, `vocab_student_activity` | Student Vocabulary Garden — Vườn Từ (#36–49) |
