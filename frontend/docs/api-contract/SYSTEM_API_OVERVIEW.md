# TỔNG QUAN CHỨC NĂNG TOÀN BỘ HỆ THỐNG THEO API

- **Base URL:** `/api/v1`
- **157 API** gồm 156 API cho các luồng giao diện và API #135 để gia hạn phiên trên `client-web` và `staff-web`.
- **Mục tiêu tài liệu:** Cho phép duyệt tổng quan toàn bộ hệ thống theo đúng trục **Từ đối tượng nào → Đến đối tượng nào → Chức năng là gì**, chỉ giữ lại các API phục vụ đúng các chức năng/nút bấm đang tồn tại trên giao diện và bổ sung đầy đủ các API còn thiếu.

---

## 1. BẢN ĐỒ CÁC ĐỐI TƯỢNG TRONG HỆ THỐNG (7 ACTORS)

| Đối tượng (Actor) | Portal sử dụng | Phạm vi dữ liệu (`Scope`) | Vai trò cốt lõi trong hệ thống |
| :--- | :--- | :--- | :--- |
| **Khách vãng lai (Guest / Public)** | `client-web` | Công khai / Cookie khách | Xem thông tin trung tâm, cơ sở, khóa học, lịch khai giảng, tin tức, vinh danh học viên, thi thử TOEIC Online (sau đăng nhập) và gửi form đăng ký tư vấn. |
| **Học viên (Student)** | `client-web` | Chỉ dữ liệu của chính mình (`CLIENT`) | Học tập trên Student Portal: xem tổng quan lớp/tiến độ/điểm danh/bài tập/bảng điểm, nộp bài tập hoặc điền điểm luyện tập, gửi yêu cầu học vụ (học lại, bảo lưu, bảo lưu quay lại học, học tiếp), học & ôn tập từ vựng cá nhân (Vườn Từ), thi TOEIC Online & xem lịch sử thi. |
| **Admin (Quản trị hệ thống)** | `staff-web` | Toàn trung tâm (`ALL`) | Quản trị tài khoản nhân sự/học viên & ma trận role cố định, CMS Website (thông tin trung tâm, cơ sở, tin tức, vinh danh học viên), danh mục khóa học & combo khóa học, cấu hình bảng quy đổi điểm TOEIC (0–100 câu đúng), soạn thảo & xuất bản đề thi TOEIC Online, giám sát đào tạo, dashboard & báo cáo tổng hợp. |
| **Sale (Tư vấn tuyển sinh)** | `staff-web` | Khách hàng/Hồ sơ do mình phụ trách (`OWN`), xem danh mục khóa/combo/lớp mở (`ALL`) | Quản lý khách hàng (tạo/sửa, kiểm tra trùng, nhận khách đăng ký từ website), xem lớp đang mở, xem trước & tạo/sửa/hủy hồ sơ đăng ký khóa lẻ hoặc combo khóa học. |
| **Giáo vụ (Academic)** | `staff-web` | Toàn trung tâm (`ALL`) | Quản lý danh sách học viên, duyệt yêu cầu bảo lưu, quản lý hàng đợi xếp lớp, chỉnh sửa cam kết đầu ra, xem trước & xếp lớp / chuyển lớp, mở lớp học mới, duyệt đơn nhận lớp của Giảng viên, biên tập nội dung buổi học theo khóa. |
| **Kế toán (Accountant)** | `staff-web` | Toàn trung tâm (`ALL`) | Đối soát ghi danh, hoàn học phí, quản lý định mức và chi lương, chi vận hành, sổ quỹ và báo cáo. |
| **Giảng viên (Teacher)** | `staff-web` | Chỉ các lớp được phân công (`OWN`) | Xem dashboard buổi dạy hôm nay, xem kế hoạch giảng dạy, điểm danh buổi học, giao & đánh giá bài tập về nhà, nhập/sửa điểm kiểm tra giữa kỳ & cuối kỳ (8 phần TOEIC), xem lịch dạy tháng & nộp đơn nhận lớp đang mở. |

> **Nguyên tắc phân quyền quan trọng:** 5 vai trò nhân sự (`ADMIN`, `SALES`, `ACADEMIC`, `TEACHER`, `ACCOUNTANT`) dùng bộ quyền cố định trong `permissions.config.ts`. `ADMIN` **không** tự động kiêm tác nghiệp của Sale, Giáo vụ, Giảng viên hay Kế toán.

---

## 2. SƠ ĐỒ & MA TRẬN LUỒNG TƯƠNG TÁC (TỪ AI → ĐẾN AI)

```mermaid
flowchart LR
    Guest["Khách vãng lai"]
    Student["Học viên"]
    Admin["Admin"]
    Sale["Sale"]
    Academic["Giáo vụ"]
    Teacher["Giảng viên"]
    Accountant["Kế toán"]
    Admin -->|"Tài khoản và danh mục khóa"| Accountant
    Sale -->|"Học phí ghi danh"| Accountant
    Teacher -->|"Buổi dạy có điểm danh"| Accountant
    Academic -->|"Lớp quản lý"| Accountant

    Admin -->|"CMS, Khóa học, Đề TOEIC"| Guest
    Admin -->|"Đề TOEIC, Bảng quy đổi điểm, Khóa/Mở tài khoản"| Student
    Admin -->|"Tài khoản, Danh mục Khóa học & Combo"| Sale
    Admin -->|"Tài khoản, Danh mục Khóa học"| Academic
    Admin -->|"Tài khoản"| Teacher

    Guest -->|"Đăng ký tài khoản"| Student
    Guest -->|"Gửi form đăng ký tư vấn (Lead Web)"| Sale

    Sale -->|"Tạo/Sửa/Hủy đăng ký khóa lẻ & combo"| Academic
    Academic -->|"Xếp lớp, Chuyển lớp, Duyệt bảo lưu, Sửa cam kết"| Student
    Academic -->|"Mở lớp, Nội dung buổi học, Duyệt đơn nhận lớp"| Teacher

    Teacher -->|"Điểm danh, Giao & chấm bài tập, Nhập điểm MID/FINAL"| Student
    Teacher -->|"Nộp đơn nhận dạy lớp đang mở"| Academic

    Student -->|"Nộp bài tập / Điền điểm luyện tập"| Teacher
    Student -->|"Gửi yêu cầu học lại / bảo lưu / quay lại / học tiếp"| Academic
```

### Ma trận tương tác nhanh giữa các đối tượng

| Từ đối tượng | Đến đối tượng | Luồng nghiệp vụ chính qua API |
| :--- | :--- | :--- |
| **Khách vãng lai** | **Hệ thống / Sale** | Đọc thông tin trung tâm, cơ sở, khóa học, lịch khai giảng, tin tức, vinh danh; gửi form tư vấn tạo Lead Web cho **Sale**; đăng ký tài khoản trở thành **Học viên**. |
| **Học viên** | **Giảng viên** | Nộp bài tập về nhà hoặc điền điểm LC/RC bài luyện tập của lớp đang học. |
| **Học viên** | **Giáo vụ** | Gửi yêu cầu học vụ (học lại, bảo lưu, bảo lưu quay lại học, học tiếp). |
| **Học viên** | **Chính mình** | Xem tổng quan cổng học viên (tiến độ, điểm danh, bài tập, bảng điểm), học & ôn tập từ vựng cá nhân (Vườn Từ), thi TOEIC Online & xem lịch sử bài làm. |
| **Admin** | **Khách & Học viên** | Quản lý & xuất bản nội dung công khai (thông tin trung tâm, cơ sở, tin tức, vinh danh học viên, khóa học, đề thi TOEIC & bảng quy đổi điểm) và khóa/mở khóa tài khoản học viên. |
| **Sale** | **Kế toán** | Ghi danh có phí vào hàng chờ. Khi duyệt, khóa chỉnh sửa và hủy ở Sale. |
| **Giảng viên / Giáo vụ / Sale** | **Kế toán** | Công giảng dạy theo khóa, lớp quản lý, doanh số đã duyệt theo kỳ. |
| **Admin** | **Toàn bộ Nhân sự** | Tạo/sửa tài khoản nhân sự, xem ma trận role cố định, khóa/mở khóa, đặt lại mật khẩu. |
| **Admin** | **Sale, Giáo vụ** | Cấu hình danh mục khóa học và combo khóa học làm dữ liệu chuẩn cho tuyển sinh và đào tạo. |
| **Sale** | **Khách hàng / Lead** | Quản lý khách hàng của mình, nhận khách đăng ký từ website (`claim`), kiểm tra trùng SĐT/email. |
| **Sale** | **Giáo vụ** | Xem trước & lập/sửa/hủy hồ sơ đăng ký khóa lẻ hoặc combo khóa học để đưa học viên vào luồng ghi danh/xếp lớp. |
| **Giáo vụ** | **Học viên** | Quản lý học viên, duyệt yêu cầu bảo lưu, cập nhật trạng thái cam kết, xem trước & xếp lớp từ hàng đợi hoặc chuyển lớp. |
| **Giáo vụ** | **Giảng viên** | Mở lớp học mới, biên tập nội dung buổi học theo khóa, duyệt đơn nhận lớp của Giảng viên để chốt phân công & sinh lịch buổi học. |
| **Giảng viên** | **Học viên** | Điểm danh buổi học, giao & đánh giá bài tập về nhà, nhập/sửa điểm kiểm tra giữa kỳ & cuối kỳ (8 phần TOEIC). |
| **Giảng viên** | **Giáo vụ** | Xem danh sách lớp đang mở cần giảng viên và nộp đơn nhận lớp. |

