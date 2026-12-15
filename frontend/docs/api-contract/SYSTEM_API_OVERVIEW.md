# TỔNG QUAN CHỨC NĂNG TOÀN BỘ HỆ THỐNG THEO API

- **Base URL:** `/api/v1`
- **Tổng số API đã kiểm kê:** **190 endpoints** (đối chiếu 100% từ [FULLSTACK_MAPPING.md](./FULLSTACK_MAPPING.md) và ma trận phân quyền [FIXED_ROLE_PERMISSION_MATRIX.md](../staff-web/auth/FIXED_ROLE_PERMISSION_MATRIX.md)).
- **Mục tiêu tài liệu:** Cho phép duyệt tổng quan toàn bộ hệ thống theo đúng trục **Từ đối tượng nào → Đến đối tượng nào → Chức năng là gì** mà không phải mở rải rác nhiều tài liệu lẻ.

---

## 1. BẢN ĐỒ CÁC ĐỐI TƯỢNG TRONG HỆ THỐNG (7 ACTORS)

| Đối tượng (Actor) | Portal sử dụng | Phạm vi dữ liệu (`Scope`) | Vai trò cốt lõi trong hệ thống |
| :--- | :--- | :--- | :--- |
| **Khách vãng lai (Guest / Public)** | `client-web` | Công khai / Cookie khách | Xem thông tin trung tâm, khóa học, lịch khai giảng, tin tức, bài viết, luyện Study Zone, thi thử TOEIC Online và gửi yêu cầu tư vấn. |
| **Học viên (Student)** | `client-web` | Chỉ dữ liệu của chính mình (`CLIENT`) | Học tập trên Student Portal: xem lớp/lịch học/tài liệu/điểm danh/điểm số, nộp bài tập, xem học phí & biên lai, gửi yêu cầu học vụ (bảo lưu/chuyển lớp...), thi TOEIC & lưu lịch sử. |
| **Admin (Quản trị hệ thống)** | `staff-web` | Toàn trung tâm (`ALL`) | Quản trị tài khoản nhân sự & role cố định, CMS Website, danh mục khóa học, chính sách học phí, cấu hình thang điểm TOEIC, kho học liệu/Study Zone/đề thi TOEIC, giám sát đào tạo & báo cáo tổng hợp. |
| **Sale (Tư vấn tuyển sinh)** | `staff-web` | Lead/Hồ sơ do mình phụ trách (`OWN`), xem danh mục khóa/lớp (`ALL`) | Quản lý Lead từ website hoặc tự tạo, ghi nhận lịch sử tư vấn, hẹn follow-up, tạo & nộp hồ sơ đăng ký khóa học sang Giáo vụ duyệt. |
| **Giáo vụ (Academic)** | `staff-web` | Toàn trung tâm (`ALL`) | Duyệt hồ sơ đăng ký từ Sale, quản lý hồ sơ học viên, mở/điều phối lớp học & khung giáo trình (Syllabus), xếp lớp hàng tháng, chuyển lớp, duyệt yêu cầu học vụ của Học viên và yêu cầu lịch dạy của Giảng viên. |
| **Giảng viên (Teacher)** | `staff-web` | Chỉ các lớp được phân công (`OWN`) | Xem lớp & lịch giảng dạy, gửi nguyện vọng/đề xuất lịch dạy tới Giáo vụ, soạn kế hoạch buổi dạy, điểm danh, giao & chấm bài tập, nhập điểm kiểm tra, theo dõi tiến độ học viên. |
| **Kế toán (Accountant)** | `staff-web` | Toàn trung tâm (`ALL`) | Quản lý công nợ học phí (từ danh sách ghi danh chưa lập phiếu thu), ghi nhận/xác nhận/hủy giao dịch thu tiền, phát hành biên lai, xử lý yêu cầu hoàn tiền và xem báo cáo tài chính. |

> **Nguyên tắc phân quyền quan trọng:** 5 vai trò nhân sự (`ADMIN`, `SALES`, `ACADEMIC`, `TEACHER`, `ACCOUNTANT`) dùng bộ quyền cố định. `ADMIN` **không** tự động kiêm tác nghiệp của Sale, Giáo vụ, Giảng viên hay Kế toán.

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

    Admin -->|"CMS, Khóa học, Học liệu, Study Zone, Đề TOEIC"| Guest
    Admin -->|"Tài liệu lớp, Đề TOEIC, Thang điểm"| Student
    Admin -->|"Tạo/Khóa/Reset tài khoản nhân sự"| Sale
    Admin -->|"Tạo/Khóa/Reset tài khoản & Danh mục khóa/học phí"| Academic
    Admin -->|"Tạo/Khóa/Reset tài khoản"| Teacher
    Admin -->|"Tạo/Khóa/Reset tài khoản & Chính sách học phí"| Accountant

    Guest -->|"Đăng ký tài khoản"| Student
    Guest -->|"Gửi form yêu cầu tư vấn (Lead)"| Sale

    Sale -->|"Tạo & nộp hồ sơ đăng ký khóa học"| Academic
    Academic -->|"Duyệt đăng ký, xếp lớp, tạo hồ sơ học viên"| Student
    Academic -->|"Mở lớp, giáo trình, phân công dạy & duyệt đổi lịch"| Teacher
    Academic -->|"Ghi danh/chuyển lớp/bảo lưu tác động công nợ"| Accountant

    Teacher -->|"Kế hoạch dạy, điểm danh, giao & chấm bài, nhập điểm"| Student
    Teacher -->|"Gửi nguyện vọng / đề xuất lịch dạy"| Academic

    Student -->|"Nộp bài tập"| Teacher
    Student -->|"Gửi yêu cầu học vụ (bảo lưu, chuyển lớp...)"| Academic

    Accountant -->|"Lập công nợ, thu tiền, xuất biên lai, hoàn tiền"| Student
