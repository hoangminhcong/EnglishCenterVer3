# Phân công phát triển English Center V3

| Thành viên | Tỷ lệ dự kiến | Số API phụ trách chính | Phạm vi phụ trách |
|---|---:|---:|---|
| Công | 30% | 45/157 | Luồng chính từ khi Sale tiếp nhận học viên đến khi Giáo vụ xử lý nguyện vọng (`#33–35`, `#94–134`, `#139`) |
| Anh Đoàn | 50% | 94/157 | Nền tảng dùng chung, Admin, website công khai, thi TOEIC, từ vựng và báo cáo (`#1–32`, `#36–93`, `#135–138`) |
| Đạt | 20% | 18/157 | Kế toán, ưu đãi, tính học phí và xuất chứng từ/báo cáo tài chính (`#140–157`, phối hợp logic giá ở `#101`, `#104–107`) |

Tỷ lệ trên là ước tính tổng khối lượng lập trình (tính cả độ phức tạp giao dịch, giao diện, xuất chứng từ PDF/Excel, không chỉ đếm thuần số lượng endpoint). Mỗi người phụ trách trọn gói giao diện, API, xử lý dữ liệu, tài liệu OpenAPI và kiểm thử cho các API mình nhận. Toàn bộ **157 API** dưới đây đối chiếu trực tiếp với [tổng quan API](frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md) (base URL `/api/v1`).

---

## Công · 30% · Luồng học viên và vận hành lớp (45 API)

**Sale tiếp nhận → Ghi danh → Xếp lớp → Học và đánh giá → Giáo vụ xử lý nguyện vọng**

- **Frontend chính:** [Sale](frontend/apps/staff-web/src/features/sales), [Giáo vụ](frontend/apps/staff-web/src/features/academic), [Giảng viên](frontend/apps/staff-web/src/features/teacher), [Học viên](frontend/apps/client-web/src/features/student-portal).
- **Backend chính:** `modules/sales` (`LeadController`, `RegistrationController`), `modules/training` (`AcademicController`, `PlacementController`, `TeacherScheduleController`, `TeacherController`), `modules/student` (`StudentPortalController`).
- **Tài liệu đối chiếu:** Giai đoạn 06–10 trong `frontend/docs/api-contract/phases/`.

### 1. Giai đoạn 06 · Sales CRM (14 API · `#94–107`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 94 | `GET /staff/sales/dashboard` | `LeadController` | Chỉ số hiệu suất tháng của Sale (khách mới, khách ghi danh, tỷ lệ chuyển đổi) |
| 95 | `GET /staff/sales/leads` | `LeadController` | Danh sách khách hàng (`bucket=MINE\|WEB_UNASSIGNED`), tìm kiếm, lọc `availableOnly` |
| 96 | `GET /staff/sales/leads/:id` | `LeadController` | Chi tiết hồ sơ khách hàng kèm `version` trước khi mở form cập nhật |
| 97 | `GET /staff/sales/leads/duplicates` | `LeadController` | Kiểm tra trùng số điện thoại / email trên toàn hệ thống |
| 98 | `POST /staff/sales/leads` | `LeadController` | Tạo mới hồ sơ khách hàng thủ công |
| 99 | `PATCH /staff/sales/leads/:id` | `LeadController` | Cập nhật thông tin liên hệ và nhu cầu học của khách (khóa lạc quan `version`) |
| 100 | `POST /staff/sales/leads/:id/claim` | `LeadController` | Nhận khách từ website (`WEB_UNASSIGNED` → `MINE`) theo cập nhật nguyên tử |
| 101 | `GET /registration-options` | `RegistrationController` | Kiểm tra học viên và tải gói khóa/combo, lớp phù hợp *(phối hợp Đạt ở phần danh sách ưu đãi)* |
| 102 | `GET /staff/sales/registrations` | `RegistrationController` | Danh sách hồ sơ đăng ký thuộc Sale phụ trách theo tháng/năm |
| 103 | `GET /staff/sales/registrations/:id` | `RegistrationController` | Chi tiết hồ sơ ghi danh khi mở sửa (`canChangeClass`, thông tin ưu đãi đã chốt) |
| 104 | `POST /staff/sales/registrations/preview` | `RegistrationController` | Xem trước cam kết, liên kết tài khoản theo email, lớp và báo giá *(phối hợp Đạt tính ưu đãi)* |
| 105 | `POST /staff/sales/registrations` | `RegistrationController` | Xác nhận ghi danh khóa lẻ/combo (`Idempotency-Key`, khóa giữ suất lớp, chốt giá & chờ thu) |
| 106 | `PUT /staff/sales/registrations/:id` | `RegistrationController` | Cập nhật hồ sơ ghi danh trước khai giảng và trước khi Kế toán duyệt thu (`version`) |
| 107 | `POST /staff/sales/registrations/:id/status` | `RegistrationController` | Hủy ghi danh chưa đối soát (`CANCELLED`), trả suất lớp và hoàn suất ưu đãi |