---

## 3. CHI TIẾT TOÀN BỘ 157 API THEO ĐỐI TƯỢNG & PHÂN HỆ


### Phần 1: Xác thực & Hồ sơ cá nhân — Auth (`12 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /auth/login` | Khách / Học viên / Toàn bộ Nhân sự (`public`) | Hệ thống Auth (cấp phiên cho Học viên hoặc Nhân sự) | Đăng nhập hợp nhất trên `client-web` & `staff-web`; trả thông tin tài khoản, vai trò, danh sách quyền & portal đích (`CLIENT` hoặc `STAFF`). Đăng nhập CLIENT bằng email chưa có tài khoản trả 401 `ACCOUNT_NOT_FOUND`, kể cả khi đang chờ kích hoạt. |
| 2 | `POST /auth/register` | Khách vãng lai (`public`) | Hệ thống Auth → tạo **Học viên** mới | Trả 201 khi tạo tài khoản ngay. Nếu email đã ghi danh chưa gắn tài khoản, trả 202 với `verificationRequired=true` và gửi liên kết xác nhận 15 phút. Lỗi gửi thư xác nhận trả 503. |
| 3 | `GET /auth/me` | Học viên / Toàn bộ Nhân sự (`Phiên hợp lệ`) | Chính người đang đăng nhập | Khôi phục và lấy thông tin phiên hiện tại, hồ sơ cơ bản, vai trò và quyền hiệu lực. |
| 4 | `POST /auth/logout` | Học viên / Toàn bộ Nhân sự (`public`) | Phiên đăng nhập hiện tại | Đăng xuất và thu hồi phiên (`auth_sessions`). |
| 5 | `GET /auth/me/profile` | Toàn bộ Nhân sự (`STAFF`) | Chính nhân sự đang đăng nhập | Xem hồ sơ nhân sự cá nhân trên trang `/profile` (mã NV, cơ sở, phòng ban, thông tin liên hệ, danh sách quyền). |
| 6 | `PATCH /auth/me/profile` | Toàn bộ Nhân sự (`STAFF`) | Chính nhân sự | Nhân sự tự cập nhật số điện thoại / thông tin liên hệ được phép trên trang `/profile`. |
| 7 | `POST /auth/change-password` | Học viên / Toàn bộ Nhân sự (`Phiên hợp lệ`) | Tài khoản của chính mình | Đổi mật khẩu khi đang đăng nhập (`ChangePasswordPage` trên `client-web` & `StaffProfilePage` trên `staff-web`). |
| 8 | `POST /auth/first-login-password` | Nhân sự mới được cấp tài khoản (`public`) | Tài khoản nhân sự mới → kích hoạt phiên `STAFF` | Hoàn tất đổi mật khẩu bắt buộc trong lần đăng nhập đầu tiên trên `StaffLoginPage`. |
| 9 | `POST /auth/forgot-password` | Khách / Học viên (`public`) | Tài khoản đã tạo | Chưa có tài khoản trả 404 `ACCOUNT_NOT_FOUND`, kể cả đã ghi danh hoặc chờ kích hoạt. Tài khoản không đủ điều kiện trả 403. Trả 200 khi SMTP tiếp nhận thư đặt lại mật khẩu, 503 `MAIL_UNAVAILABLE` nếu gửi lỗi. |
| 10 | `POST /auth/reset-password` | Khách / Học viên (`public`) | Tài khoản đã tạo | Nhập mật khẩu mới từ liên kết mới nhất, dùng một lần trong 15 phút. Thu hồi các phiên và yêu cầu đăng nhập lại. Chỉ API #138 kích hoạt đăng ký đang chờ. |
| 135 | `POST /auth/refresh` | Học viên hoặc nhân sự có refresh cookie hợp lệ | Phiên hiện tại (`SELF`) | Gửi `X-Portal` và cookie HttpOnly. Nhận JWT mới, thông tin tài khoản và cookie thay thế. |
| 138 | `POST /auth/verify-registration` | Học viên (`public`) | Đăng ký đang chờ xác nhận | Dùng liên kết xác nhận một lần tại `/verify-email`, kiểm tra lại ghi danh, tạo tài khoản, gắn lớp và cấp phiên. |

---

### Phần 2: Khách vãng lai & Học viên — Website công khai & Thi TOEIC (`25 APIs`)

#### 2.1. Website công khai & Đăng ký tư vấn (`13 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 11 | `GET /public/center-info` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy thông tin chung của trung tâm (tên thương hiệu, hotline, email, giờ làm việc, mạng xã hội...). |
| 136 | `GET /public/site-media` | Khách / Học viên (`public`) | Website, Vườn Từ, hướng dẫn Part 1 | Trả về URL theo vị trí hiển thị và thông tin đề thi đã xuất bản trên trang chủ. |
| 137 | `GET /public/media/:id` | Công khai | Hai portal | Đọc nội dung nhị phân từ `media_assets` theo UUID, hỗ trợ Range và ETag. |
| 12 | `GET /public/branches` | Khách / Học viên / Sale / Giáo vụ (`public`) | Website công khai & dropdown cơ sở liên phân hệ | Lấy danh sách cơ sở/chi nhánh đang hoạt động (hỗ trợ query `scope=all-active\|map\|schedule`). |
| 13 | `GET /public/courses` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin Courses) | Lấy danh sách khóa học `ACTIVE` cho thẻ khóa học và form tư vấn. Hỗ trợ lọc `featured`. Danh sách không kèm `details`. |
| 14 | `GET /public/courses/:slug` | Khách / Học viên (`public`) | Website công khai | Nút **Xem chi tiết** tải khóa `ACTIVE` theo `slug`, kèm `details` nếu đã lưu. Trả 404 khi khóa không tồn tại hoặc không hoạt động. |
| 145 | `GET /public/course-prices` | Công khai | Khóa học, chi tiết, lịch khai giảng | Giá tự động theo khóa hoặc lớp đã công bố. Không trả mã voucher. |
| 15 | `GET /public/schedules` | Khách / Học viên (`public`) | Website công khai (nguồn từ Giáo vụ mở lớp) | Xem lịch khai giảng công khai theo cơ sở & tháng (`SchedulePage`). Từ 00 giờ ngày khai giảng theo giờ Việt Nam, lớp ngừng tuyển sinh trên website, Sale và Giáo vụ. |
| 16 | `GET /public/schedules/references` | Khách / Học viên / Giáo vụ (`public`) | Website công khai & form tạo lớp Giáo vụ | Lấy danh mục ca học / khung lịch chuẩn (VD: `246-18`, `246-20`, `357-18`, `357-20`) phục vụ bảng lịch tham khảo và form mở lớp mới. |
| 17 | `GET /public/achievements` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy danh sách học viên điểm cao / vinh danh đã xuất bản (`/hoc-vien`). |
| 18 | `GET /public/news` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy danh sách tin tức & thông báo đã xuất bản (`/about/news`). |
| 19 | `GET /public/news/:id` | Khách / Học viên (`public`) | Website công khai | Xem chi tiết một bài tin tức (`/about/news/:id`). |
| 20 | `POST /public/consultations` | Khách vãng lai / Học viên (`public`) | **Sale** (tạo Lead Web chưa phân công) | Gửi form đăng ký tư vấn ở Footer đẩy vào nhóm `WEB_UNASSIGNED` để Sale nhận tư vấn. |

#### 2.2. Test Online TOEIC & Lịch sử thi (`12 APIs`)