```

### Ma trận tương tác nhanh giữa các đối tượng

| Từ đối tượng | Đến đối tượng | Luồng nghiệp vụ chính qua API |
| :--- | :--- | :--- |
| **Khách vãng lai** | **Hệ thống / Sale** | Đọc thông tin công khai, luyện Study Zone, thi thử TOEIC; gửi form tư vấn tạo Lead cho **Sale**; đăng ký tài khoản trở thành **Học viên**. |
| **Học viên** | **Giảng viên** | Nộp bài tập về nhà của lớp đang học. |
| **Học viên** | **Giáo vụ** | Gửi yêu cầu hỗ trợ học vụ (bảo lưu, khôi phục, chuyển lớp, học lại...). |
| **Học viên** | **Chính mình** | Xem tổng quan học tập (lịch học, điểm danh, bài tập, điểm số, tài liệu), xem công nợ/biên lai học phí, làm bài Study Zone & thi TOEIC Online. |
| **Admin** | **Khách & Học viên** | Quản lý & xuất bản toàn bộ nội dung công khai (thông tin trung tâm, cơ sở, tin tức, tuyển dụng, vinh danh học viên, khóa học, tài liệu, Study Zone, đề thi TOEIC & thang điểm). |
| **Admin** | **Toàn bộ Nhân sự** | Tạo tài khoản nhân sự, gán role cố định, kích hoạt, khóa/mở khóa, reset mật khẩu, theo dõi audit log. |
| **Admin** | **Sale, Giáo vụ, Kế toán** | Cấu hình danh mục khóa học, chính sách học phí, mốc điểm TOEIC để các phân hệ nghiệp vụ sử dụng làm dữ liệu chuẩn. |
| **Sale** | **Khách hàng / Lead** | Quản lý Lead, kiểm tra trùng lặp, ghi nhận tư vấn, đặt & cập nhật lịch follow-up. |
| **Sale** | **Giáo vụ** | Tạo và nộp hồ sơ đăng ký khóa học để Giáo vụ thẩm định & xếp lớp. |
| **Giáo vụ** | **Sale** | Thẩm định hồ sơ đăng ký (duyệt, yêu cầu bổ sung thông tin, từ chối). |
| **Giáo vụ** | **Học viên** | Tạo/cập nhật hồ sơ học viên, xếp lớp theo tháng, ghi danh vào lớp, chuyển lớp, duyệt yêu cầu học vụ (bảo lưu/chuyển lớp/học lại...). |
| **Giáo vụ** | **Giảng viên** | Mở lớp học, thiết lập khung giáo trình (Syllabus), phân công giảng viên và duyệt yêu cầu lịch dạy của Giảng viên. |
| **Giáo vụ** | **Kế toán** | Các thao tác ghi danh/xếp lớp/chuyển lớp/bảo lưu tạo đầu vào ghi danh chưa lập phiếu thu và cập nhật công nợ liên quan cho Kế toán. |
| **Giảng viên** | **Học viên** | Soạn kế hoạch buổi dạy, điểm danh, giao bài tập, đóng hạn nộp, chấm điểm & nhận xét bài nộp, nhập điểm kiểm tra chính thức. |
| **Giảng viên** | **Giáo vụ** | Gửi hoặc hủy nguyện vọng/đề xuất liên quan tới lịch giảng dạy. |
| **Kế toán** | **Học viên** | Lập khoản công nợ học phí từ ghi danh, ghi nhận & xác nhận thu tiền, phát hành biên lai, xử lý yêu cầu hoàn tiền (hiển thị ngay trên trang học phí của Học viên). |

---

## 3. CHI TIẾT TOÀN BỘ 190 API THEO ĐỐI TƯỢNG & PHÂN HỆ

### Phần 1: Xác thực & Hồ sơ cá nhân — Auth (`10 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `POST /auth/login` | Khách / Học viên / Toàn bộ Nhân sự (`public`) | Hệ thống Auth (cấp phiên cho Học viên hoặc Nhân sự) | Đăng nhập hợp nhất; trả thông tin tài khoản, vai trò, danh sách quyền & portal đích (`CLIENT` hoặc `STAFF`). |
| 2 | `POST /auth/register` | Khách vãng lai (`public`) | Hệ thống Auth → tạo **Học viên** mới | Đăng ký tài khoản học viên mới trên `client-web` và khởi tạo hồ sơ học viên. |
| 3 | `GET /auth/me` | Học viên / Toàn bộ Nhân sự (`Phiên hợp lệ`) | Chính người đang đăng nhập | Lấy thông tin phiên hiện tại, hồ sơ cơ bản, vai trò và quyền hiệu lực. |
| 4 | `POST /auth/logout` | Học viên / Toàn bộ Nhân sự (`public`) | Phiên đăng nhập hiện tại | Đăng xuất và thu hồi phiên (`auth_sessions`). |
| 5 | `GET /auth/me/profile` | Toàn bộ Nhân sự (`STAFF`) | Chính nhân sự đang đăng nhập | Xem hồ sơ nhân sự cá nhân (mã NV, cơ sở, phòng ban, thông tin liên hệ). |
| 6 | `PATCH /auth/me/profile` | Toàn bộ Nhân sự (`STAFF`) | Chính nhân sự + Admin (Audit log) | Nhân sự tự cập nhật thông tin cá nhân được phép và ghi nhật ký kiểm toán. |
| 7 | `POST /auth/change-password` | Học viên / Toàn bộ Nhân sự (`Phiên hợp lệ`) | Tài khoản của chính mình | Đổi mật khẩu khi đang đăng nhập, vô hiệu hóa các phiên cũ và ghi audit log. |
| 8 | `POST /auth/first-login-password` | Nhân sự mới được cấp tài khoản (`public`) | Tài khoản nhân sự mới → kích hoạt phiên `STAFF` | Hoàn tất đổi mật khẩu bắt buộc trong lần đăng nhập đầu tiên sau khi được Admin cấp tài khoản. |
| 9 | `POST /auth/forgot-password` | Khách / Học viên (`public`) | Chính người yêu cầu | Gửi yêu cầu quên mật khẩu và tạo phiên/token khôi phục mật khẩu. |
| 10 | `POST /auth/reset-password` | Khách / Học viên (`public`) | Tài khoản tương ứng | Đặt lại mật khẩu mới bằng token khôi phục và ghi audit log. |

---

### Phần 2: Khách vãng lai & Học viên — Website công khai, Study Zone & Thi TOEIC (`28 APIs`)

#### 2.1. Website công khai & Đăng ký tư vấn (`13 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 11 | `GET /public/center-info` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy thông tin chung của trung tâm (tên thương hiệu, hotline, email, mạng xã hội...). |
| 12 | `GET /public/branches` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy danh sách các cơ sở/chi nhánh đang hoạt động (hỗ trợ query `scope`). |
| 13 | `GET /public/courses` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin Courses) | Lấy danh sách khóa học đã xuất bản (hỗ trợ lọc `featured`). |
| 14 | `GET /public/courses/:slug` | Khách / Học viên (`public`) | Website công khai | Xem chi tiết một khóa học theo `slug`. |
| 15 | `GET /public/schedules` | Khách / Học viên (`public`) | Website công khai (nguồn từ Giáo vụ mở lớp) | Xem lịch khai giảng công khai (lọc theo `branchId`, `month`, `year`, `courseId`). |
| 16 | `GET /public/achievements` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy danh sách học viên điểm cao / vinh danh đã được đồng ý công khai (consent hợp lệ). |
| 17 | `GET /public/news` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy danh sách tin tức & thông báo đã xuất bản. |
| 18 | `GET /public/news/:id` | Khách / Học viên (`public`) | Website công khai | Xem chi tiết một bài tin tức. |
| 19 | `GET /public/careers` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin CMS) | Lấy danh sách tin tuyển dụng đang mở. |
| 20 | `GET /public/careers/:id` | Khách / Học viên (`public`) | Website công khai | Xem chi tiết một tin tuyển dụng. |
| 21 | `GET /public/articles` | Khách / Học viên (`public`) | Website công khai (nguồn từ Admin Learning) | Lấy danh sách bài viết / tài liệu học tập công khai (lọc `category`, `categories`, `featured`, `limit`). |
| 22 | `GET /public/articles/:slug` | Khách / Học viên (`public`) | Website công khai | Xem chi tiết một bài viết / tài liệu học tập theo `slug`. |
| 23 | `POST /public/consultations` | Khách vãng lai / Học viên (`public`) | **Sale** (tạo bản ghi `leads` mới) | Gửi form đăng ký tư vấn khóa học/lớp học từ website để đẩy thẳng vào danh sách Lead của Sale. |

#### 2.2. Study Zone — Tự luyện kiến thức (`3 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 24 | `GET /public/study-zone/topics` | Khách / Học viên (`public`) | Người học (nguồn từ Admin Learning) | Lấy danh sách chủ đề & tiểu mục luyện tập Study Zone (lọc theo `category`). |
| 25 | `GET /public/study-zone/exercises/:id` | Khách / Học viên (`public`) | Người học | Lấy đề bài & danh sách câu hỏi của một bài luyện tập Study Zone. |
| 26 | `POST /public/study-zone/exercises/:id/submit` | Học viên / Người dùng đã đăng nhập (`Phiên hợp lệ`) | Chính người học (lưu `study_zone_attempts`) | Nộp đáp án bài tập Study Zone để chấm điểm tự động và lưu kết quả luyện tập. |