### 2. Giai đoạn 07 · Lớp học và Giáo trình Giáo vụ (6 API · `#108–113`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 108 | `GET /staff/academic/classes` | `AcademicController` | Danh sách lớp học (`tab=CLASSES`) và lớp có đơn giảng viên chờ duyệt (`tab=APPROVAL`) |
| 109 | `POST /staff/academic/classes` | `AcademicController` | Mở lớp học mới theo khóa, cơ sở, khung ca chuẩn, phòng học, sức chứa và ngày khai giảng |
| 110 | `POST /staff/academic/classes/:id/approve` | `AcademicController` | Duyệt đơn nhận lớp hợp lệ của giảng viên, kiểm tra trùng lịch và sinh lịch buổi học |
| 111 | `GET /staff/academic/course-syllabi` | `AcademicController` | Tra cứu danh sách nội dung khung buổi học theo khóa học |
| 112 | `POST /staff/academic/courses/:courseId/sessions` | `AcademicController` | Thêm mới một buổi học trong khung giáo trình khóa |
| 113 | `PATCH /staff/academic/courses/:courseId/sessions/:sessionId` | `AcademicController` | Sửa tiêu đề, nội dung, số thứ tự buổi giáo trình (`version`) |

### 3. Giai đoạn 08 · Học viên, Hàng đợi xếp lớp, Bảo lưu và Chuyển lớp (7 API · `#114–120`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 114 | `GET /staff/academic/students` | `PlacementController` | Tra cứu học viên phân trang theo trạng thái (`ASSIGNED`, `STUDYING`, `ON_HOLD`, `STOPPED`) |
| 115 | `GET /staff/academic/placement-queue` | `PlacementController` | Tra cứu hàng đợi xếp lớp (`NEW`, `CONTINUE`, `RETAKE`, `RETURN`) và đơn bảo lưu (`HOLD`) |
| 116 | `PATCH /staff/academic/placement-queue/:queueId/commitment` | `PlacementController` | Cập nhật trạng thái cam kết đầu ra (`VALID` / `LOST`, kiểm tra `version`) |
| 117 | `POST /staff/academic/student-requests/:id/status` | `PlacementController` | Duyệt yêu cầu bảo lưu (`APPROVE_HOLD`) và đồng bộ trạng thái `ON_HOLD` |
| 118 | `POST /staff/academic/placement-preview` | `PlacementController` | Xem trước xếp lớp/chuyển lớp và tính phí học lại khi cam kết `LOST` |
| 119 | `POST /staff/academic/placement-confirm` | `PlacementController` | Xác nhận xếp lớp từ hàng đợi (`Idempotency-Key`, khóa dòng lớp, kiểm tra 1 lớp/thời điểm) |
| 120 | `POST /staff/academic/class-transfers` | `PlacementController` | Chuyển lớp cùng khóa trước 00:00 ngày khai giảng và ghi lịch sử chuyển lớp |

### 4. Giai đoạn 09 · Cổng Giảng viên và Theo dõi lớp học (15 API · `#121–134`, `#139`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 121 | `GET /staff/teacher/dashboard` | `TeacherScheduleController` | Tổng quan các buổi dạy hôm nay và danh sách lớp giảng viên đang phụ trách |
| 122 | `GET /staff/teacher/classes` | `TeacherScheduleController` | Danh sách lớp giảng viên được phân công (dùng chung cho bộ chọn lớp) |
| 123 | `GET /staff/teacher/schedule` | `TeacherScheduleController` | Lịch dạy theo tháng (`tab=MINE`) và lớp mở chưa có giảng viên kèm cảnh báo trùng lịch (`tab=OPEN`) |
| 124 | `POST /staff/teacher/teaching-requests` | `TeacherScheduleController` | Nộp đơn đăng ký nhận dạy lớp đang mở (kiểm tra trùng lịch toàn khóa) |
| 125 | `GET /staff/teacher/teaching-plans` | `TeacherScheduleController` | Xem kế hoạch giảng dạy và nội dung giáo trình từng buổi của lớp |
| 126 | `GET /staff/teacher/attendance/:sessionId` | `TeacherController` | Tải danh sách học viên cần điểm danh của một buổi học |
| 127 | `POST /staff/teacher/attendance` | `TeacherController` | Lưu điểm danh hàng loạt (`Present`/`Late`/`Excused`/`Unexcused`, `version`, ghi audit log) |
| 128 | `GET /staff/teacher/assignments` | `TeacherController` | Xem danh sách bài tập đã giao và tình trạng nộp/chấm của từng học viên |
| 129 | `POST /staff/teacher/assignments` | `TeacherController` | Tạo bài tập về nhà mới (rich-text) phát tới toàn bộ học viên của lớp |
| 130 | `PUT /staff/teacher/assignments/:assignmentId` | `TeacherController` | Chỉnh sửa số thứ tự và nội dung bài tập đã giao (`version`) |
| 131 | `PUT /staff/teacher/assignments/:assignmentId/grades/:enrollmentId` | `TeacherController` | Chấm đánh giá bài nộp học viên (`PASS`/`FAIL`/`COMPLETED`/`MISSING`, nhận xét, `version`) |
| 132 | `GET /staff/teacher/grades` | `TeacherController` | Xem bảng điểm kiểm tra `MID` / `FINAL` theo 8 phần TOEIC của lớp |
| 133 | `POST /staff/teacher/grades` | `TeacherController` | Nhập điểm kiểm tra mới, quy đổi điểm và tự đẩy hàng đợi `CONTINUE`/`RETAKE` khi có `FINAL` |
| 134 | `PUT /staff/teacher/grades/:gradeId` | `TeacherController` | Sửa bảng điểm kiểm tra kèm lý do thay đổi (`version`, ghi audit log) |
| 139 | `GET /staff/teacher/class-progress` | `TeacherController` | Tổng hợp tiến độ lớp học, chuyên cần, bài thiếu, điểm và cảnh báo `AT_RISK` cam kết |