> Ghi chú: Trên `client-web`, các màn hình `/test-online*` và `/test-history*` đều yêu cầu đăng nhập Học viên (`<RequireStudent />`).

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 21 | `GET /public/tests` | **Học viên** (`CLIENT`) | Người thi (nguồn từ Admin Test Authoring) | Lấy danh sách các đề thi TOEIC Online đã xuất bản (`TestListPage`). |
| 22 | `GET /public/tests/:slug` | **Học viên** (`CLIENT`) | Người thi | Xem thông tin đề thi TOEIC theo `slug` (các Part, cấu trúc đề, thời lượng) trên `TestDetailPage`. |
| 23 | `GET /public/tests/id/:id` | **Học viên** (`CLIENT`) | Người thi | Lấy chi tiết phiên bản đề thi theo `id` (phục vụ tải lại đề của lượt thi hoặc màn hình xem lại lịch sử). |
| 24 | `GET /public/test-attempts/in-progress` | **Học viên** (`CLIENT`) | Chính người thi | Kiểm tra xem có lượt thi đang làm dở cho `testSlug` hay không để hiện hộp thoại tiếp tục hoặc hủy. |
| 25 | `POST /public/test-attempts/start` | **Học viên** (`CLIENT`) | Hệ thống thi → Chính người thi | Bắt đầu lượt thi TOEIC mới (full test hoặc chọn từng Part & thời lượng tùy chỉnh). |
| 26 | `GET /public/test-attempts/:id` | **Học viên** (đúng chủ sở hữu) | Chính người thi | Lấy trạng thái, đáp án đã chọn, câu gắn cờ và trạng thái audio của lượt thi. |
| 27 | `PATCH /public/test-attempts/:id/progress` | **Học viên** (đúng chủ sở hữu) | Hệ thống thi (lưu tiến độ tự động) | Lưu nháp đáp án, cờ đánh dấu câu hỏi, xác nhận hướng dẫn Part, trạng thái audio và câu hiện tại. Khi tải lại dùng `pauseForReload` để giữ thời gian theo đồng hồ máy chủ, tiếp tục khi phát được audio hoặc trở lại câu không có audio. |
| 28 | `POST /public/test-attempts/:id/submit` | **Học viên** (đúng chủ sở hữu) | Hệ thống chấm điểm → Chính người thi & Admin (báo cáo) | Nộp bài thi TOEIC (thủ công hoặc hết giờ); server chấm điểm bằng đáp án chuẩn và quy đổi thang điểm TOEIC. |
| 29 | `POST /public/test-attempts/:id/discard` | **Học viên** (đúng chủ sở hữu) | Lượt thi hiện tại | Hủy bỏ lượt thi đang làm dở từ hộp thoại tiếp tục bài thi. |
| 30 | `GET /public/test-attempts/:id/result` | **Học viên** (đúng chủ sở hữu) | Chính người thi | Xem kết quả chi tiết sau khi nộp bài trên `TestResultPage`. |
| 31 | `GET /public/test-history` | **Học viên** (đúng chủ sở hữu) | Chính người thi | Xem danh sách lịch sử các lượt thi trên `TestHistoryPage` (lọc `testSlug`, `status`, `fromDate`, `toDate`). |
| 32 | `GET /public/test-history/:id` | **Học viên** (đúng chủ sở hữu) | Chính người thi | Xem chi tiết đáp án, lời giải, nghe lại audio và bài làm của một lượt thi trong lịch sử (`TestHistoryDetailPage`). |

---

### Phần 3: Học viên — Cổng Học viên & Học từ vựng (`17 APIs`)

#### 3.1. Cổng Học viên — Student Portal (`3 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 33 | `GET /students/me/portal-overview` | **Học viên** (`CLIENT`) | Chính Học viên (tổng hợp dữ liệu từ **Giáo vụ**, **Giảng viên**, **Admin**) | Lấy dữ liệu cổng học viên (`hasEnrollment`, lớp hiện tại, tiến độ, điểm danh, bài tập, bảng điểm, yêu cầu học vụ). **Quy tắc chọn khóa:** ưu tiên khóa đang học (`active`) mới nhất → nếu không có thì lấy khóa bảo lưu (`hold`) hoặc hoàn thành (`completed`) cuối cùng (`hasEnrollment = true`); nếu chưa từng ghi danh hoặc đã ngừng học (`stopped`/`dropped`) thì trả `hasEnrollment = false`, `classInfo = null` (không hiển thị khóa học & chặn vào `/student/*`). |
| 34 | `POST /assignments/:id/submissions` | **Học viên** (`CLIENT`, đã ghi danh) | **Giảng viên** (bài nộp chờ đánh giá) | Nộp mới hoặc sửa bài tập về nhà (link bài làm & ghi chú) hoặc điền điểm luyện tập LC/RC trên `StudentAssignmentsPage`. |
| 35 | `POST /support-requests` | **Học viên** (`CLIENT`, đã ghi danh) | **Giáo vụ** (tạo yêu cầu học vụ) | Chỉ mở khi có điểm Final Test chính thức của đúng lớp và lượt ghi danh hiện tại ở #33. API trả 409 nếu chưa có điểm hoặc gửi từ lớp cũ. Bốn loại gồm Học lại (`REPEAT`), Bảo lưu (`HOLD`), Bảo lưu quay lại học (`RETURN`), Học tiếp (`CONTINUE`) kèm cơ sở, ca học (`18h`/`20h`) và lịch học (`2-4-6`/`3-5-7`). |

#### 3.2. Học từ vựng cá nhân — Vườn Từ (`14 APIs`)

> Ghi chú: Chỉ áp dụng cho **Học viên đã ghi danh lớp học** (`CLIENT` + `hasEnrollment`). Các thao tác tra cứu từ điển IPA/POS (`/vocabulary/dictionary/*.gz`), quét ảnh OCR (`tesseract.js`) và phát âm audio/TTS chạy trực tiếp ở phía client; 14 API dưới đây đồng bộ toàn bộ dữ liệu Vườn Từ thay thế `localStorage` ở `gardenRepository.ts`.

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 36 | `GET /students/me/vocabulary/library` | **Học viên** (`CLIENT`, đã ghi danh) | Thư viện Vườn Từ của chính Học viên | Lấy toàn bộ thư viện Vườn Từ: danh sách vườn từ (`courses`), danh sách chậu từ (`pots`) kèm tiến độ nở hoa, lịch ôn tập (`nextWitherAt`) và chuỗi ngày học (`activity`/`streak`). |
| 37 | `POST /students/me/vocabulary/courses` | **Học viên** (`CLIENT`, đã ghi danh) | Vườn từ vựng cá nhân | Tạo vườn từ vựng mới (`course`) từ nút "＋ Tạo vườn cây" hoặc thẻ gợi ý. |
| 38 | `PATCH /students/me/vocabulary/courses/:id` | **Học viên** (`CLIENT`, đã ghi danh) | Vườn từ vựng của chính mình | Đổi tên vườn từ vựng. |
| 39 | `DELETE /students/me/vocabulary/courses/:id` | **Học viên** (`CLIENT`, đã ghi danh) | Vườn từ vựng của chính mình | Xóa vườn từ vựng cùng toàn bộ các chậu từ bên trong. |
| 40 | `POST /students/me/vocabulary/courses/:courseId/pots` | **Học viên** (`CLIENT`, đã ghi danh) | Chậu từ vựng trong vườn | Tạo chậu từ vựng mới (`pot`) kèm danh sách từ ban đầu (nhập tay, dán danh sách, thêm 5 từ mẫu hoặc từ kết quả quét ảnh OCR). |
| 41 | `PATCH /students/me/vocabulary/pots/:id` | **Học viên** (`CLIENT`, đã ghi danh) | Chậu từ vựng của chính mình | Đổi tên chậu từ vựng. |
| 42 | `DELETE /students/me/vocabulary/pots/:id` | **Học viên** (`CLIENT`, đã ghi danh) | Chậu từ vựng của chính mình | Xóa một chậu từ vựng cùng danh sách từ bên trong. |
| 43 | `GET /students/me/vocabulary/pots/:id/words` | **Học viên** (`CLIENT`, đã ghi danh) | Danh sách từ trong chậu | Lấy danh sách chi tiết từ vựng của một chậu (`en`, `vi`, `pos`, `ipa`, `synonyms`, `clue`, `batch`, `level`). |
| 44 | `POST /students/me/vocabulary/pots/:id/words` | **Học viên** (`CLIENT`, đã ghi danh) | Chậu từ vựng của chính mình | Thêm danh sách từ vựng mới vào chậu từ hiện có (tự lọc trùng theo `en`/`vi`, tối đa 500 từ/chậu). |
| 45 | `PATCH /students/me/vocabulary/words/:id` | **Học viên** (`CLIENT`, đã ghi danh) | Bản ghi từ vựng của chính mình | Sửa danh sách từ đồng nghĩa (`synonyms`) cho một từ vựng. |
| 46 | `POST /students/me/vocabulary/pots/:id/study-rounds` | **Học viên** (`CLIENT`, đã ghi danh) | Tiến độ học & chuỗi ngày học (`streak`) | Lưu kết quả hoàn thành vòng học từ vựng (Vòng 1 hoặc Vòng 2) cho nhóm từ (`batch`), nâng cấp `level` từ và cập nhật chuỗi ngày học. |
| 47 | `POST /students/me/vocabulary/pots/:id/speed-reviews` | **Học viên** (`CLIENT`, đã ghi danh) | Tiến độ ôn tập tốc độ & lịch ôn | Lưu kết quả phiên ôn tập tốc độ (Speed Review): cập nhật điểm cao nhất (`best`), số lượt vượt qua (`reviewWins`), tự tính lịch ôn tiếp theo (`nextWitherAt`) và cập nhật `streak`. |
| 48 | `PATCH /students/me/vocabulary/pots/:id/schedule` | **Học viên** (`CLIENT`, đã ghi danh) | Lịch ôn tập chậu từ | Sửa ngày héo / ngày ôn tập tiếp theo (`nextWitherAt`) cho chậu từ đã nở hoa (`reviewWins >= 2` và mọi từ đạt `level = 6`). |
| 49 | `POST /students/me/vocabulary/activity` | **Học viên** (`CLIENT`, đã ghi danh) | Chuỗi ngày học (`streak`) | Ghi nhận hoạt động ôn luyện trong ngày (theo múi giờ Việt Nam) để duy trì chuỗi ngày học liên tiếp. |