#### 2.3. Test Online TOEIC & Lịch sử thi (`12 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 27 | `GET /public/tests` | Khách / Học viên (`public`) | Người thi (nguồn từ Admin Test Authoring) | Lấy danh sách các đề thi TOEIC Online đã xuất bản. |
| 28 | `GET /public/tests/:slug` | Khách / Học viên (`public`) | Người thi | Xem thông tin đề thi TOEIC theo `slug` (các Part, cấu trúc đề). |
| 29 | `GET /public/tests/id/:id` | Học viên / Khách có cookie phiên thi | Người thi | Lấy chi tiết phiên bản đề thi theo `id` (phục vụ tải lại đề của lượt thi/lịch sử). |
| 30 | `GET /public/test-attempts/in-progress` | Học viên / Khách có cookie phiên thi | Chính người thi | Kiểm tra xem có lượt thi đang làm dở cho `testSlug` hay không để tiếp tục làm bài. |
| 31 | `POST /public/test-attempts/start` | Học viên / Khách có cookie phiên thi | Hệ thống thi → Chính người thi | Bắt đầu một lượt thi TOEIC mới (full test hoặc luyện theo từng Part). |
| 32 | `GET /public/test-attempts/:id` | Học viên / Khách (đúng chủ sở hữu) | Chính người thi | Lấy trạng thái và các câu trả lời đã lưu của một lượt thi. |
| 33 | `PATCH /public/test-attempts/:id/progress` | Học viên / Khách (đúng chủ sở hữu) | Hệ thống thi (lưu tiến độ tự động) | Lưu nháp đáp án, thời gian còn lại trong quá trình làm bài thi. |
| 34 | `POST /public/test-attempts/:id/submit` | Học viên / Khách (đúng chủ sở hữu) | Hệ thống chấm điểm → Chính người thi & Admin (báo cáo) | Nộp bài thi TOEIC; server chấm điểm bằng đáp án chuẩn và quy đổi thang điểm TOEIC (Listening/Reading). |
| 35 | `POST /public/test-attempts/:id/discard` | Học viên / Khách (đúng chủ sở hữu) | Lượt thi hiện tại | Hủy bỏ lượt thi đang làm dở. |
| 36 | `GET /public/test-attempts/:id/result` | Học viên / Khách (đúng chủ sở hữu) | Chính người thi | Xem kết quả chi tiết sau khi nộp bài (tổng điểm, điểm từng phần, thống kê đúng/sai). |
| 37 | `GET /public/test-history` | Học viên / Khách (đúng chủ sở hữu) | Chính người thi | Xem danh sách lịch sử các lượt thi (lọc theo `keyword`, `testSlug`, `status`, `fromDate`, `toDate`, `sortOrder`). |
| 38 | `GET /public/test-history/:id` | Học viên / Khách (đúng chủ sở hữu) | Chính người thi | Xem chi tiết đáp án, lời giải và bài làm của một lượt thi trong lịch sử. |

---

### Phần 3: Học viên — Cổng Học viên (`Student Portal` — `4 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 39 | `GET /students/me/portal-overview` | **Học viên** (`CLIENT`) | Chính Học viên (tổng hợp dữ liệu từ **Giáo vụ**, **Giảng viên**, **Admin**) | Lấy toàn bộ dữ liệu cổng học viên: lớp đang học, lịch học, giáo trình/kế hoạch buổi học, tài liệu lớp, điểm danh, bài tập, bảng điểm và yêu cầu học vụ đã gửi. |
| 40 | `GET /students/me/tuition-overview` | **Học viên** (`CLIENT`) | Chính Học viên (dữ liệu từ **Kế toán**) | Xem tình hình học phí cá nhân: khoản công nợ, lịch sử giao dịch đã đóng và biên lai thu tiền. |
| 41 | `POST /assignments/:id/submissions` | **Học viên** (`CLIENT`) | **Giảng viên** (bài nộp chờ chấm) | Nộp bài tập về nhà được Giảng viên giao trong lớp đang theo học. |
| 42 | `POST /support-requests` | **Học viên** (`CLIENT`) | **Giáo vụ** (tạo yêu cầu học vụ) | Gửi yêu cầu học vụ/hỗ trợ (xin bảo lưu, chuyển lớp, khôi phục học tập, học lại...) để Giáo vụ tiếp nhận và xử lý. |

---

### Phần 4: Admin — Quản trị Hệ thống, Nhân sự, CMS, Khóa học, Học liệu & TOEIC (`72 APIs`)

> Ghi chú: Trong phần này có **5 API tra cứu (`lookup`) và danh sách lớp** dùng chung cho nhiều vai trò (`Sale`, `Giáo vụ`, `Kế toán`, `Giảng viên`) đọc danh mục chuẩn do Admin/Giáo vụ quản lý — đều được ghi rõ ở cột **Từ đối tượng**.

#### 4.1. Quản trị tài khoản nhân sự, Role cố định & Tra cứu nhân sự (`11 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 43 | `GET /staff/roles` | **Admin** (`roles.view`) | Admin (chỉ đọc) | Xem ma trận các vai trò cố định (`ADMIN`, `SALES`, `ACADEMIC`, `TEACHER`, `ACCOUNTANT`) và bộ quyền đi kèm. |
| 44 | `GET /staff/users` | **Admin** (`accounts.view`) | Danh sách toàn bộ tài khoản (Nhân sự & Học viên) | Tra cứu danh sách tài khoản, trạng thái, vai trò, cơ sở và phòng ban. |
| 45 | `GET /staff/users/audit-logs` | **Admin** (`accounts.view`) | Admin (giám sát bảo mật) | Xem nhật ký kiểm toán mọi thay đổi về tài khoản, khóa/mở khóa, đổi/reset mật khẩu. |
| 46 | `GET /staff/users/lookup/sales` | **Sale** (`sales.leads.view`) | Dữ liệu nhân sự Sale | Lấy danh sách gọn nhân sự Sale (mã NV, họ tên, cơ sở) để gán/lọc phụ trách Lead. |
| 47 | `GET /staff/users/lookup/teachers` | **Giáo vụ** (`classes.view`) | Dữ liệu nhân sự Giảng viên | Lấy danh sách gọn Giảng viên để Giáo vụ chọn khi phân công đứng lớp. |
| 48 | `POST /staff/users` | **Admin** (`accounts.create`) | **Sale / Giáo vụ / Giảng viên / Kế toán / Admin mới** | Tạo tài khoản nhân sự mới theo Role cố định, cấp thông tin kích hoạt / mật khẩu tạm lần đầu và ghi audit log. |
| 49 | `PATCH /staff/users/:id` | **Admin** (`accounts.update`) | Tài khoản nhân sự mục tiêu | Cập nhật hồ sơ nhân sự (phòng ban, cơ sở, thông tin liên hệ, trạng thái) và ghi audit log. |
| 50 | `POST /staff/users/:id/activate` | **Admin** (`accounts.update`) | Tài khoản nhân sự mục tiêu | Kích hoạt tài khoản hoặc gửi lại lời mời kích hoạt phiên đăng nhập đầu tiên. |
| 51 | `POST /staff/users/:id/lock` | **Admin** (`accounts.lock`) | Tài khoản mục tiêu (thu hồi phiên ngay) | Khóa tài khoản, hủy các phiên đăng nhập đang hoạt động và ghi audit log. |
| 52 | `POST /staff/users/:id/unlock` | **Admin** (`accounts.lock`) | Tài khoản mục tiêu | Mở khóa tài khoản để người dùng đăng nhập lại và ghi audit log. |
| 53 | `POST /staff/users/:id/password-reset` | **Admin** (`accounts.reset_password`) | Tài khoản nhân sự mục tiêu | Cưỡng bức đặt lại mật khẩu / cấp mật khẩu tạm thời, hủy phiên cũ và ghi audit log. |