### 5. Giai đoạn 10 · Cổng học viên — Student Portal (3 API · `#33–35`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 33 | `GET /students/me/portal-overview` | `StudentPortalController` | Tổng quan lớp hiện tại (`studying`, `hasEnrollment`), tiến độ, điểm danh, BTVN, bảng điểm, đơn học vụ |
| 34 | `POST /assignments/:id/submissions` | `StudentPortalController` | Nộp/sửa link bài tập về nhà hoặc tự nhập điểm bài luyện tập (`version`) |
| 35 | `POST /support-requests` | `StudentPortalController` | Gửi 4 loại nguyện vọng (`REPEAT`, `HOLD`, `RETURN`, `CONTINUE`) sau khi có điểm `FINAL` |
﻿
---

## Anh Đoàn · 50% · Nền tảng và các chức năng hỗ trợ (94 API)

- **Frontend chính:** [Quản trị & nền tảng Staff](frontend/apps/staff-web/src/features), [Website công khai, Thi TOEIC & Vườn Từ](frontend/apps/client-web/src/features), [Thư viện dùng chung](frontend/packages).
- **Backend chính:** `modules/iam` (`AuthController`, `AdminAccountController`), `modules/cms` (`CmsController`, `MediaController`, `PublicMediaController`), `modules/courses` (`CourseController`), `modules/website` (`PublicWebsiteController`), `modules/training` (`TrainingController` giám sát Admin), `modules/toeic` (`ToeicConversionController`, `ToeicAuthoringController`, `ToeicExamController`), `modules/vocabulary` (`VocabularyController`), `modules/reports` (`AdminReportController`), hạ tầng `security`, `common`, `config`, `infrastructure`.
- **Tài liệu đối chiếu:** Giai đoạn 01–05, phần giám sát Admin ở giai đoạn 07, giai đoạn 11–13.

### 1. Giai đoạn 01 · Xác thực và Hồ sơ cá nhân (12 API · `#1–10`, `#135`, `#138`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 1 | `POST /auth/login` | `AuthController` | Đăng nhập hợp nhất hai cổng `CLIENT`/`STAFF`, kiểm tra portal và cấp JWT + cookie |
| 2 | `POST /auth/register` | `AuthController` | Đăng ký học viên mới hoặc gửi thư kích hoạt 15 phút nếu email đã ghi danh trước |
| 3 | `GET /auth/me` | `AuthController` | Khôi phục phiên hiện tại, vai trò và danh sách quyền hiệu lực |
| 4 | `POST /auth/logout` | `AuthController` | Đăng xuất, thu hồi phiên trong `auth_sessions` và xóa cookie |
| 5 | `GET /auth/me/profile` | `AuthController` | Xem hồ sơ nhân sự cá nhân trên trang `/profile` |
| 6 | `PATCH /auth/me/profile` | `AuthController` | Nhân sự tự cập nhật số điện thoại / thông tin liên hệ (`version`) |
| 7 | `POST /auth/change-password` | `AuthController` | Đổi mật khẩu khi đang đăng nhập và thu hồi các phiên khác |
| 8 | `POST /auth/first-login-password` | `AuthController` | Đổi mật khẩu bắt buộc lần đầu cho nhân sự mới được cấp mật khẩu tạm |
| 9 | `POST /auth/forgot-password` | `AuthController` | Gửi liên kết đặt lại mật khẩu một lần (15 phút) qua Gmail SMTP |
| 10 | `POST /auth/reset-password` | `AuthController` | Đặt mật khẩu mới từ liên kết khôi phục và thu hồi toàn bộ phiên |
| 135 | `POST /auth/refresh` | `AuthController` | Gia hạn JWT Access Token bằng HttpOnly refresh cookie (`X-Portal`, token rotation) |
| 138 | `POST /auth/verify-registration` | `AuthController` | Xác nhận liên kết một lần tại `/verify-email`, tạo tài khoản, gắn lớp và cấp phiên |