---

### Phần 4: Admin — Quản trị Hệ thống, Nhân sự, CMS, Khóa học, Đề thi TOEIC & Báo cáo (`49 APIs`)

#### 4.1. Quản trị tài khoản & Ma trận Role cố định (`7 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 50 | `GET /staff/roles` | **Admin** (`roles.view`) | Admin (chỉ đọc) | Xem ma trận 5 vai trò nhân sự cố định (`ADMIN`, `SALES`, `ACADEMIC`, `TEACHER`, `ACCOUNTANT`) và bộ quyền đi kèm (`RolesPage`). |
| 51 | `GET /staff/users` | **Admin** (`accounts.view`) | Danh sách tài khoản Nhân sự & Học viên | Tra cứu danh sách tài khoản theo tab Nhân sự / Học viên, vai trò, cơ sở và trạng thái (`AccountsPage`). |
| 52 | `POST /staff/users` | **Admin** (`accounts.create`) | **Sale / Giáo vụ / Giảng viên / Admin mới** | Tạo tài khoản nhân sự mới theo Role cố định và cấp mật khẩu tạm cho lần đăng nhập đầu tiên. |
| 53 | `PATCH /staff/users/:id` | **Admin** (`accounts.update`) | Tài khoản nhân sự mục tiêu | Cập nhật hồ sơ nhân sự (họ tên, cơ sở, phòng ban, vai trò, phạm vi dữ liệu). |
| 54 | `POST /staff/users/:id/lock` | **Admin** (`accounts.lock`) | Tài khoản **Nhân sự** hoặc **Học viên** | Khóa tài khoản và thu hồi phiên đăng nhập đang hoạt động (dùng được ở cả tab Nhân sự và tab Học viên). |
| 55 | `POST /staff/users/:id/unlock` | **Admin** (`accounts.lock`) | Tài khoản **Nhân sự** hoặc **Học viên** | Mở khóa tài khoản để người dùng đăng nhập lại. |
| 56 | `POST /staff/users/:id/password-reset` | **Admin** (`accounts.reset_password`) | Tài khoản nhân sự mục tiêu | Đặt lại mật khẩu / cấp mật khẩu tạm thời cho nhân sự và hủy phiên cũ. |

#### 4.2. Quản trị nội dung Website — Content CMS (`11 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 57 | `GET /staff/cms/branches` | **Admin** (`branches.view`) | Admin CMS (`BranchesPage`, `Training`, `Reports`) | Xem danh sách quản trị tất cả cơ sở/chi nhánh. |
| 58 | `POST /staff/cms/branches` | **Admin** (`branches.create`) | **Khách / Học viên** (Website) & toàn hệ thống | Thêm cơ sở đào tạo mới. |
| 59 | `PUT /staff/cms/branches/:id` | **Admin** (`branches.update`) | **Khách / Học viên** & toàn hệ thống | Chỉnh sửa địa chỉ, thông tin liên hệ và trạng thái cơ sở. |
| 60 | `GET /staff/cms/center-info` | **Admin** (`center_info.view`) | Admin CMS (`CenterInfoPage`) | Xem cấu hình thông tin chung & khung giờ làm việc của trung tâm. |
| 61 | `PUT /staff/cms/center-info` | **Admin** (`center_info.update`) | **Khách / Học viên** (Website công khai) | Lưu cấu hình thương hiệu, hotline, email, giờ làm việc, mạng xã hội hiển thị trên `client-web`. |
| 62 | `GET /staff/cms/news` | **Admin** (`news.view`) | Admin CMS (`NewsPage`) | Xem danh sách toàn bộ bài tin tức (nháp, đã xuất bản, lưu trữ). |
| 63 | `POST /staff/cms/news` | **Admin** (`news.create`) | **Khách / Học viên** (khi xuất bản) | Soạn bài viết tin tức/thông báo mới. |
| 64 | `PUT /staff/cms/news/:id` | **Admin** (`news.update`) | **Khách / Học viên** (Website) | Biên tập nội dung hoặc đổi nhanh trạng thái (Xuất bản ngay / Lưu trữ bài viết). |
| 65 | `GET /staff/cms/achievements` | **Admin** (`achievements.view`) | Admin CMS (`AchievementsPage`) | Xem danh sách hồ sơ thành tích/vinh danh học viên. |
| 66 | `POST /staff/cms/achievements` | **Admin** (`achievements.create`) | **Khách / Học viên** (khi xuất bản) | Thêm hồ sơ thành tích TOEIC của học viên (nhập điểm `listeningScore`, `readingScore` 5–495; `totalScore` tự động tính = Listening + Reading). |
| 67 | `PUT /staff/cms/achievements/:id` | **Admin** (`achievements.update`) | **Khách / Học viên** (Website) | Sửa hồ sơ thành tích (họ tên, năm dự thi, `listeningScore`, `readingScore`, `totalScore` tự tính, ảnh) hoặc chuyển trạng thái Xuất bản / Lưu trữ. |

#### 4.3. Quản trị Danh mục Khóa học & Combo khóa học (`6 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 68 | `GET /staff/courses` | **Admin / Giáo vụ** (`courses.view`, `classes.view`, `course-content.view`, `training.view`, `toeic_config.view`) | Admin & Giáo vụ (`context=CLASS_CREATE\|CURRICULUM`) | Admin mở **Sửa chi tiết** từ danh sách không truyền `context` để lấy `version` và `details` đã lưu. Giáo vụ và truy vấn có `context` chỉ nhận thông tin chung. |
| 69 | `POST /staff/courses` | **Admin** (`courses.create`) | **Website / Sale / Giáo vụ** | Tạo khóa học, có thể soạn `details` ngay trên thẻ **Trang chi tiết**. Không cần gửi `version` khi tạo. |
| 70 | `PUT /staff/courses/:id` | **Admin** (`courses.update`) | **Website / Sale / Giáo vụ** | Lưu thông tin chung và trang chi tiết. Khi gửi `details`, bắt buộc có `version`. Phản hồi trả bản ghi đã lưu với phiên bản mới. |
| 71 | `GET /staff/course-combos` | **Admin** (`courses.view`) | Admin (`CoursesPage` — tab Combo khóa học) | Xem danh sách combo khóa học (tên combo, lộ trình khóa theo thứ tự, khóa xếp lớp đầu tiên, giá combo, trạng thái). |
| 72 | `POST /staff/course-combos` | **Admin** (`courses.create`) | **Sale** (chọn combo khi đăng ký khóa học) | Tạo combo khóa học mới (tối thiểu 2 khóa khác nhau theo thứ tự lộ trình) và thiết lập giá combo. |
| 73 | `PUT /staff/course-combos/:id` | **Admin** (`courses.update`) | **Sale** | Chỉnh sửa tên, thứ tự các khóa trong combo, giá combo hoặc trạng thái áp dụng. |
| 140 | `GET /staff/promotions` | Admin (`courses.view`, ALL) | Quản lý khóa học | Danh sách ưu đãi, cơ sở và giá tự động theo khóa hoặc combo. |
| 141 | `POST /staff/promotions` | Admin (`courses.create`, ALL) | Thêm, nhân bản | Tạo mới, không sao chép lượt dùng. Nhân bản voucher cần mã mới. |
| 142 | `PUT /staff/promotions/:id` | Admin (`courses.update`, ALL) | Sửa ưu đãi | Kiểm tra version, khóa mã và mức giảm khi đã phát sinh lịch sử. |
| 143 | `PATCH /staff/promotions/:id/status` | Admin (`courses.update`, ALL) | Bật/tắt | Cập nhật trạng thái cài đặt. Thời gian và giới hạn quyết định trạng thái hiển thị. |
| 144 | `GET /staff/promotions/:id/usages` | Admin (`courses.view`, ALL) | Lịch sử dùng | Học viên, lớp, học phí gốc, giảm, sau giảm, quà, thời điểm áp dụng và hủy. |

**Luồng sửa trang chi tiết khóa học**

1. Tại `/courses`, Admin chọn **Sửa chi tiết** hoặc **Sửa → Trang chi tiết**. Form dùng dữ liệu từ #68. Thẻ **Thông tin chung** chứa ảnh đại diện, mô tả và điểm nổi bật trên thẻ khóa học.
2. Admin soạn ảnh bìa, giới thiệu, lợi ích, đầu ra và video, phương pháp giảng dạy, chương trình học, thư viện ảnh, cảm nhận và câu hỏi thường gặp. Ảnh chọn từ máy được tải qua #88 với `category=COURSE`. Chương trình công khai độc lập với giáo trình từng buổi của Giáo vụ (#111–113).
3. Khi chọn **Lưu thay đổi**, form gửi #70 với thông tin chung, toàn bộ `details` và `version` lúc mở form. Backend lưu vào `courses.details` (JSONB, migration 014). Gửi `details: {}` để xóa nội dung riêng. Bỏ hẳn trường `details` để giữ nguyên. Thiếu phiên bản khi gửi `details` trả 400. Phiên bản cũ trả 409.
4. Với khóa `ACTIVE`, khách bấm **Xem chi tiết** để tải #14. Trang dùng ảnh đại diện khi thiếu ảnh bìa và dùng mô tả chi tiết khi chưa soạn giới thiệu riêng. Trang ẩn các mục trống.