#### 4.2. Quản trị nội dung Website — Content CMS (`15 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 54 | `GET /staff/cms/branches` | **Admin** (`branches.view`) | Admin CMS | Xem danh sách quản trị tất cả cơ sở/chi nhánh. |
| 55 | `POST /staff/cms/branches` | **Admin** (`branches.create`) | **Khách / Học viên** (Website) & toàn hệ thống | Tạo cơ sở đào tạo mới. |
| 56 | `PUT /staff/cms/branches/:id` | **Admin** (`branches.update`) | **Khách / Học viên** & toàn hệ thống | Cập nhật địa chỉ, thông tin liên hệ và trạng thái cơ sở. |
| 57 | `GET /staff/cms/center-info` | **Admin** (`center_info.view`) | Admin CMS | Xem cấu hình thông tin chung của trung tâm. |
| 58 | `PUT /staff/cms/center-info` | **Admin** (`center_info.update`) | **Khách / Học viên** (Website công khai) | Cập nhật thông tin thương hiệu, hotline, địa chỉ, link mạng xã hội hiển thị trên `client-web`. |
| 59 | `GET /staff/cms/news` | **Admin** (`news.view`) | Admin CMS | Xem danh sách toàn bộ bài tin tức (nháp, đã đăng, ẩn). |
| 60 | `POST /staff/cms/news` | **Admin** (`news.create`) | **Khách / Học viên** (khi xuất bản) | Tạo bài viết tin tức/thông báo mới. |
| 61 | `PUT /staff/cms/news/:id` | **Admin** (`news.update`) | **Khách / Học viên** (Website) | Chỉnh sửa nội dung hoặc trạng thái hiển thị bài tin tức. |
| 62 | `GET /staff/cms/jobs` | **Admin** (`jobs.view`) | Admin CMS | Xem danh sách tin tuyển dụng. |
| 63 | `POST /staff/cms/jobs` | **Admin** (`jobs.create`) | **Khách vãng lai** (trang Tuyển dụng) | Tạo tin tuyển dụng mới. |
| 64 | `PUT /staff/cms/jobs/:id` | **Admin** (`jobs.update`) | **Khách vãng lai** (trang Tuyển dụng) | Chỉnh sửa hoặc đóng/mở tin tuyển dụng. |
| 65 | `GET /staff/cms/achievements` | **Admin** (`achievements.view`) | Admin CMS | Xem danh sách hồ sơ thành tích/vinh danh học viên. |
| 66 | `POST /staff/cms/achievements` | **Admin** (`achievements.create`) | **Khách / Học viên** (khi có consent & xuất bản) | Thêm hồ sơ thành tích điểm cao TOEIC của học viên. |
| 67 | `PUT /staff/cms/achievements/:id` | **Admin** (`achievements.update`) | **Khách / Học viên** (Website) | Cập nhật hồ sơ thành tích và trạng thái đồng ý công khai (consent) kèm log sự kiện consent. |
| 68 | `POST /staff/cms/achievements/:id/revoke-consent` | **Admin** (`achievements.publish`) | **Học viên** & **Website công khai** | Thu hồi quyền công khai (revoke consent) của một hồ sơ vinh danh để gỡ khỏi website và lưu lịch sử consent. |

#### 4.3. Quản trị Danh mục Khóa học & Chính sách Học phí (`10 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 69 | `GET /staff/courses` | **Admin** (`courses.view`) | Admin | Xem danh sách quản trị đầy đủ các khóa học. |
| 70 | `GET /staff/courses/lookup` | **Admin / Sale / Giáo vụ / Kế toán** (`courses.view`, `sales.courses.view`, `classes.view`, `students.view`, `class-placement.view`, `course-content.view`, `finance.receivables.view`, `finance.reports.view`, `materials.create/update`) | Nội bộ liên phân hệ | Tra cứu danh mục khóa học gọn để gắn vào lớp học, Lead, đăng ký, giáo trình, tài liệu, công nợ & báo cáo. |
| 71 | `POST /staff/courses` | **Admin** (`courses.create`) | **Website / Sale / Giáo vụ / Kế toán** | Tạo khóa học mới (liên kết mục tiêu mốc điểm TOEIC). |
| 72 | `PUT /staff/courses/:id` | **Admin** (`courses.update`) | **Website / Sale / Giáo vụ / Kế toán** | Cập nhật thông tin, lộ trình, đầu ra khóa học. |
| 73 | `PATCH /staff/courses/:id/status` | **Admin** (`courses.publish`) | **Khách / Học viên** (Website) & nội bộ | Xuất bản, tạm dừng hoặc lưu trữ khóa học. |
| 74 | `GET /staff/tuition-policies` | **Admin** (`tuition.view`) | Admin | Xem toàn bộ chính sách học phí và lịch sử điều chỉnh học phí. |
| 75 | `GET /staff/tuition-policies/lookup` | **Admin / Sale / Kế toán** (`tuition.view`, `sales.courses.view`, `finance.receivables.view`) | **Sale** (tư vấn & lập đăng ký) & **Kế toán** (lập công nợ) | Tra cứu mức học phí đang có hiệu lực của từng khóa học. |
| 76 | `POST /staff/tuition-policies` | **Admin** (`tuition.create`) | **Sale & Kế toán** | Tạo chính sách học phí mới cho khóa học và lưu lịch sử. |
| 77 | `PUT /staff/tuition-policies/:id` | **Admin** (`tuition.update`) | **Sale & Kế toán** | Điều chỉnh mức học phí/chính sách ưu đãi và lưu lịch sử thay đổi. |
| 78 | `PATCH /staff/tuition-policies/:id/status` | **Admin** (`tuition.update`) | **Sale & Kế toán** | Kích hoạt hoặc ngưng áp dụng một chính sách học phí. |

#### 4.4. Cấu hình Thang điểm, Bảng quy đổi & Mốc TOEIC (`10 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 79 | `GET /staff/config/toeic/scales` | **Admin** (`toeic_config.view`) | Admin | Xem danh sách các phiên bản thang điểm TOEIC. |
| 80 | `POST /staff/config/toeic/scales` | **Admin** (`toeic_config.create`) | Hệ thống chấm thi & đào tạo | Tạo phiên bản nháp thang điểm TOEIC mới. |
| 81 | `POST /staff/config/toeic/scales/:id/activate` | **Admin** (`toeic_config.activate`) | **Test Online / Giảng viên / Sale** | Kích hoạt phiên bản thang điểm TOEIC áp dụng chính thức. |
| 82 | `GET /staff/config/toeic/conversions` | **Admin** (`toeic_config.view`) | Admin | Xem các phiên bản bảng quy đổi số câu đúng → điểm TOEIC (Listening/Reading). |
| 83 | `POST /staff/config/toeic/conversions` | **Admin** (`toeic_config.create`) | Hệ thống chấm thi TOEIC | Đăng ký phiên bản bảng quy đổi điểm TOEIC đã kiểm chứng. |
| 84 | `POST /staff/config/toeic/conversions/:id/activate` | **Admin** (`toeic_config.activate`) | **Test Online** (chấm điểm cho Khách & Học viên) | Kích hoạt bảng quy đổi điểm TOEIC hiệu lực. |
| 85 | `GET /staff/config/toeic/milestones` | **Admin** (`toeic_config.view`) | Admin | Xem danh sách các mốc điểm mục tiêu TOEIC gắn với khóa học (VD: 350+, 450+, 650+...). |
| 86 | `POST /staff/config/toeic/milestones` | **Admin** (`toeic_config.create`) | **Khóa học / Sale / Giảng viên** | Tạo mốc điểm TOEIC mới và đồng bộ sang danh mục khóa học. |
| 87 | `PUT /staff/config/toeic/milestones/:id` | **Admin** (`toeic_config.update`) | **Khóa học / Sale / Giảng viên** | Cập nhật mốc điểm TOEIC và lưu lịch sử thay đổi mốc. |
| 88 | `GET /staff/config/toeic/lookup` | **Admin / Sale / Giảng viên** (`toeic_config.view`, `sales.courses.view`, `sales.registrations.view`, `grades.view`, `tests.view`) | Nội bộ liên phân hệ | Tra cứu nhanh thang điểm & mốc TOEIC đang hiệu lực để tư vấn, chấm điểm hoặc soạn đề. |

#### 4.5. Quản trị Tài liệu học tập & Study Zone (`12 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 89 | `GET /staff/learning/materials` | **Admin** (`materials.view`) | Admin | Xem danh sách toàn bộ tài liệu học tập (bài viết công khai & tài liệu nội bộ theo lớp/khóa). |
| 90 | `POST /staff/learning/materials` | **Admin** (`materials.create`) | **Khách** (Public Articles) & **Học viên** (Student Portal) | Tạo tài liệu học tập mới (gắn với bài viết công khai hoặc khóa/lớp cụ thể). |
| 91 | `PUT /staff/learning/materials/:id` | **Admin** (`materials.update`) | **Khách** & **Học viên** | Cập nhật nội dung, phạm vi hiển thị hoặc xuất bản tài liệu học tập. |
| 92 | `GET /staff/learning/study-zone/categories` | **Admin** (`study_zone.view`) | Admin | Xem cấu hình danh mục Study Zone (Ngữ pháp, Từ vựng, Kỹ năng...). |
| 93 | `PUT /staff/learning/study-zone/categories/:slug` | **Admin** (`study_zone.update`) | **Khách / Học viên** (Study Zone) | Cập nhật metadata hiển thị cho một danh mục Study Zone. |
| 94 | `GET /staff/learning/study-zone/topics` | **Admin** (`study_zone.view`) | Admin | Xem danh sách toàn bộ chủ đề Study Zone. |
| 95 | `POST /staff/learning/study-zone/topics` | **Admin** (`study_zone.create`) | **Khách / Học viên** (Study Zone) | Tạo chủ đề luyện tập Study Zone mới. |
| 96 | `PUT /staff/learning/study-zone/topics/:id` | **Admin** (`study_zone.update`) | **Khách / Học viên** (Study Zone) | Cập nhật nội dung/trạng thái chủ đề Study Zone. |
| 97 | `GET /staff/learning/study-zone/exercises` | **Admin** (`study_zone.view`) | Admin | Xem danh sách toàn bộ bài tập Study Zone (kèm đáp án). |
| 98 | `GET /staff/learning/study-zone/exercises/:id` | **Admin** (`study_zone.view`) | Admin | Xem chi tiết câu hỏi & bộ đáp án của một bài tập Study Zone. |
| 99 | `POST /staff/learning/study-zone/exercises` | **Admin** (`study_zone.create`) | **Khách / Học viên** (Study Zone) | Tạo bài tập Study Zone mới cùng câu hỏi và đáp án chuẩn. |
| 100 | `PUT /staff/learning/study-zone/exercises/:id` | **Admin** (`study_zone.update`) | **Khách / Học viên** (Study Zone) | Chỉnh sửa câu hỏi, đáp án chuẩn hoặc trạng thái xuất bản bài tập Study Zone. |