### 2. Giai đoạn 02 · Tài khoản và Vai trò (7 API · `#50–56`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 50 | `GET /staff/roles` | `AdminAccountController` | Xem ma trận 5 vai trò nhân sự cố định (`ADMIN`, `SALES`, `ACADEMIC`, `TEACHER`, `ACCOUNTANT`) |
| 51 | `GET /staff/users` | `AdminAccountController` | Tra cứu, lọc và phân trang danh sách tài khoản nhân sự và học viên |
| 52 | `POST /staff/users` | `AdminAccountController` | Tạo tài khoản nhân sự mới theo vai trò cố định và cấp mật khẩu tạm |
| 53 | `PATCH /staff/users/:id` | `AdminAccountController` | Cập nhật hồ sơ, vai trò nhân sự (`version`, thu hồi phiên khi đổi vai trò) |
| 54 | `POST /staff/users/:id/lock` | `AdminAccountController` | Khóa tài khoản nhân sự hoặc học viên, thu hồi phiên và ghi audit log |
| 55 | `POST /staff/users/:id/unlock` | `AdminAccountController` | Mở khóa tài khoản đang bị khóa (`LOCKED`) |
| 56 | `POST /staff/users/:id/password-reset` | `AdminAccountController` | Cấp lại mật khẩu tạm thời cho nhân sự và hủy các phiên cũ |

### 3. Giai đoạn 03 · Quản trị CMS và Tệp đa phương tiện (12 API · `#57–67`, `#88`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 57 | `GET /staff/cms/branches` | `CmsController` | Xem danh sách quản trị tất cả cơ sở/chi nhánh |
| 58 | `POST /staff/cms/branches` | `CmsController` | Thêm mới cơ sở đào tạo |
| 59 | `PUT /staff/cms/branches/:id` | `CmsController` | Sửa địa chỉ, thông tin liên hệ và trạng thái cơ sở |
| 60 | `GET /staff/cms/center-info` | `CmsController` | Xem cấu hình thông tin chung và khung giờ làm việc của trung tâm |
| 61 | `PUT /staff/cms/center-info` | `CmsController` | Cập nhật thương hiệu, hotline, email, giờ làm việc và mạng xã hội |
| 62 | `GET /staff/cms/news` | `CmsController` | Xem danh sách bài viết tin tức (nháp, đã xuất bản, lưu trữ) |
| 63 | `POST /staff/cms/news` | `CmsController` | Soạn bài viết tin tức/thông báo mới |
| 64 | `PUT /staff/cms/news/:id` | `CmsController` | Biên tập nội dung khối hoặc đổi trạng thái xuất bản / lưu trữ |
| 65 | `GET /staff/cms/achievements` | `CmsController` | Xem danh sách hồ sơ thành tích/vinh danh học viên |
| 66 | `POST /staff/cms/achievements` | `CmsController` | Thêm hồ sơ vinh danh TOEIC (nhập LC/RC, DB tự tính tổng, kiểm tra đồng ý công bố) |
| 67 | `PUT /staff/cms/achievements/:id` | `CmsController` | Sửa hồ sơ thành tích hoặc chuyển trạng thái xuất bản / lưu trữ |
| 88 | `POST /staff/media/upload` | `MediaController` | Tải tệp ảnh/âm thanh kèm mã băm SHA-256 lưu vào `media_assets` |

### 4. Giai đoạn 04 · Danh mục Khóa học và Combo (6 API · `#68–73`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 68 | `GET /staff/courses` | `CourseController` | Danh sách khóa học cho Admin (kèm `details`, `version`) và Giáo vụ (`context`) |
| 69 | `POST /staff/courses` | `CourseController` | Tạo khóa học mới kèm thông tin chung và trang chi tiết (`details` JSONB) |
| 70 | `PUT /staff/courses/:id` | `CourseController` | Cập nhật thông tin chung và trang chi tiết khóa học (bắt buộc kiểm tra `version`) |
| 71 | `GET /staff/course-combos` | `CourseController` | Xem danh sách gói combo khóa học theo thứ tự lộ trình |
| 72 | `POST /staff/course-combos` | `CourseController` | Tạo combo mới (tối thiểu 2 khóa khác nhau theo thứ tự) và giá niêm yết combo |
| 73 | `PUT /staff/course-combos/:id` | `CourseController` | Chỉnh sửa tên, thứ tự lộ trình khóa, giá combo và trạng thái |