**Khi form không nhận được nội dung đã lưu.** Nếu form thiếu `details` nhưng #68 đã có dữ liệu, giao diện chặn lưu để tránh ghi đè. Nếu gửi `details` mà phản hồi #69 hoặc #70 thiếu trường này, form giữ nguyên và cảnh báo. Sao chép phần vừa nhập trước khi đóng form. Kiểm tra hai portal đang trỏ tới backend hỗ trợ `details`, rồi mở lại **Sửa chi tiết** để lấy phiên bản mới nhất.

Xem [schema CourseDetails và ví dụ cập nhật ở Phase 04](phases/phase-04-courses-combos.yaml) và [quy tắc hiển thị ở Phase 05](phases/phase-05-public-website.yaml).

#### 4.4. Cấu hình Bảng quy đổi điểm TOEIC (`5 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 74 | `GET /staff/config/toeic/conversions` | **Admin** (`toeic_config.view`, `tests.view`) | Admin (`ToeicConfigPage` & dropdown gắn bảng ở `TestAuthoringPage`) | Xem danh sách bảng quy đổi điểm (`Tên bảng`, `Ngày hiệu lực`, `Trạng thái`) và xem chi tiết 2 bảng chuẩn Listening & Reading (0–100 câu đúng → 5–495 điểm). |
| 75 | `POST /staff/config/toeic/conversions` | **Admin** (`toeic_config.create`) | Hệ thống chấm thi TOEIC | Tạo bảng quy đổi điểm TOEIC mới (`Tên bảng`, `Ngày bắt đầu hiệu lực` và 101 dòng quy đổi 0–100 câu đúng cho Listening & Reading). |
| 76 | `PUT /staff/config/toeic/conversions/:id` | **Admin** (`toeic_config.update`) | Bảng quy đổi điểm TOEIC | Nút "Sửa" cập nhật `Tên bảng`, `Ngày bắt đầu hiệu lực` và các mức điểm quy đổi (0–100 câu đúng). |
| 77 | `DELETE /staff/config/toeic/conversions/:id` | **Admin** (`toeic_config.update`) | Bảng quy đổi điểm TOEIC | Nút "Xóa" xóa một bảng quy đổi điểm không ở trạng thái đang áp dụng (`active`). |
| 78 | `POST /staff/config/toeic/conversions/:id/activate` | **Admin** (`toeic_config.activate`) | **Test Online** (chấm điểm cho Học viên) | Kích hoạt bảng quy đổi điểm TOEIC áp dụng chính thức (tự chuyển bảng active cũ sang Đã lưu trữ). |

#### 4.5. Soạn thảo, Xuất bản Đề thi TOEIC Online & Tải tệp Media (`10 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 79 | `GET /staff/learning/tests` | **Admin** (`tests.view`) | Admin (`TestsListPage` & thông báo nháp trên `StaffHeader`) | Xem danh sách đề thi TOEIC trong kho biên tập (`Tên đề thi & Bộ sưu tập`, kiểm định câu hỏi, lượt thi, trạng thái; hỗ trợ tìm kiếm và lọc theo trạng thái & bộ sưu tập). |
| 80 | `GET /staff/learning/tests/:id` | **Admin** (`tests.view`) | Admin (`TestAuthoringPage`) | Xem chi tiết cấu trúc 7 Part, nhóm câu hỏi, câu hỏi, đáp án và phiên bản của một đề thi TOEIC. |
| 81 | `POST /staff/learning/tests` | **Admin** (`tests.create`) | Kho đề thi Admin | Tạo bản nháp đề thi TOEIC L&R mới (`Tên đề thi`, `Bộ sưu tập`). |
| 82 | `PUT /staff/learning/tests/:id` | **Admin** (`tests.update`) | Kho đề thi Admin | Lưu nội dung biên tập đề thi (tên đề, bộ sưu tập, bảng quy đổi điểm gắn kèm, cấu hình chọn Part, câu hỏi, nhóm câu hỏi, audio, hình ảnh, đáp án). |
| 83 | `POST /staff/learning/tests/:id/clone` | **Admin** (`tests.create`) | Kho đề thi Admin | Nhân bản một đề thi có sẵn thành bản nháp mới. |
| 84 | `POST /staff/learning/tests/:id/working-draft` | **Admin** (`tests.update`) | Kho đề thi Admin | Tạo bản nháp chỉnh sửa (working draft) từ đề đã xuất bản mà không làm gián đoạn người đang thi. |
| 85 | `DELETE /staff/learning/tests/:id/working-draft` | **Admin** (`tests.update`) | Kho đề thi Admin | Hủy bỏ bản nháp chỉnh sửa đang mở của đề thi. |
| 86 | `POST /staff/learning/tests/:id/publish` | **Admin** (`tests.publish`) | **Học viên** (Test Online) | Kiểm định & xuất bản phiên bản đề thi bất biến lên hệ thống thi TOEIC Online. |
| 87 | `PATCH /staff/learning/tests/:id/status` | **Admin** (`tests.publish`) | **Học viên** (Test Online) | Tạm ẩn, khôi phục xuất bản hoặc lưu trữ đề thi trên hệ thống thi online. |
| 88 | `POST /staff/media/upload` | **Admin** (`courses.create/update`, `news.create/update`, `achievements.create/update`, `tests.update`) | PostgreSQL `media_assets` | Lưu ảnh hoặc âm thanh kèm SHA-256. Trường `publicUrl` trỏ đến API #137. |

#### 4.6. Giám sát Đào tạo, Dashboard & Báo cáo Tổng hợp Admin (`5 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 89 | `GET /staff/training/classes` | **Admin** (`training.view`) | Admin (`TrainingSupervisionPage`) | Xem giám sát thực tế các lớp đang đào tạo (sĩ số, tiến độ buổi học, trạng thái lớp). |
| 90 | `GET /staff/training/public-schedules` | **Admin** (`training.view`) | Admin (`TrainingSupervisionPage`) | Xem danh sách lịch khai giảng công khai đang mở tuyển sinh. |
| 91 | `GET /staff/training/center-classes` | **Admin / Sale** (`training.view`, `sales.courses.view`) | **Admin** & **Sale** (`SalesCoursesPage`, `SalesNewRegistrationPage`) | Lấy danh sách các lớp đào tạo đang mở kèm sĩ số/chỗ trống (lọc theo khóa, cơ sở, lịch học, tháng, năm, `availableOnly`). |
| 92 | `GET /staff/dashboard/overview` | **Admin** (`dashboard.view`) | Admin (`StaffDashboardPage`) | Xem bảng điều khiển tổng quan toàn trung tâm theo `period` (`3m`/`6m`). |
| 93 | `GET /staff/reports/summary` | **Admin** (`reports.view`) | Admin (`ReportsPage`) | Xem báo cáo thống kê tổng hợp theo `branchId`, `period` (tuyển sinh, đào tạo, chuyên cần, lượt thi Test Online). |

---