#### 4.6. Soạn thảo & Xuất bản Đề thi TOEIC Online (`9 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 101 | `GET /staff/learning/tests` | **Admin** (`tests.view`) | Admin | Xem danh sách toàn bộ đề thi TOEIC trong kho biên tập (nháp, đang xuất bản, ẩn). |
| 102 | `GET /staff/learning/tests/:id` | **Admin** (`tests.view`) | Admin | Xem chi tiết cấu trúc 7 Part, câu hỏi, đáp án và phiên bản của một đề thi TOEIC. |
| 103 | `POST /staff/learning/tests` | **Admin** (`tests.create`) | Kho đề thi Admin | Tạo bản nháp đề thi TOEIC mới. |
| 104 | `PUT /staff/learning/tests/:id` | **Admin** (`tests.update`) | Kho đề thi Admin | Lưu nội dung biên tập đề thi (câu hỏi, nhóm câu hỏi, audio, hình ảnh, đáp án). |
| 105 | `POST /staff/learning/tests/:id/clone` | **Admin** (`tests.create`) | Kho đề thi Admin | Nhân bản một đề thi có sẵn thành bản nháp mới để biên tập nhanh. |
| 106 | `POST /staff/learning/tests/:id/working-draft` | **Admin** (`tests.update`) | Kho đề thi Admin | Tạo bản nháp chỉnh sửa (working draft) từ đề đã xuất bản mà không làm gián đoạn người đang thi. |
| 107 | `DELETE /staff/learning/tests/:id/working-draft` | **Admin** (`tests.update`) | Kho đề thi Admin | Hủy bỏ bản nháp chỉnh sửa đang mở của đề thi. |
| 108 | `POST /staff/learning/tests/:id/publish` | **Admin** (`tests.publish`) | **Khách / Học viên** (Test Online) | Kiểm định & xuất bản phiên bản đề thi bất biến (`test_versions`) lên hệ thống thi TOEIC Online. |
| 109 | `PATCH /staff/learning/tests/:id/status` | **Admin** (`tests.publish`) | **Khách / Học viên** (Test Online) | Chuyển trạng thái xuất bản / tạm ẩn / lưu trữ của đề thi trên hệ thống thi online. |

#### 4.7. Giám sát Đào tạo, Dashboard & Báo cáo Tổng hợp Admin (`5 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 110 | `GET /staff/training/classes` | **Admin** (`training.view`) | Admin (giám sát dữ liệu từ **Giáo vụ** & **Giảng viên**) | Xem giám sát thực tế các lớp đang đào tạo (sĩ số, tiến độ buổi học, điểm danh, nộp bài). |
| 111 | `GET /staff/training/public-schedules` | **Admin** (`training.view`) | Admin (giám sát lịch khai giảng) | Xem danh sách lịch khai giảng công khai đang mở tuyển sinh. |
| 112 | `GET /staff/training/center-classes` | **Admin / Sale** (`training.view`, `sales.classes.view`, `materials.create/update`) | **Admin** & **Sale** (xem lớp để tư vấn/gắn tài liệu) | Lấy danh sách các lớp đào tạo toàn trung tâm kèm sĩ số/chỗ trống. |
| 113 | `GET /staff/dashboard/overview` | **Admin** (`dashboard.view`) | Admin (tổng hợp từ **Giáo vụ**, **Sale**, **Kế toán**) | Xem bảng điều khiển tổng quan toàn trung tâm theo `period` (học viên, lớp, đăng ký, doanh thu, công nợ, hoàn tiền). |
| 114 | `GET /staff/reports/summary` | **Admin** (`reports.view`) | Admin (tổng hợp toàn hệ thống) | Xem báo cáo thống kê tổng hợp theo `branchId`, `period` (tài chính, đào tạo, chuyên cần, lượt thi Test Online). |

---

### Phần 5: Sale — Tư vấn Tuyển sinh & Đăng ký Khóa học (`Sales CRM` — `16 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 115 | `GET /staff/sales/dashboard` | **Sale** (`sales.dashboard.view`, `OWN`) | Chính nhân sự Sale | Xem thống kê hiệu suất bán hàng theo `period` (Lead mới, tư vấn, lịch hẹn follow-up, tỉ lệ chuyển đổi đăng ký). |
| 116 | `GET /staff/sales/leads` | **Sale** (`sales.leads.view`, `OWN`) | Danh sách Lead (từ Website & Sale tự tạo) | Xem danh sách khách hàng tiềm năng (Lead) do mình phụ trách. |
| 117 | `POST /staff/sales/leads` | **Sale** (`sales.leads.create`) | Hệ thống CRM (tạo Lead mới) | Tạo hồ sơ Lead mới thủ công (có kiểm tra cảnh báo trùng SĐT/email). |
| 118 | `GET /staff/sales/leads/duplicates` | **Sale** (`sales.leads.create/update`) | Sale (kiểm tra trước khi lưu) | Kiểm tra trùng lặp Lead theo `phone`, `email`, `excludeLeadId`. |
| 119 | `GET /staff/sales/leads/:id` | **Sale** (`sales.leads.view`, `OWN`) | Chi tiết 1 Lead | Xem hồ sơ chi tiết Lead kèm lịch sử tư vấn, lịch follow-up, lịch sử chuyển trạng thái và các đăng ký liên quan. |
| 120 | `PATCH /staff/sales/leads/:id` | **Sale** (`sales.leads.update`, `OWN`) | Hồ sơ Lead | Cập nhật thông tin liên hệ, nhu cầu học và người phụ trách/ghi chú của Lead. |
| 121 | `POST /staff/sales/leads/:id/status` | **Sale** (`sales.leads.update`, `OWN`) | Hồ sơ Lead | Chuyển trạng thái chăm sóc Lead (Mới, Đang tư vấn, Tiềm năng, Đã đăng ký, Mất/Hủy...) và lưu lịch sử trạng thái. |
| 122 | `POST /staff/sales/leads/:id/course-interest` | **Sale** (`sales.leads.update`, `OWN`) | Hồ sơ Lead | Gắn khóa học / lớp học mà khách hàng đang quan tâm và ghi nhận mốc tư vấn tương ứng. |
| 123 | `POST /staff/sales/consultations` | **Sale** (`sales.consultations.create`) | Hồ sơ Lead (bất biến) | Ghi nhận một phiên tư vấn mới (kênh liên hệ, nội dung trao đổi, khóa đề xuất); không cho ghi đè lịch sử cũ. |
| 124 | `POST /staff/sales/follow-ups` | **Sale** (`sales.followups.create`) | Lịch nhắc việc của Sale | Tạo lịch hẹn chăm sóc lại (follow-up) cho Lead. |
| 125 | `PATCH /staff/sales/follow-ups/:id/status` | **Sale** (`sales.followups.update`, `OWN`) | Lịch nhắc việc của Sale | Cập nhật trạng thái hoàn thành / dời lịch / hủy một lịch follow-up. |
| 126 | `GET /staff/sales/registrations` | **Sale** (`sales.registrations.view`, `OWN`) | Danh sách hồ sơ đăng ký | Xem danh sách hồ sơ đăng ký khóa học do mình lập. |
| 127 | `POST /staff/sales/registrations` | **Sale** (`sales.registrations.create`) | Lead → Hồ sơ đăng ký (chụp snapshot học phí & mục tiêu TOEIC) | Tạo hồ sơ đăng ký khóa học từ Lead, tự động đóng băng thông tin khóa/học phí/mốc điểm tại thời điểm đăng ký. |
| 128 | `GET /staff/sales/registrations/:id` | **Sale** (`sales.registrations.view`, `OWN`) | Chi tiết hồ sơ đăng ký | Xem chi tiết hồ sơ đăng ký kèm thông tin Lead, tư vấn và lịch sử xét duyệt. |
| 129 | `PUT /staff/sales/registrations/:id` | **Sale** (`sales.registrations.update`, `OWN`) | Hồ sơ đăng ký (khi còn sửa được) | Cập nhật thông tin khóa học/lớp mong muốn/ghi chú của hồ sơ đăng ký trước khi chốt. |
| 130 | `POST /staff/sales/registrations/:id/status` | **Sale** (`sales.registrations.update`) hoặc **Giáo vụ** (`sales.registrations.review`) | **Sale ↔ Giáo vụ** | Sale nộp hồ sơ (`Submitted`) sang Giáo vụ (kiểm tra sức chứa lớp), hoặc Giáo vụ chuyển trạng thái thẩm định (`Reviewing`, `NeedAdditionalInfo`, `Approved`, `Rejected`). |