### 5. Giai đoạn 05 · Website công khai và Media công khai (12 API · `#11–20`, `#136`, `#137`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 11 | `GET /public/center-info` | `PublicWebsiteController` | Thông tin chung của trung tâm hiển thị trên website công khai |
| 12 | `GET /public/branches` | `PublicWebsiteController` | Danh sách cơ sở đang hoạt động cho website và dropdown liên phân hệ |
| 13 | `GET /public/courses` | `PublicWebsiteController` | Danh sách khóa học `ACTIVE` cho thẻ khóa học và biểu mẫu tư vấn |
| 14 | `GET /public/courses/:slug` | `PublicWebsiteController` | Trang chi tiết một khóa học `ACTIVE` theo `slug` kèm nội dung `details` |
| 15 | `GET /public/schedules` | `PublicWebsiteController` | Lịch khai giảng công khai theo cơ sở/khóa/tháng (ngừng tuyển từ 00h ngày khai giảng) |
| 16 | `GET /public/schedules/references` | `PublicWebsiteController` | Danh mục khung ca học chuẩn (`246-18`, `357-20`...) cho website và Giáo vụ |
| 17 | `GET /public/achievements` | `PublicWebsiteController` | Bảng vinh danh học viên điểm cao đã xuất bản |
| 18 | `GET /public/news` | `PublicWebsiteController` | Danh sách bài tin tức/thông báo đã xuất bản |
| 19 | `GET /public/news/:id` | `PublicWebsiteController` | Chi tiết một bài viết tin tức công khai |
| 20 | `POST /public/consultations` | `PublicWebsiteController` | Tiếp nhận biểu mẫu đăng ký tư vấn tạo Lead Web (`WEB_UNASSIGNED`), chặn khi đang học |
| 136 | `GET /public/site-media` | `PublicMediaController` | URL media theo vị trí hiển thị (trang chủ, Vườn Từ, hướng dẫn Part 1) và đề xuất bản |
| 137 | `GET /public/media/:id` | `PublicMediaController` | Đọc nội dung nhị phân ảnh/âm thanh từ `media_assets` (hỗ trợ HTTP `Range` và `ETag`) |

### 6. Giai đoạn 07 (phần Admin) · Giám sát Đào tạo và Lớp mở (3 API · `#89–91`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 89 | `GET /staff/training/classes` | `TrainingController` | Giám sát sĩ số, tiến độ buổi học và trạng thái các lớp đang đào tạo |
| 90 | `GET /staff/training/public-schedules` | `TrainingController` | Giám sát danh sách lịch khai giảng công khai đang mở tuyển sinh |
| 91 | `GET /staff/training/center-classes` | `TrainingController` | Danh sách lớp đào tạo đang mở kèm chỗ trống (dùng chung cho Admin và màn chọn lớp của Sale) |

### 7. Giai đoạn 11 · Cấu hình quy đổi điểm và Soạn đề TOEIC (14 API · `#74–87`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 74 | `GET /staff/config/toeic/conversions` | `ToeicConversionController` | Xem danh sách và chi tiết 101 dòng bảng quy đổi điểm TOEIC (0–100 câu đúng) |
| 75 | `POST /staff/config/toeic/conversions` | `ToeicConversionController` | Tạo mới bảng quy đổi điểm Listening & Reading |
| 76 | `PUT /staff/config/toeic/conversions/:id` | `ToeicConversionController` | Cập nhật tên, ngày hiệu lực và các mốc quy đổi điểm |
| 77 | `DELETE /staff/config/toeic/conversions/:id` | `ToeicConversionController` | Xóa bảng quy đổi không đang áp dụng và chưa gắn đề thi |
| 78 | `POST /staff/config/toeic/conversions/:id/activate` | `ToeicConversionController` | Kích hoạt nguyên tử một bảng quy đổi chính thức (lưu trữ bảng cũ) |
| 79 | `GET /staff/learning/tests` | `ToeicAuthoringController` | Danh sách kho đề TOEIC kèm bộ lọc, số lượt thi và số lỗi kiểm định |
| 80 | `GET /staff/learning/tests/:id` | `ToeicAuthoringController` | Chi tiết 7 Part, nhóm câu hỏi, câu hỏi, phương án, đáp án và bản nháp |
| 81 | `POST /staff/learning/tests` | `ToeicAuthoringController` | Khởi tạo bản nháp đề thi TOEIC L&R 7 Part mới |
| 82 | `PUT /staff/learning/tests/:id` | `ToeicAuthoringController` | Lưu biên tập đề thi (câu hỏi, audio, ảnh, đáp án, kiểm tra `version`) |
| 83 | `POST /staff/learning/tests/:id/clone` | `ToeicAuthoringController` | Nhân bản độc lập một đề thi sẵn có thành bản nháp mới |
| 84 | `POST /staff/learning/tests/:id/working-draft` | `ToeicAuthoringController` | Tạo bản nháp chỉnh sửa từ đề đã xuất bản không ảnh hưởng người đang thi |
| 85 | `DELETE /staff/learning/tests/:id/working-draft` | `ToeicAuthoringController` | Hủy bỏ bản nháp chỉnh sửa đang mở |
| 86 | `POST /staff/learning/tests/:id/publish` | `ToeicAuthoringController` | Kiểm định cấu trúc đề và xuất bản phiên bản đề thi bất biến (`toeic_test_versions`) |
| 87 | `PATCH /staff/learning/tests/:id/status` | `ToeicAuthoringController` | Tạm ẩn, khôi phục xuất bản hoặc lưu trữ đề thi |