### Phần 5: Sale — Tư vấn Tuyển sinh & Đăng ký Khóa học (`Sales CRM` — `14 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 94 | `GET /staff/sales/dashboard` | **Sale** (`sales.dashboard.view`, `OWN`) | Chính nhân sự Sale (`SalesDashboardPage`) | Xem chỉ số hiệu suất trong tháng (khách hàng trong tháng, số khách đã đăng ký, tỉ lệ chuyển đổi). |
| 95 | `GET /staff/sales/leads` | **Sale** (`sales.leads.view`, `OWN`) | Danh sách khách hàng (`SalesDashboardPage` & `StaffHeader`) | Khi đăng ký, `availableOnly=true` ẩn học viên đang giữ chỗ hoặc đang học trước khi phân trang. Khi sửa gửi thêm `registrationId`. Xem danh sách khách hàng theo `bucket=MINE` (của mình) hoặc `bucket=WEB_UNASSIGNED` (khách mới từ website chưa có Sale nhận), hỗ trợ tìm kiếm `q`. |
| 96 | `GET /staff/sales/leads/:id` | **Sale** (`sales.leads.view`, `OWN`) | Chi tiết 1 khách hàng | Tải thông tin chi tiết khách hàng kèm `version` trước khi mở form sửa. |
| 97 | `GET /staff/sales/leads/duplicates` | **Sale** (`sales.leads.create/update`) | Sale (kiểm tra trước khi lưu) | Kiểm tra trùng lặp khách hàng theo `phone`, `email`, `excludeLeadId`. |
| 98 | `POST /staff/sales/leads` | **Sale** (`sales.leads.create`) | Hệ thống CRM (tạo khách hàng mới) | Tạo hồ sơ khách hàng mới thủ công từ nút "+ Thêm khách hàng". |
| 99 | `PATCH /staff/sales/leads/:id` | **Sale** (`sales.leads.update`, `OWN`) | Hồ sơ khách hàng | Cập nhật thông tin liên hệ và nhu cầu học của khách hàng (có khóa lạc quan `version`). |
| 100 | `POST /staff/sales/leads/:id/claim` | **Sale** (`sales.leads.update`) | Khách hàng từ website (`WEB_UNASSIGNED` → `MINE`) | Nút “Tư vấn” nhận khách từ website và mở hồ sơ để Sale kiểm tra hoặc nhập email như khi thêm khách thủ công. |
| 101 | `GET /registration-options` | **Sale** (`sales.courses.view`, tạo hoặc sửa ghi danh, OWN khi xét ưu đãi) | Kiểm tra học viên ở bước 1 và lấy ưu đãi ở bước 2 | Gửi `leadId` ngay khi chọn học viên. Theo `kind=SINGLE\|COMBO` và `courseId`/`comboId`. Gửi thêm `registrationId` khi sửa để lấy `promotions` kèm học phí dự kiến, số người tối thiểu và danh sách lớp phù hợp. |
| 102 | `GET /staff/sales/registrations` | **Sale** (`sales.registrations.view`, `OWN`) | Danh sách hồ sơ đăng ký (`SalesRegistrationsListPage`) | Xem danh sách hồ sơ đăng ký khóa học do mình lập (lọc theo `month`, `year`). |
| 103 | `GET /staff/sales/registrations/:id` | **Sale** (`sales.registrations.view`, `OWN`) | Chi tiết 1 hồ sơ đăng ký | Tải chi tiết hồ sơ đăng ký khi bấm nút "Sửa" (`?edit=:id`). Giữ lớp hiện tại khi `canChangeClass=false`. |
| 104 | `POST /staff/sales/registrations/preview` | Sale (`sales.registrations.create` hoặc `sales.registrations.update` khi sửa, OWN) | Đăng ký | Xem cam kết, liên kết học viên theo email, `pricing`, `priceLocked` theo lớp, mã và số người đăng ký. |
| 105 | `POST /staff/sales/registrations` | **Sale** (`sales.registrations.create`) | **Giáo vụ** (tạo ghi danh / đưa vào hàng đợi xếp lớp) | Xác nhận đăng ký khóa lẻ hoặc combo khóa học (hỗ trợ header `Idempotency-Key`). Nếu có tài khoản, lớp hiện qua #33. Nếu chưa có, học viên đăng ký bằng đúng email (#2) rồi mở liên kết kích hoạt (#138). Gửi lại giá và phiên bản ưu đãi từ #104, kiểm tra lại trong transaction. |
| 106 | `PUT /staff/sales/registrations/:id` | **Sale** (`sales.registrations.update`, `OWN`) | Hồ sơ đăng ký | Cập nhật hồ sơ có kiểm tra `version`. Trả 409 nếu đổi `classId` từ ngày khai giảng của lớp hiện tại hoặc khi đã có điểm. |
| 107 | `POST /staff/sales/registrations/:id/status` | **Sale** (`sales.registrations.update`, `OWN`) | Hồ sơ đăng ký | Hủy hồ sơ đăng ký (`toStatus: 'CANCELLED'`) từ nút "Xóa" trên danh sách đăng ký.  Hoàn suất một lần, lưu thời gian hủy. |

---

### Phần 6: Giáo vụ (`Academic`) — Lớp học, Nội dung Đào tạo, Học viên & Xếp lớp (`13 APIs`)

#### 6.1. Quản lý Lớp học & Duyệt phân công Giảng viên (`3 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 108 | `GET /staff/academic/classes` | **Giáo vụ** (`classes.view`) | Danh sách lớp học & danh sách chờ duyệt (`AcademicClassesPage`) | Xem danh sách lớp học (`tab=CLASSES`) hoặc các lớp có đơn nhận dạy của Giảng viên chờ duyệt (`tab=APPROVAL`), lọc theo tháng/năm/cơ sở/khóa/ca học. |
| 109 | `POST /staff/academic/classes` | **Giáo vụ** (`classes.create`) | **Giảng viên** (mở lớp nhận đơn) & **Website/Sale** (lịch khai giảng) | Tạo lớp học mới theo khóa học, cơ sở, khung lịch (`scheduleId`) và ngày khai giảng (`startDate`). |
| 110 | `POST /staff/academic/classes/:id/approve` | **Giáo vụ** (`classes.update`) | **Giảng viên** (chốt phân công) & **Học viên** (lịch buổi học) | Nút "Duyệt" trên tab phê duyệt: chọn đơn đăng ký của Giảng viên (`applicationId`), duyệt mở lớp và tự động sinh lịch các buổi học (`schedule_sessions`). |

#### 6.2. Quản lý Nội dung Đào tạo / Khung buổi học (`3 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 111 | `GET /staff/academic/course-syllabi` | **Giáo vụ** (`course-content.view`) | Giáo vụ (`AcademicCourseContentPage`) | Xem danh sách nội dung các buổi học trong khung đào tạo của một khóa học theo `courseId`. |
| 112 | `POST /staff/academic/courses/:courseId/sessions` | **Giáo vụ** (`course-content.update`) | **Giảng viên** & **Học viên** (nội dung buổi học) | Nút "Tạo buổi mới" thêm một buổi học (`sessionNumber`, `title`, `content`; không gắn BTVN số vì BTVN do Giảng viên tự giao). |
| 113 | `PATCH /staff/academic/courses/:courseId/sessions/:sessionId` | **Giáo vụ** (`course-content.update`) | **Giảng viên** & **Học viên** | Nút "Sửa" cập nhật buổi học (`sessionNumber`, `title`, `content`, có kiểm tra `version`). |

#### 6.3. Quản lý Học viên, Hàng đợi Xếp lớp, Cam kết & Bảo lưu (`7 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 114 | `GET /staff/academic/students` | **Giáo vụ** (`students.view`) | Danh sách Học viên (`AcademicStudentsPage` — tab Học viên) | Lọc theo trạng thái (`ASSIGNED`, `STUDYING`, `ON_HOLD`, `STOPPED`), cơ sở, từ khóa và phân trang. Mỗi lượt ghi danh trả mã lớp (`classCode`), hình thức đăng ký (`kind`) và tên combo (`comboName`). |
| 115 | `GET /staff/academic/placement-queue` | **Giáo vụ** (`class-placement.view`) | Hàng đợi xếp lớp & bảo lưu (`AcademicStudentsPage` & `StaffHeader`) | Xem học viên chờ xếp lớp và yêu cầu bảo lưu chờ duyệt. Mỗi hồ sơ trả khóa học mong muốn (`targetCourseName`) cùng `kind` và `comboName` của lượt ghi danh nguồn. |
| 116 | `PATCH /staff/academic/placement-queue/:queueId/commitment` | **Giáo vụ** (`class-placement.assign`) | Hồ sơ hàng đợi của **Học viên** | Nút "Sửa cam kết" cập nhật trạng thái cam kết đầu ra (`VALID` / `LOST`, có kiểm tra `version`). |
| 117 | `POST /staff/academic/student-requests/:id/status` | **Giáo vụ** (`student-status.manage`) | **Học viên** + **Giảng viên** | Nút "Duyệt bảo lưu" (`decision: 'APPROVE_HOLD'`) xử lý yêu cầu bảo lưu của học viên và đồng bộ trạng thái lớp. |
| 118 | `POST /staff/academic/placement-preview` | **Giáo vụ** (`class-placement.assign`, `classes.transfer_students`) | Giáo vụ (xem trước khi chốt) | Xem trước thông tin xếp lớp / chuyển lớp (`queueId` hoặc `enrollmentId` + `targetClassId`), kèm tính phí học lại nếu cam kết `LOST`. Từ chối chuyển lớp khi đang học. |
| 119 | `POST /staff/academic/placement-confirm` | **Giáo vụ** (`class-placement.assign`) | **Học viên** (xếp vào lớp) + **Giảng viên** (có HV mới) | Xác nhận xếp lớp từ hàng đợi (`Idempotency-Key`), tạo ghi danh và trả trạng thái theo ngày khai giảng của lớp mới. Không thay lớp của học viên đang học. |
| 120 | `POST /staff/academic/class-transfers` | **Giáo vụ** (`classes.transfer_students`) | **Học viên** + **2 Giảng viên (lớp cũ/mới)** | Chỉ cho **Xếp lại lớp** khi `canReassign=true`. Kiểm tra lại ngày khai giảng, lớp hiện tại, phiên bản và chỗ trống trước khi chuyển sang lớp khác cùng khóa và ghi lịch sử. |

**Trạng thái học và quyền xếp lại lớp**

| Trạng thái trên tab Học viên | Quy tắc theo ngày tại Việt Nam | Xếp lại lớp |
| --- | --- | --- |
| Đã xếp (`ASSIGNED`) | Đã ghi danh và chưa đến ngày khai giảng của lớp hiện tại. | Có nếu Giáo vụ có quyền `classes.transfer_students`. |
| Đang học (`STUDYING`) | Từ ngày khai giảng đến hết ngày kết thúc. | Không. |
| Bảo lưu (`ON_HOLD`) | Ghi danh đang bảo lưu. | Không. Dùng luồng quay lại học sau bảo lưu. |
| Ngừng học (`STOPPED`) | Ghi danh đã ngừng học. | Không. |