---

### Phần 6: Giáo vụ (`Academic`) — Lớp học, Giáo trình, Học viên, Xếp lớp & Yêu cầu (`25 APIs`)

#### 6.1. Dashboard & Quản lý Lớp học (`5 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 131 | `GET /staff/academic/dashboard` | **Giáo vụ** (`academic.dashboard.view`) | Giáo vụ | Xem bảng điều khiển học vụ theo ngày `today`: lớp đang chạy, hàng đợi xếp lớp, yêu cầu học viên & yêu cầu lịch dạy của Giảng viên. |
| 132 | `GET /staff/academic/classes` | **Giáo vụ** (`classes.view`) | Danh sách lớp học | Xem danh sách toàn bộ lớp học kèm thông tin khóa học và sĩ số thực tế. |
| 133 | `GET /staff/academic/classes/:id` | **Giáo vụ** (`classes.view`) | Chi tiết lớp học | Xem chi tiết lớp: danh sách học viên, lịch sử chuyển lớp, yêu cầu giảng dạy liên quan. |
| 134 | `POST /staff/academic/classes` | **Giáo vụ** (`classes.create`) | **Giảng viên** (phân công dạy) & **Website/Sale** (lịch khai giảng) | Mở lớp học mới, phân công Giảng viên và tự động sinh các buổi học (`schedule_sessions`) theo giáo trình hiệu lực. |
| 135 | `PUT /staff/academic/classes/:id` | **Giáo vụ** (`classes.update`) | **Giảng viên**, **Học viên** & **Website** | Cập nhật thông tin lớp, lịch học, phòng học, sức chứa hoặc đổi Giảng viên phụ trách. |

#### 6.2. Khung chương trình / Giáo trình khóa học — Syllabus (`4 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 136 | `GET /staff/academic/course-syllabi` | **Giáo vụ** (`course-content.view`) | Giáo vụ | Xem các phiên bản khung chương trình đào tạo (Syllabus) của từng khóa học. |
| 137 | `POST /staff/academic/course-syllabi` | **Giáo vụ** (`course-content.update`) | Khung đào tạo khóa học | Tạo phiên bản Syllabus mới cho một khóa học. |
| 138 | `PUT /staff/academic/course-syllabi/:id/sessions` | **Giáo vụ** (`course-content.update`) | **Giảng viên** & **Học viên** (nội dung từng buổi) | Biên tập danh sách nội dung chuẩn cho từng buổi học trong phiên bản Syllabus. |
| 139 | `POST /staff/academic/course-syllabi/:id/activate` | **Giáo vụ** (`course-content.update`) | Các lớp mở mới theo khóa | Kích hoạt phiên bản Syllabus làm khung chương trình chính thức của khóa học. |

#### 6.3. Quản lý Học viên, Thẩm định Đăng ký, Xếp lớp & Chuyển lớp (`11 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 140 | `GET /staff/academic/students` | **Giáo vụ** (`students.view`) | Danh sách Học viên | Xem danh sách toàn bộ học viên cùng trạng thái học tập. |
| 141 | `GET /staff/academic/students/:id` | **Giáo vụ** (`students.view`) | Hồ sơ 1 Học viên | Xem hồ sơ chi tiết học viên: tài khoản, lớp đã/đang học, lịch sử chuyển lớp, bảng điểm và yêu cầu học vụ. |
| 142 | `POST /staff/academic/students` | **Giáo vụ** (`students.create`) | Tạo hồ sơ **Học viên** mới | Tạo hồ sơ học viên trực tiếp từ cổng Giáo vụ. |
| 143 | `PUT /staff/academic/students/:id` | **Giáo vụ** (`students.update`) | Hồ sơ **Học viên** | Cập nhật thông tin hồ sơ học viên. |
| 144 | `PATCH /staff/academic/students/:id/status` | **Giáo vụ** (`students.update`) | **Học viên** & sĩ số lớp | Cập nhật trạng thái học tập của học viên (Đang học, Bảo lưu, Tạm ngưng, Hoàn thành...) và đồng bộ trạng thái ghi danh/sĩ số lớp. |
| 145 | `POST /staff/academic/registrations/:id/review` | **Giáo vụ** (`sales.registrations.review`) | **Sale** (trả kết quả duyệt) → **Hàng đợi xếp lớp** | Thẩm định hồ sơ đăng ký từ Sale (duyệt, yêu cầu bổ sung, từ chối) và lưu lịch sử duyệt. |
| 146 | `GET /staff/academic/placement-queue` | **Giáo vụ** (`class-placement.view`) | Hàng đợi chờ xếp lớp (từ hồ sơ đã duyệt) | Xem danh sách ứng viên/học viên đã được duyệt đăng ký và đang chờ xếp lớp theo tháng (`today`). |
| 147 | `POST /staff/academic/placement-contact-logs` | **Giáo vụ** (`class-placement.assign`) | Học viên chờ xếp lớp (nhật ký liên hệ) | Ghi nhận nhật ký liên hệ xác nhận lịch học với học viên trước khi xếp lớp. |
| 148 | `POST /staff/academic/placement-confirm` | **Giáo vụ** (`class-placement.assign`) | **Học viên** (xếp vào lớp) + **Giảng viên** (có HV mới) + **Kế toán** (cập nhật ghi danh/công nợ) | Xác nhận xếp lớp hàng tháng: tạo/cập nhật hồ sơ học viên, tạo bản ghi `enrollments`, cập nhật sĩ số lớp, trạng thái đăng ký và đồng bộ công nợ. |
| 149 | `POST /staff/academic/classes/:id/enrollments` | **Giáo vụ** (`classes.assign_students`) | **Học viên** + **Giảng viên** + **Kế toán** | Gán trực tiếp một học viên vào lớp học cụ thể (tạo `enrollments` và cập nhật sĩ số lớp). |
| 150 | `POST /staff/academic/class-transfers` | **Giáo vụ** (`classes.transfer_students`) | **Học viên** + **2 Giảng viên (lớp cũ/mới)** + **Kế toán** (cập nhật công nợ) | Thực hiện điều chuyển học viên từ lớp cũ sang lớp mới, ghi lịch sử chuyển lớp và đồng bộ lại sĩ số & công nợ. |