### 8. Giai đoạn 12 · Thi TOEIC Online, Lịch sử và Báo cáo Admin (14 API · `#21–32`, `#92–93`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 21 | `GET /public/tests` | `ToeicExamController` | Danh sách đề thi TOEIC Online đã xuất bản cho học viên |
| 22 | `GET /public/tests/:slug` | `ToeicExamController` | Thông tin cấu trúc đề thi theo `slug` trước khi vào phòng thi |
| 23 | `GET /public/tests/id/:id` | `ToeicExamController` | Tải đúng phiên bản đề thi bất biến (tuyệt đối không trả `toeic_answer_keys`) |
| 24 | `GET /public/test-attempts/in-progress` | `ToeicExamController` | Kiểm tra lượt thi đang làm dở của học viên cho đề hiện tại |
| 25 | `POST /public/test-attempts/start` | `ToeicExamController` | Khởi tạo lượt thi mới (Full Test hoặc chọn Part & thời lượng, chặn trùng 409) |
| 26 | `GET /public/test-attempts/:id` | `ToeicExamController` | Nạp trạng thái đáp án đã chọn, câu gắn cờ và trạng thái phát audio của lượt thi |
| 27 | `PATCH /public/test-attempts/:id/progress` | `ToeicExamController` | Lưu nháp tự động đáp án, cờ, khóa audio 1 lần và tạm dừng đồng hồ khi tải lại trang |
| 28 | `POST /public/test-attempts/:id/submit` | `ToeicExamController` | Nộp bài và chấm điểm, quy đổi thang TOEIC 100% ở phía server |
| 29 | `POST /public/test-attempts/:id/discard` | `ToeicExamController` | Hủy bỏ lượt thi đang làm dở (`discarded`) |
| 30 | `GET /public/test-attempts/:id/result` | `ToeicExamController` | Xem kết quả chi tiết ngay sau khi nộp bài |
| 31 | `GET /public/test-history` | `ToeicExamController` | Tra cứu danh sách lịch sử các lượt thi của học viên theo bộ lọc |
| 32 | `GET /public/test-history/:id` | `ToeicExamController` | Xem lại đáp án chuẩn, lời giải, transcript và nghe lại audio bài đã nộp |
| 92 | `GET /staff/dashboard/overview` | `AdminReportController` | Dashboard KPI tổng quan toàn trung tâm theo kỳ `3m`/`6m` |
| 93 | `GET /staff/reports/summary` | `AdminReportController` | Báo cáo thống kê tuyển sinh, doanh thu ghi danh, chuyên cần và xếp hạng lượt thi TOEIC |

### 9. Giai đoạn 13 · Vườn Từ cá nhân (14 API · `#36–49`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 36 | `GET /students/me/vocabulary/library` | `VocabularyController` | Tải toàn bộ thư viện vườn từ, chậu từ, tiến độ nở hoa, lịch ôn và streak |
| 37 | `POST /students/me/vocabulary/courses` | `VocabularyController` | Tạo vườn từ vựng mới của học viên |
| 38 | `PATCH /students/me/vocabulary/courses/:id` | `VocabularyController` | Đổi tên vườn từ vựng |
| 39 | `DELETE /students/me/vocabulary/courses/:id` | `VocabularyController` | Xóa vườn từ cùng toàn bộ chậu từ bên trong |
| 40 | `POST /students/me/vocabulary/courses/:courseId/pots` | `VocabularyController` | Tạo chậu từ mới kèm từ ban đầu (tự làm giàu IPA/từ loại qua Cerebras AI) |
| 41 | `PATCH /students/me/vocabulary/pots/:id` | `VocabularyController` | Đổi tên chậu từ vựng |
| 42 | `DELETE /students/me/vocabulary/pots/:id` | `VocabularyController` | Xóa chậu từ cùng danh sách từ bên trong |
| 43 | `GET /students/me/vocabulary/pots/:id/words` | `VocabularyController` | Lấy chi tiết danh sách từ vựng trong chậu (`en`, `vi`, `pos`, `ipa`, `synonyms`, `level`) |
| 44 | `POST /students/me/vocabulary/pots/:id/words` | `VocabularyController` | Thêm danh sách từ mới vào chậu (lọc trùng, tối đa 500 từ/chậu, làm giàu IPA/POS) |
| 45 | `PATCH /students/me/vocabulary/words/:id` | `VocabularyController` | Cập nhật danh sách từ đồng nghĩa (`synonyms`) của từ vựng |
| 46 | `POST /students/me/vocabulary/pots/:id/study-rounds` | `VocabularyController` | Lưu kết quả hoàn thành vòng học từ vựng (nâng cấp `level` 0 → 3 → 6) và cập nhật streak |
| 47 | `POST /students/me/vocabulary/pots/:id/speed-reviews` | `VocabularyController` | Lưu phiên ôn tập tốc độ (Speed Review), điểm cao nhất và tự tính lịch héo `nextWitherAt` |
| 48 | `PATCH /students/me/vocabulary/pots/:id/schedule` | `VocabularyController` | Điều chỉnh ngày ôn tập tiếp theo cho chậu từ đã nở hoa |
| 49 | `POST /students/me/vocabulary/activity` | `VocabularyController` | Ghi nhận hoạt động học trong ngày theo giờ Việt Nam để duy trì chuỗi streak |