API #114 tính trạng thái từ từng lượt ghi danh `ENROLLED` trước khi lọc và phân trang. Ghi danh `STUDYING` trong DB tự hiển thị **Đã xếp** trước ngày khai giảng. Khi chưa có ngày kết thúc, học viên tiếp tục ở trạng thái **Đang học** cho tới khi khóa hoàn thành hoặc trạng thái ghi danh thay đổi. Bộ lọc **Tất cả** không gồm khóa đã hoàn thành, đã qua ngày kết thúc hoặc ghi danh đã chuyển lớp.

Mỗi học viên chỉ được giữ một lớp, kể cả lớp chưa khai giảng hoặc chưa duyệt thu. Sale không thể đăng ký thêm khóa lẻ hay combo dù khác lớp hoặc cơ sở. Các API #101, #104–106 và #118–119 kiểm tra lại ghi danh theo học viên, khách hàng và email. Khi sửa hoặc xếp lại, chỉ loại trừ chính ghi danh đang xử lý. Hủy, hoàn tiền, bảo lưu đã duyệt hoặc kết thúc khóa sẽ giải phóng giới hạn này. Việc có điểm Final Test chỉ mở nguyện vọng, không tự kết thúc lớp.

Từ 00:00 ngày khai giảng (`Asia/Ho_Chi_Minh`), #118 và #120 từ chối xếp lại lớp với HTTP 409, kể cả khi đã xem trước hôm trước. Hàng đợi #115 cũng khóa `canPlace` khi học viên đang học ở lớp nguồn. Sale dùng `canChangeClass` từ hồ sơ đăng ký để khóa lựa chọn lớp, backend kiểm tra lại khi lưu qua #106.

Với khóa lẻ (`kind = SINGLE`), cột **Hình thức đăng ký** hiển thị tên khóa học (`courseName`) ở tab Học viên và tên khóa học mong muốn (`targetCourseName`) ở tab Học viên cần xếp lớp. Với combo (`kind = COMBO`), cả hai tab hiển thị tên combo (`comboName`).

---

### Phần 7: Giảng viên (`Teacher`) — Lịch dạy, Kế hoạch dạy, Điểm danh, Bài tập, Điểm số & Theo dõi lớp (`15 APIs`)

#### 7.1. Dashboard, Lớp phụ trách & Lịch giảng dạy (`4 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 121 | `GET /staff/teacher/dashboard` | **Giảng viên** (`teacher.dashboard.view`, `OWN`) | Chính Giảng viên (`TeacherDashboardPage` & `StaffHeader`) | Xem tổng quan công việc trong ngày `today`: các buổi dạy hôm nay và danh sách lớp đang phụ trách. |
| 122 | `GET /staff/teacher/classes` | **Giảng viên** (`teacher.classes.view`, `OWN`) | Các lớp được Giáo vụ phân công | Lấy danh sách lớp giảng viên đang phụ trách (`useClassPicker` trên các trang kế hoạch, điểm danh, bài tập, bảng điểm). |
| 123 | `GET /staff/teacher/schedule` | **Giảng viên** (`teacher.schedule.view`, `OWN`) | Lịch dạy & lớp đang mở (`TeacherSchedulePage`) | Xem lịch giảng dạy theo tháng (`tab=MINE`) hoặc danh sách lớp đang mở chưa có giảng viên (`tab=OPEN`). |
| 124 | `POST /staff/teacher/teaching-requests` | **Giảng viên** (`teacher.schedule.request`) | **Giáo vụ** (hiện ở tab Duyệt lớp) | Nút "Nộp đơn" đăng ký nhận dạy một lớp đang mở (`{ classId }`). |

#### 7.2. Kế hoạch giảng dạy (`1 API`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 125 | `GET /staff/teacher/teaching-plans` | **Giảng viên** (`teaching-plan.view`, `OWN`) | Kế hoạch dạy các buổi của lớp (`TeacherPlansPage`) | Xem danh sách buổi học kèm nội dung giảng dạy chi tiết (lọc theo `classId`, `teachingStatus`, `todayOnly`). |

#### 7.3. Điểm danh buổi học (`2 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 126 | `GET /staff/teacher/attendance/:sessionId` | **Giảng viên** (`attendance.view`, `OWN`) | Danh sách điểm danh 1 buổi học (`TeacherAttendancePage`) | Mở bảng danh sách học viên cần điểm danh của một buổi học. |
| 127 | `POST /staff/teacher/attendance` | **Giảng viên** (`attendance.create/update`, `OWN`) | **Học viên** (Student Portal) & **Admin/Giáo vụ** | Nút "Lưu cập nhật điểm danh" lưu trạng thái điểm danh của cả buổi học. |

#### 7.4. Bài tập & Chấm bài (`4 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 128 | `GET /staff/teacher/assignments` | **Giảng viên** (`assignments.view`, `OWN`) | Danh sách bài tập & tình trạng nộp bài (`TeacherAssignmentsPage` — 2 tab **Bài tập học viên** & **Giao bài**) | Xem danh sách bài tập đã giao ở tab **Giao bài** (`BTVN01`, `BTVN02`... bung xem nội dung giống giao diện Học viên), và danh sách bài nộp/đánh giá từng học viên ở tab **Bài tập học viên**. |
| 129 | `POST /staff/teacher/assignments` | **Giảng viên** (`assignments.create`, `OWN`) | **Học viên** (bắn bài tập tới toàn bộ học viên của lớp trên Student Portal) | Nút "Thêm bài tập" trên tab **Giao bài**: lấy đúng lớp đang chọn ở dropdown, tạo BTVN (số thứ tự + nội dung rich-text) và tự khởi tạo bản ghi giao bài cho tất cả học viên đang học trong lớp đó. |
| 130 | `PUT /staff/teacher/assignments/:assignmentId` | **Giảng viên** (`assignments.update`, `OWN`) | **Học viên** (cập nhật nội dung bài tập hiển thị trên Student Portal) | Nút "Sửa" trên từng thẻ bài tập ở tab **Giao bài**: mở popup chỉnh sửa số thứ tự và nội dung rich-text của bài tập đã giao (có kiểm tra `version`). |
| 131 | `PUT /staff/teacher/assignments/:assignmentId/grades/:enrollmentId` | **Giảng viên** (`assignments.grade`, `OWN`) | **Học viên** (xem kết quả & nhận xét trên Student Portal) | Nút "Lưu" đánh giá bài tập của từng học viên trên tab **Bài tập học viên** (`PASS`/`FAIL`/`COMPLETED`/`MISSING` kèm nhận xét & `version`). |

#### 7.5. Bảng điểm Kiểm tra chính thức (`3 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 132 | `GET /staff/teacher/grades` | **Giảng viên** (`grades.view`, `OWN`) | Bảng điểm lớp phụ trách (`TeacherGradebookPage`) | Xem bảng điểm kiểm tra chính thức theo `classId` và `category=MID\|FINAL` (chi tiết 8 phần TOEIC `p1..p7d`). |
| 133 | `POST /staff/teacher/grades` | **Giảng viên** (`grades.create`, `OWN`) | **Học viên** (Student Portal) & **Giáo vụ** (tự đưa vào hàng đợi `CONTINUE`/`RETAKE` khi nhập `FINAL`) | Nhập điểm kiểm tra giữa kỳ / cuối kỳ mới cho học viên. |
| 134 | `PUT /staff/teacher/grades/:gradeId` | **Giảng viên** (`grades.update`, `OWN`) | **Học viên** & **Giáo vụ** | Nút "Sửa" cập nhật bảng điểm kiểm tra (kèm `partBreakdown`, `version`, `changeReason`). |

#### 7.6. Theo dõi lớp học (`1 API`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 139 | `GET /staff/teacher/class-progress?classId=…` | **Giảng viên** (`teacher.classes.view`, `attendance.view`, `assignments.view`, `grades.view`, `OWN`) | Màn **Theo dõi lớp học** (`TeacherProgressPage`) | Dùng #122 để chọn lớp. Tổng hợp buổi đã học, bài đã giao, sĩ số, cam kết, bài đạt/còn thiếu, điểm danh và điểm giữa/cuối khóa. Cảnh báo khi học viên còn cam kết và thiếu từ 2 bài hoặc nghỉ trên 15% số buổi đã điểm danh. |

---

### Kế toán · [Phase 14](phases/phase-14-accounting.yaml)