#### 6.4. Xử lý Yêu cầu Học vụ của Học viên & Yêu cầu Lịch dạy của Giảng viên (`5 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 151 | `GET /staff/academic/student-requests` | **Giáo vụ** (`student-status.view`) | Danh sách yêu cầu từ **Học viên** | Xem toàn bộ yêu cầu học vụ (bảo lưu, khôi phục, chuyển lớp, học lại...). |
| 152 | `POST /staff/academic/student-requests` | **Giáo vụ** (`student-status.manage`) | Tạo yêu cầu thay cho **Học viên** | Giáo vụ tự tạo phiếu yêu cầu học vụ hộ học viên (khi học viên liên hệ trực tiếp tại quầy/điện thoại). |
| 153 | `POST /staff/academic/student-requests/:id/status` | **Giáo vụ** (`student-status.manage`) | **Học viên** + **Giảng viên** + **Kế toán** | Duyệt hoặc từ chối yêu cầu học vụ; khi duyệt tự động cập nhật trạng thái học viên, lớp/ghi danh, lịch sử chuyển lớp và công nợ liên quan. |
| 154 | `GET /staff/academic/teaching-requests` | **Giáo vụ** (`classes.view`) | Danh sách yêu cầu từ **Giảng viên** | Xem toàn bộ nguyện vọng nhận lớp / yêu cầu điều chỉnh lịch giảng dạy do Giảng viên gửi lên. |
| 155 | `POST /staff/academic/teaching-requests/:id/review` | **Giáo vụ** (`classes.update`) | **Giảng viên** & **Học viên** (lịch học lớp) | Duyệt hoặc từ chối yêu cầu giảng dạy của Giảng viên; nếu duyệt sẽ cập nhật phân công lớp / buổi học (`schedule_sessions`). |

---

### Phần 7: Giảng viên (`Teacher`) — Lịch dạy, Kế hoạch dạy, Điểm danh, Bài tập & Điểm số (`19 APIs`)

#### 7.1. Dashboard, Lớp phụ trách & Lịch giảng dạy (`6 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 156 | `GET /staff/teacher/dashboard` | **Giảng viên** (`teacher.dashboard.view`, `OWN`) | Chính Giảng viên | Xem tổng quan công việc trong ngày `today`: lịch dạy sắp tới, lớp phụ trách, buổi chưa điểm danh, bài nộp chờ chấm. |
| 157 | `GET /staff/teacher/classes` | **Giảng viên** (`teacher.classes.view`, `OWN`) | Các lớp được Giáo vụ phân công | Xem danh sách các lớp mình đang giảng dạy kèm sĩ số và tiến độ buổi học. |
| 158 | `GET /staff/teacher/classes/:id` | **Giảng viên** (`teacher.classes.view`, `OWN`) | Chi tiết 1 lớp phụ trách | Xem đầy đủ học viên, lịch buổi học, kế hoạch giảng dạy, điểm danh, bài tập, bài nộp và bảng điểm của lớp. |
| 159 | `GET /staff/teacher/schedule` | **Giảng viên** (`teacher.schedule.view`, `OWN`) | Lịch dạy của Giảng viên | Xem toàn bộ lịch buổi dạy và trạng thái các yêu cầu lịch dạy đã gửi. |
| 160 | `POST /staff/teacher/teaching-requests` | **Giảng viên** (`teacher.schedule.request`) | **Giáo vụ** (chờ xét duyệt) | Gửi nguyện vọng nhận lớp hoặc đề xuất thay đổi lịch dạy/dạy bù gửi tới Giáo vụ. |
| 161 | `POST /staff/teacher/teaching-requests/:id/cancel` | **Giảng viên** (`teacher.schedule.request`, `OWN`) | **Giáo vụ** (hủy phiếu đang chờ) | Hủy yêu cầu giảng dạy mà mình đã gửi khi chưa được xử lý. |

#### 7.2. Tiến độ học tập & Kế hoạch giảng dạy (`3 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 162 | `GET /staff/teacher/progress` | **Giảng viên** (`teacher.classes.view`, `OWN`) | Theo dõi từng **Học viên** trong lớp | Tổng hợp tiến độ học tập của học viên theo `classId` (tỉ lệ chuyên cần, bài tập đã nộp, điểm kiểm tra). |
| 163 | `GET /staff/teacher/teaching-plans` | **Giảng viên** (`teaching-plan.view`, `OWN`) | Kế hoạch dạy các buổi của lớp | Xem danh sách buổi học kèm kế hoạch giảng dạy chi tiết theo `classId`. |
| 164 | `PUT /staff/teacher/teaching-plans/:id` | **Giảng viên** (`teaching-plan.update`, `OWN`) | **Học viên** (hiển thị trên Student Portal) & **Admin** | Soạn hoặc cập nhật kế hoạch giảng dạy/tài liệu chuẩn bị cho một buổi học cụ thể. |

#### 7.3. Điểm danh buổi học (`2 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 165 | `GET /staff/teacher/attendance/:id` | **Giảng viên** (`attendance.view`, `OWN`) | Danh sách điểm danh 1 buổi học | Mở bảng điểm danh của một buổi học (kèm lịch sử audit log chỉnh sửa điểm danh). |
| 166 | `POST /staff/teacher/attendance` | **Giảng viên** (`attendance.create/update`, `OWN`) | **Học viên** (Student Portal) & **Admin/Giáo vụ** (báo cáo chuyên cần) | Lưu hoặc cập nhật kết quả điểm danh (Có mặt/Vắng/Đi muộn/Có phép) cho cả buổi học kèm `attendance_audit_logs`. |

#### 7.4. Bài tập & Chấm bài (`5 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 167 | `GET /staff/teacher/assignments` | **Giảng viên** (`assignments.view`, `OWN`) | Danh sách bài tập & bài nộp | Xem danh sách bài tập đã giao cùng tình trạng nộp bài của học viên theo `classId`. |
| 168 | `POST /staff/teacher/assignments` | **Giảng viên** (`assignments.create`, `OWN`) | **Học viên** (nhận bài tập trên Student Portal) | Giao bài tập mới cho lớp (tự tạo bản ghi theo dõi nộp bài cho từng học viên đang học trong lớp). |
| 169 | `PUT /staff/teacher/assignments/:id` | **Giảng viên** (`assignments.update`, `OWN`) | **Học viên** (Student Portal) | Chỉnh sửa nội dung yêu cầu, hạn nộp hoặc phạm vi bài tập. |
| 170 | `POST /staff/teacher/assignments/:id/close` | **Giảng viên** (`assignments.close`, `OWN`) | **Học viên** (khóa nộp bài) | Đóng bài tập, không cho học viên nộp thêm sau thời điểm đóng. |
| 171 | `POST /staff/teacher/submissions/:id/grade` | **Giảng viên** (`assignments.grade`, `OWN`) | **Học viên** (xem điểm & nhận xét trên Student Portal) | Chấm điểm, ghi nhận xét cho bài nộp của học viên và lưu `submission_grade_audits`. |

#### 7.5. Bảng điểm Kiểm tra chính thức (`3 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 172 | `GET /staff/teacher/grades` | **Giảng viên** (`grades.view`, `OWN`) | Bảng điểm lớp phụ trách | Xem bảng điểm kiểm tra chính thức (đầu vào, giữa kỳ, cuối kỳ...) theo `classId`, `category` kèm lịch sử sửa điểm. |
| 173 | `POST /staff/teacher/grades` | **Giảng viên** (`grades.create`, `OWN`) | **Học viên** (Student Portal) & **Giáo vụ** | Nhập điểm kiểm tra chính thức mới cho học viên. |
| 174 | `PUT /staff/teacher/grades/:id` | **Giảng viên** (`grades.update`, `OWN`) | **Học viên** & **Giáo vụ** | Cập nhật điểm kiểm tra đã nhập và ghi bắt buộc `grade_audit_logs`. |

---

### Phần 8: Kế toán (`Accountant`) — Công nợ, Thu học phí, Biên lai, Hoàn tiền & Báo cáo (`16 APIs`)