*Ghi chú:* Ngoài 14 API hợp đồng trên, Anh Đoàn phụ trách thêm 2 endpoint hỗ trợ nội bộ trong `VocabularyController` (`POST /students/me/vocabulary/lookup` và `POST /students/me/vocabulary/parse-text`) phục vụ tách từ từ ảnh OCR và tra IPA/từ loại qua Cerebras AI.

---

## Đạt · 20% · Kế toán, ưu đãi và học phí (18 API)

- **Frontend chính:** [Kế toán](frontend/apps/staff-web/src/features/accounting) (Tổng quan, Thu & hoàn học phí, Chi phí & sổ quỹ, Bảng lương, xuất PDF/Excel XML) và thẻ ưu đãi trong [Quản lý khóa học](frontend/apps/staff-web/src/features/courses).
- **Backend chính:** `modules/promotions` (`PromotionController`, `PromotionService`, `PromotionPricing`), `modules/accounting` (`AccountingController`, `AccountingService`, `PayrollService`).
- **Tài liệu đối chiếu:** Giai đoạn 14 và phần ưu đãi/giá ở giai đoạn 04–06.

### 1. Giai đoạn 04–05 · Ưu đãi khóa học và Giá công khai sau ưu đãi (6 API · `#140–145`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 140 | `GET /staff/promotions` | `PromotionController` | Danh sách chương trình ưu đãi (tự động, nhóm, voucher), cơ sở và giá tự động theo khóa/combo |
| 141 | `POST /staff/promotions` | `PromotionController` | Tạo mới hoặc nhân bản chương trình ưu đãi (không sao chép lượt đã dùng) |
| 142 | `PUT /staff/promotions/:id` | `PromotionController` | Cập nhật ưu đãi (`version`, khóa mã voucher và mức giảm khi đã phát sinh lịch sử dùng) |
| 143 | `PATCH /staff/promotions/:id/status` | `PromotionController` | Bật/tắt trạng thái cài đặt chương trình ưu đãi |
| 144 | `GET /staff/promotions/:id/usages` | `PromotionController` | Tra cứu lịch sử áp dụng ưu đãi (học viên, lớp, giá gốc, giảm, thực thu, trạng thái hủy) |
| 145 | `GET /public/course-prices` | `PromotionController` | Cung cấp giá tự động sau ưu đãi cho danh sách khóa, trang chi tiết và lịch khai giảng website |

*Phối hợp trực tiếp với Công trong luồng Sale (`#101`, `#104–107`):* Đạt phụ trách dịch vụ `PromotionPricing` tính mức giảm cho ưu đãi tự động/nhóm/voucher, kiểm tra hạn mức suất/điều kiện cá nhân, khóa giá khi chốt ghi danh và hoàn suất khi hủy ghi danh chưa đối soát.

### 2. Giai đoạn 14 · Kế toán và Tài chính (12 API · `#146–157`)

| # | Method & Endpoint | Controller | Chức năng & phạm vi xử lý |
|---:|---|---|---|
| 146 | `GET /staff/accounting/overview` | `AccountingController` | Tổng quan thực thu, hoàn tiền, chi vận hành, lương, sổ quỹ tiền mặt/ngân hàng và xuất báo cáo |
| 147 | `GET /staff/accounting/payments` | `AccountingController` | Danh sách khoản chờ thu, lịch sử biên lai đã duyệt và phiếu hoàn tiền theo kỳ/cơ sở |
| 148 | `POST /staff/accounting/payments/:id/approve` | `AccountingController` | Duyệt thu đủ học phí sau ưu đãi, lập biên lai A4 và khóa sửa/hủy ghi danh ở phía Sale |
| 149 | `POST /staff/accounting/refunds` | `AccountingController` | Lập phiếu hoàn học phí trước ngày khai giảng, hủy ghi danh và giải phóng suất lớp |
| 150 | `GET /staff/accounting/expenses` | `AccountingController` | Danh sách phiếu chi vận hành và số dư sổ quỹ theo kỳ |
| 151 | `POST /staff/accounting/expenses` | `AccountingController` | Lập phiếu chi vận hành mới (tiền mặt/ngân hàng, chống gửi lặp theo UUID) |
| 152 | `GET /staff/accounting/payroll/:month` | `AccountingController` | Tổng hợp bảng lương tháng (công dạy giảng viên, lớp Giáo vụ, hoa hồng Sale) và khóa đang hoạt động |
| 153 | `PUT /staff/accounting/payroll/:month/rates` | `AccountingController` | Cấu hình định mức lương và đơn giá buổi dạy theo từng khóa học (`version`) |
| 154 | `PUT /staff/accounting/payroll/:month/employees/:id` | `AccountingController` | Điều chỉnh phụ cấp, thưởng/phạt và khoản lương cá nhân trong kỳ |
| 155 | `POST /staff/accounting/payroll/:month/employees/:id/pay` | `AccountingController` | Xác nhận đã chuyển trả lương nhân sự và hạch toán vào quỹ ngân hàng |
| 156 | `PUT /staff/accounting/payroll/:month/lock` | `AccountingController` | Khóa hoặc mở lại kỳ lương để bảo vệ số liệu đã chốt |
| 157 | `GET /staff/accounting/refundable-payments` | `AccountingController` | Tra cứu toàn bộ biên lai đã duyệt còn số dư đủ điều kiện hoàn trên mọi kỳ (khóa lẻ & combo) |