| # | API | Vai trò và quyền (phạm vi ALL) | Chức năng |
| :--- | :--- | :--- | :--- |
| 146 | `GET /staff/accounting/overview` | **Kế toán** (`finance.dashboard.view`) | Tổng quan tài chính |
| 147 | `GET /staff/accounting/payments` | **Kế toán** (`finance.payments.view`) | Lịch sử đóng tiền và hoàn tiền |
| 148 | `POST /staff/accounting/payments/{id}/approve` | **Kế toán** (`finance.payments.update`) | Duyệt thu đủ học phí |
| 149 | `POST /staff/accounting/refunds` | **Kế toán** (`finance.refunds.create`) | Kiểm tra lại điều kiện #157, hoàn học phí trước ngày khai giảng và hủy ghi danh |
| 150 | `GET /staff/accounting/expenses` | **Kế toán** (`finance.expenses.view`) | Chi phí và số dư sổ quỹ |
| 151 | `POST /staff/accounting/expenses` | **Kế toán** (`finance.expenses.create`) | Lập phiếu chi |
| 152 | `GET /staff/accounting/payroll/{month}` | **Kế toán** (`finance.payroll.view`) | Bảng lương và danh mục khóa học đang hoạt động |
| 153 | `PUT /staff/accounting/payroll/{month}/rates` | **Kế toán** (`finance.payroll.update`) | Cập nhật định mức và đơn giá theo khóa |
| 154 | `PUT /staff/accounting/payroll/{month}/employees/{id}` | **Kế toán** (`finance.payroll.update`) | Điều chỉnh lương cá nhân |
| 155 | `POST /staff/accounting/payroll/{month}/employees/{id}/pay` | **Kế toán** (`finance.payroll.pay`) | Xác nhận đã chuyển lương |
| 156 | `PUT /staff/accounting/payroll/{month}/lock` | **Kế toán** (`finance.payroll.lock`) | Khóa hoặc mở lại kỳ lương |
| 157 | `GET /staff/accounting/refundable-payments` | **Kế toán** (`finance.payments.view` và `finance.refunds.create`) | Chọn tất cả biên lai đã duyệt còn số dư, không giới hạn kỳ. Khóa lẻ phải chưa khai giảng, combo phải chưa bắt đầu bất kỳ khóa nào trong cùng lần mua. |

- Ghi danh có phí tạo một khoản chờ theo ngày đăng ký. Kế toán duyệt đủ theo số tiền sau ưu đãi trong ghi danh. Chỉ hoàn một phần hoặc toàn bộ trước ngày khai giảng theo giờ Việt Nam. Lần hoàn đầu hủy đúng ghi danh, giải phóng chỗ và loại khỏi lớp của Học viên, danh sách Giảng viên và danh sách đăng ký của Sale. Nếu còn tiền, có thể hoàn tiếp đến trước ngày khai giảng. Chứng từ ghi sổ theo ngày thực hiện tại Việt Nam. Báo cáo Admin #92–93 vẫn là doanh thu ghi danh.
- Giảng viên nhận tổng số buổi từng khóa nhân đơn giá tương ứng và phụ cấp. Mỗi buổi không hủy đến ngày hiện tại được tính một lần nếu hoàn thành hoặc có điểm danh của giảng viên. Giáo vụ nhận lương cứng và phụ cấp theo lớp đã duyệt do mình tạo trong thời gian lớp hoạt động. Sale nhận lương cứng và phần trăm trên tổng phiếu đã duyệt trong tháng, hoàn tiền được báo cáo riêng.
- Kế toán chỉ chọn cơ sở và khóa học đang hoạt động. Vẫn giữ chứng từ, tổng thu chi và công dạy đã phát sinh.
- Đơn giá bắt đầu từ 0, phải nhập giá dương trước khi chi buổi dạy. Tiền lương hạch toán ngân hàng theo ngày xác nhận đã chuyển. Sổ quỹ tính từ các giao dịch đã ghi nhận, số dư ban đầu bằng 0.

## 4. TÓM TẮT SỐ LƯỢNG API & ĐIỂM CẦN LƯU Ý KHI TÍCH HỢP BACKEND

### Học phí sau ưu đãi

- [Phase 04](phases/phase-04-courses-combos.yaml) quản lý ưu đãi, [Phase 05](phases/phase-05-public-website.yaml) công bố giá và [Phase 06](phases/phase-06-sales-crm.yaml) xác nhận ở #104–107. Migration 015 thêm `promotions`, `promotion_courses`, `promotion_combos` và `promotion_usages`.
- Một lần ghi danh áp dụng tối đa một chương trình. Sale chọn ở bước 2 và gửi `selectedPromotionId` cho #104–106. Voucher cần nhập đúng mã. Nếu để trống cả hai, chọn AUTO cá nhân theo ưu tiên cao nhất, cùng ưu tiên chọn mức giảm lớn nhất. Combo cần bật `stackable`. Giảm phần trăm làm tròn nửa lên đến đồng, áp trần và giới hạn bằng giá gốc. Quà tặng giữ nguyên học phí.
- Chỉ áp dụng ưu đãi nhóm khi Sale chọn chương trình hoặc nhập mã nhóm, nhập `groupSize` thực tế cho từng người. Không tự ghép nhóm. Mỗi ghi danh dùng một suất. Bước 3 lọc theo `classIds` của ưu đãi. Backend kiểm tra lại khi xem trước và chốt, không tự thay chương trình được chọn khi hết suất.
- Ngày đăng ký sớm theo giờ Việt Nam. Học tiếp cần có ghi danh ENROLLED khác. Sale xác nhận số người cùng nhóm. Hạn mức cá nhân đối chiếu hồ sơ học viên, khách hàng hoặc email. Xác minh #138 bổ sung liên kết học viên vào lượt dùng còn hiệu lực.
- Gửi lại `expectedPromotionId`, `expectedPromotionVersion`, `expectedFinalPrice` từ #104. Nếu giá hoặc suất thay đổi, tải lại báo giá. Hủy ghi danh chưa đối soát trả suất. Sau khi duyệt phiếu thu, Sale không thể sửa hoặc hủy ghi danh. Khi sửa cùng khách hàng, lớp và gói, số tiền đã chốt không đổi. Muốn đổi các mục này cho đơn có ưu đãi phải hủy và lập lại.
- #33, #92 và #93 dùng `enrollments.agreed_tuition_vnd` đã trừ ưu đãi, không tính lại theo chương trình hiện tại. Doanh thu ghi danh chưa đối soát số tiền đã đóng. Dữ liệu trước migration giữ nguyên.

### Thống kê phân bổ 157 API

| Phân hệ / Nhóm đối tượng | Số API | Ghi chú |
| :--- | :---: | :--- |
| 1. Xác thực & Hồ sơ cá nhân (Dùng chung) | 12 | Hợp nhất `client-web` & `staff-web`, gồm gia hạn phiên |
| 2. Khách vãng lai & Học viên (Public + Test Online) | 25 | 13 Public CMS/Catalog/Schedules/Media + 12 Test Online |
| 3. Học viên (`Student Portal` & Học từ vựng) | 17 | 3 Student Portal + 14 Học từ vựng cá nhân (Vườn Từ) |
| 4. Admin (Tài khoản, CMS, Khóa học & Combo, Bảng quy đổi TOEIC, Đề thi & Media, Báo cáo) | 49 | Đã bỏ Tuyển dụng, Tài liệu, Học phí riêng, Khung thang điểm & Mốc TOEIC |
| 5. Sale (`Sales CRM`) | 14 | Khách hàng, nhận Lead Web, lớp mở, xem trước & đăng ký khóa/combo |
| 6. Giáo vụ (`Academic`) | 13 | Lớp & duyệt GV, khung buổi học, học viên, hàng đợi xếp lớp, cam kết, bảo lưu |
| 7. Giảng viên (`Teacher`) | 15 | Dashboard, lịch & nhận lớp, kế hoạch dạy, điểm danh, bài tập, bảng điểm, theo dõi lớp |
| 8. Kế toán (`Accountant`) | 12 | Tổng quan, thu, hoàn, chi phí, lương và khóa kỳ |
| **Tổng cộng** | **157** | 156 API theo giao diện và 1 API gia hạn phiên |

### Điểm cần lưu ý khi nối Backend thật

1. **Hiện trạng tích hợp của hai portal**
   - Phase 01 dùng HTTP cho cả 12 API xác thực và hồ sơ. Xem [cấu hình backend](../../../backend/docs/SECURITY.md).
   - Sale, Giáo vụ, Giảng viên và Kế toán dùng chung phiên HTTP nhân sự. Cần migration 015 và 016 trước khi dùng API ghi danh và Kế toán của phiên bản này.
   - Quản lý khóa học và combo trên `staff-web` dùng HTTP (#68–73). Danh sách và trang chi tiết trên `client-web` đọc từ #13–14. Nội dung khóa học được lưu ở backend và dùng chung giữa hai portal.
2. **Các màn hình / code cũ chưa mount (đã loại khỏi danh sách API):**
   - `client-web`: `/student/tuition`, `/student/learning-plan`, `/student/schedule`, `/student/profile` chưa gắn vào thanh điều hướng; `CareersPage`, `articles`, `learning-materials` chưa mount trong router.
   - `staff-web`: `tuition`, `JobsPage`, `MaterialsPage` và các trang chi tiết cũ của `Sales`/`Academic`/`Teacher` đã bị gỡ khỏi router/sidebar.
3. **Bước tiếp theo:**
   - Khi tổng hợp OpenAPI 3.1, giữ đủ 157 endpoint từ [14 phase](phases).