#### 8.1. Dashboard & Quản lý Công nợ Học phí (`6 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 175 | `GET /staff/accounting/dashboard` | **Kế toán** (`finance.dashboard.view`) | Kế toán | Xem tổng quan tài chính theo `today`, `period` (tổng phải thu, đã thu, công nợ quá hạn, giao dịch gần đây). |
| 176 | `GET /staff/accounting/unbilled-enrollments` | **Kế toán** (`finance.receivables.view`) | Dữ liệu ghi danh từ **Giáo vụ** | Lấy danh sách các lượt ghi danh lớp học của Học viên nhưng chưa được lập khoản công nợ học phí. |
| 177 | `GET /staff/accounting/receivables` | **Kế toán** (`finance.receivables.view`) | Danh sách công nợ Học viên | Xem toàn bộ danh sách khoản phải thu học phí và trạng thái thanh toán. |
| 178 | `GET /staff/accounting/receivables/:id` | **Kế toán** (`finance.receivables.view`) | Chi tiết 1 khoản công nợ | Xem chi tiết khoản phải thu kèm mọi giao dịch thanh toán, biên lai và yêu cầu hoàn tiền liên quan. |
| 179 | `POST /staff/accounting/receivables` | **Kế toán** (`finance.receivables.create`) | **Học viên** (hiển thị khoản cần đóng trên Student Portal) | Lập khoản công nợ học phí chính thức cho một lượt ghi danh của học viên. |
| 180 | `POST /staff/accounting/receivables/:id/cancel` | **Kế toán** (`finance.receivables.create`) | **Học viên** & sổ công nợ | Hủy một khoản công nợ học phí khi chưa phát sinh thanh toán hợp lệ hoặc theo quyết định hủy ghi danh. |

#### 8.2. Giao dịch Thu tiền & Biên lai (`6 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 181 | `GET /staff/accounting/transactions` | **Kế toán** (`finance.transactions.view`) | Sổ giao dịch tài chính | Xem danh sách toàn bộ giao dịch thanh toán học phí kèm audit log. |
| 182 | `POST /staff/accounting/payments` | **Kế toán** (`finance.payments.create`) | **Học viên** (cập nhật đã đóng & biên lai) + **Admin** (doanh thu) | Ghi nhận một đợt thanh toán học phí (tiền mặt/chuyển khoản), tự cập nhật công nợ, tạo biên lai (nếu đủ điều kiện) và ghi audit log. |
| 183 | `POST /staff/accounting/payments/:id/confirm` | **Kế toán** (`finance.payments.update`) | **Học viên** & sổ công nợ | Xác nhận hoàn tất một giao dịch thanh toán đang chờ đối soát, cập nhật số dư công nợ và ghi audit log. |
| 184 | `POST /staff/accounting/payments/:id/void` | **Kế toán** (`finance.payments.update`) | **Học viên** & sổ công nợ | Hủy (void) một giao dịch thu tiền sai sót, hủy biên lai tương ứng, hoàn lại số dư công nợ và ghi audit log. |
| 185 | `GET /staff/accounting/receipts` | **Kế toán** (`finance.receipts.view`) | Danh sách biên lai | Xem toàn bộ biên lai thu học phí đã phát hành. |
| 186 | `POST /staff/accounting/receipts` | **Kế toán** (`finance.receipts.create`) | **Học viên** (xem biên lai trên Student Portal) | Xuất biên lai thu học phí từ một giao dịch thanh toán hợp lệ và ghi audit log. |

#### 8.3. Hoàn tiền & Báo cáo Tài chính (`4 APIs`)

| STT | Method & Endpoint | Từ đối tượng (Quyền) | Đến đối tượng / Tác động | Chức năng cụ thể |
| :---: | :--- | :--- | :--- | :--- |
| 187 | `GET /staff/accounting/refunds` | **Kế toán** (`finance.refunds.view`) | Danh sách yêu cầu hoàn tiền | Xem toàn bộ phiếu yêu cầu hoàn học phí. |
| 188 | `POST /staff/accounting/refunds` | **Kế toán** (`finance.refunds.create`) | **Học viên** (tạo đề nghị hoàn tiền) | Lập phiếu yêu cầu hoàn tiền gắn với khoản công nợ/giao dịch đã thu của học viên và ghi audit log. |
| 189 | `POST /staff/accounting/refunds/:id/status` | **Kế toán** (`finance.refunds.create/approve`) | **Học viên** & **Admin** (báo cáo doanh thu thực) | Chuyển trạng thái phiếu hoàn tiền (duyệt, từ chối, đã chi hoàn tiền) và ghi audit log. |
| 190 | `GET /staff/accounting/reports` | **Kế toán** (`finance.reports.view`) | Kế toán & Ban quản trị | Xem báo cáo tài chính chi tiết theo `fromDate`, `toDate`, `courseId`, `classId`, `branchId`, `paymentMethod`, `transactionStatus`. |

---

## 4. TÓM TẮT SỐ LƯỢNG API & ĐIỂM CẦN LƯU Ý KHI DUYỆT HỆ THỐNG

### Thống kê phân bổ 190 API

| Phân hệ / Nhóm đối tượng | Số API | Ghi chú |
| :--- | :---: | :--- |
| 1. Xác thực & Hồ sơ cá nhân (Dùng chung) | 10 | Hợp nhất `client-web` & `staff-web` |
| 2. Khách vãng lai & Học viên (Public + Study Zone + Test Online) | 28 | 13 Public CMS/Catalog + 3 Study Zone + 12 Test Online |
| 3. Học viên (`Student Portal`) | 4 | Đọc tổng hợp + nộp bài + gửi yêu cầu học vụ |
| 4. Admin (Tài khoản, CMS, Khóa học, Học phí, TOEIC, Học liệu, Đề thi, Báo cáo + Lookup) | 72 | Gồm 5 API `lookup`/lớp dùng chung cho các role nội bộ |
| 5. Sale (`Sales CRM`) | 16 | Quản lý Lead, tư vấn, follow-up, đăng ký khóa học |
| 6. Giáo vụ (`Academic`) | 25 | Lớp, giáo trình, học viên, xếp/chuyển lớp, duyệt yêu cầu |
| 7. Giảng viên (`Teacher`) | 19 | Lớp dạy, lịch dạy, kế hoạch dạy, điểm danh, bài tập, điểm |
| 8. Kế toán (`Accounting`) | 16 | Công nợ, thanh toán, biên lai, hoàn tiền, báo cáo |
| **Tổng cộng** | **190** | **Khớp 100% với `FULLSTACK_MAPPING.md`** |

### 3 điểm vênh thực tế phát hiện trong repo (nên chốt khi bạn duyệt)

1. **Phạm vi vai trò nhân sự trong code `staff-web` hiện tại đang bị thu gọn so với hợp đồng API:**
   - Trong [permissions.config.ts](../../apps/staff-web/src/services/permissions/permissions.config.ts), hiện chỉ đang khai báo **3 role** (`ADMIN`, `ACADEMIC`, `TEACHER`) và thư mục `apps/staff-web/src/features/` không còn `sales` (trong khi `accounting`, `tuition` vẫn còn thư mục và `FULLSTACK_MAPPING.md` vẫn có đủ **5 role** bao gồm `SALES`, `ACCOUNTANT`, cùng `tuition.*` và `study_zone.*`).
   - **Cần chốt:** Bạn muốn giữ đủ **toàn bộ 7 đối tượng (190 API)** như tài liệu này, hay cắt chính thức các phân hệ `Sale`, `Kế toán`, `Học phí`, `Study Zone` ra khỏi phạm vi hệ thống?
2. **Sự khác nhau giữa tài liệu cũ và API thực tế:**
   - Một số file cũ như [API_CONTRACT.md](./API_CONTRACT.md) vẫn ghi `POST /staff/auth/login` và `PATCH /staff/sales/registrations/:id/status`, trong khi hợp đồng backend thực tế ở [FULLSTACK_MAPPING.md](./FULLSTACK_MAPPING.md) đã hợp nhất thành `POST /auth/login` và `POST /staff/sales/registrations/:id/status`. Tài liệu này lấy theo **API thực tế đã kiểm thử ở `FULLSTACK_MAPPING.md`**.
3. **File OpenAPI 3.1 (`packages/contracts/openapi/openapi.yaml`) chưa tồn tại:**
   - Sau khi bạn duyệt xong phạm vi trên tài liệu này (giữ/bỏ phần nào), bước tiếp theo nên sinh chuẩn lại 1 file `openapi.yaml` duy nhất và đưa các file `*_API_CONTRACT.md` cũ vào `docs/archive/`.