---

## Phối hợp và kiểm thử liên thông theo API

| Tình huống | API liên quan | Phân công | Kết quả cần kiểm tra |
|---|---|---|---|
| Khách gửi yêu cầu tư vấn | `#20` → `#95`, `#100` | Anh Đoàn xử lý biểu mẫu (`#20`), Công xử lý tiếp nhận (`#95`, `#100`) | Khách xuất hiện ở danh sách chờ `WEB_UNASSIGNED`. Sau khi nhận (`claim`), hồ sơ thuộc đúng Sale phụ trách; chặn gửi khi học viên đang học (`#33`). |
| Đăng ký có ưu đãi | `#68–73`, `#140–145` → `#101`, `#104–107` → `#147–148` | Anh Đoàn quản lý giá niêm yết (`#68–73`), Đạt tính ưu đãi (`#140–145`), Công lưu ghi danh (`#101`, `#104–107`) | Giá sau ưu đãi trên bước xem trước (`#104`) khớp học phí chốt (`#105`) và khoản chờ duyệt bên Kế toán (`#147`); hủy đơn chưa đối soát (`#107`) hoàn lại suất ưu đãi (`#144`). |
| Lớp đến ngày khai giảng | `#15`, `#91` ↔ `#105–106`, `#118–120` ↔ `#149`, `#157` | Công kiểm tra điều kiện tuyển sinh/chuyển lớp, Anh Đoàn lọc lịch website (`#15`), Đạt kiểm tra điều kiện hoàn (`#149`, `#157`) | Từ 00:00 ngày khai giảng theo giờ Việt Nam, lớp ngừng tuyển trên website và Sale, khóa chuyển lớp (`#120`) và biên lai không còn được hoàn (`#149`). |
| Hoàn tiền trước khai giảng | `#157`, `#149` → `#33`, `#102`, `#114`, `#122`, `#126` | Đạt ghi phiếu hoàn và hủy ghi danh trong cùng giao dịch (`#149`), Công kiểm tra các danh sách liên quan | Học viên mất quyền vào lớp (`#33`), tên rời khỏi danh sách lớp của Giảng viên (`#126`, `#139`) và đăng ký của Sale (`#102`). Kế toán vẫn tra được phiếu thu và hoàn (`#147`). |
| Chốt lương theo kỳ | `#108`, `#127`, `#148` → `#152–156` | Công cung cấp dữ liệu điểm danh (`#127`), lớp quản lý (`#108`) và Sale phụ trách; Đạt tính và chốt lương (`#152–156`) | Đối chiếu chính xác từng khoản lương với số buổi dạy hoàn thành/có điểm danh, số lớp Giáo vụ đã duyệt và tổng phiếu thu đã duyệt (`#148`). |
| Kết thúc khóa và nguyện vọng | `#28` ↔ `#133–134` → `#35` → `#115`, `#119` | Công phụ trách điểm cuối khóa (`#133–134`) và nguyện vọng (`#35`, `#115–119`), Anh Đoàn phụ trách điểm thi TOEIC Online (`#28`) | Điểm thi thử trực tuyến (`#28`) không tự mở nguyện vọng. Kiểm tra bốn lựa chọn ở `#35` bị khóa trước khi có `FINAL` và mở đúng sau khi Giảng viên nhập `FINAL` (`#133`). |

Khi một lỗi liên quan nhiều vai trò, người phụ trách API phát sinh lỗi chủ trì kiểm tra và phối hợp với người phụ trách dữ liệu đầu vào. Các thay đổi dùng chung được đối chiếu với [tổng quan API](frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md), [YAML từng giai đoạn](frontend/docs/api-contract/phases) và [các module backend](backend/src/main/java/englishcenter/modules).
