# English Center – Backend Service (Planned Architecture)

> **Trạng thái hiện tại:** Định hướng kiến trúc giai đoạn chuẩn bị tích hợp. Thư mục `apps/backend` hiện **chưa khởi tạo `package.json`** và **chưa tham gia npm Workspaces** theo đúng lộ trình tái cấu trúc Monorepo.

---

## 1. Kiến trúc mục tiêu

- **Mô hình:** **Modular Monolith** (1 Backend duy nhất + 1 Cơ sở dữ liệu tập trung phục vụ đồng thời cả `apps/client-web` và `apps/staff-web`).
- **Nền tảng kỹ thuật dự kiến:**
  - **Runtime & Framework:** Node.js LTS + **NestJS** (TypeScript).
  - **API Standard:** RESTful API có phiên bản tiền tố `/api/v1/` + tài liệu chuẩn hóa từ `@english-center/contracts` (`openapi.yaml`).
  - **Database & ORM:** **PostgreSQL** + **Prisma ORM**.
  - **Authentication & Security:** JWT Access Token ngắn hạn + `HttpOnly, Secure, SameSite` Refresh Cookie, phân tách luồng xác thực Học viên (`Student`) và Nhân sự nội bộ (`Staff`) kèm RBAC Guard kiểm tra quyền `module.action` trên từng endpoint.

---

## 2. Danh sách Module Nghiệp vụ Dự kiến (`src/modules/`)

1. `auth` — Đăng nhập, làm mới phiên, đổi/đặt lại mật khẩu cho Học viên & Nhân sự.
2. `users` — Quản lý tài khoản gốc (`UserAccount`).
3. `roles-permissions` — Quản lý vai trò (`ADMIN`, `ACCOUNTANT`, `TEACHER`, `ACADEMIC`, `SALES`, `HR`) và quyền chi tiết (`Permission`).
4. `students` — Hồ sơ học viên (`StudentProfile`), điểm đầu vào và mục tiêu đầu ra.
5. `employees` & `teachers` — Hồ sơ nhân sự nội bộ và hồ sơ giảng viên/trợ giảng.
6. `courses` — Danh mục chương trình đào tạo (`CourseCatalog`).
7. `classes` & `schedules` — Lớp học theo đợt khai giảng, ca học, phòng học và phân công giảng viên.
8. `enrollments` — Ghi danh học viên vào lớp, bảo lưu, chuyển lớp, học lại (bảo toàn lịch sử ghi danh).
9. `tuition` & `accounting` — Chính sách học phí, khoản phải thu (`Receivable`), phiếu thu (`Payment`/`Receipt`), hoàn phí (`Refund`) và công nợ.
10. `attendance` — Điểm danh theo từng buổi học (`ScheduleSession`).
11. `assignments`, `submissions` & `grades` — Bài tập giảng viên giao cho lớp, bài nộp học viên, chấm bài và điểm thi `Mid-test` / `Final-test`.
12. `learning-materials` — Kho tài liệu học tập.
13. `test-online` & `toeic-config` — Ngân hàng đề thi TOEIC có phiên bản (`TestVersion`), thang điểm quy đổi, quản lý lượt làm bài (`TestAttempt`) và chấm điểm bảo mật trên Server (ẩn `AnswerKey` khi đang làm bài).
14. `content-cms` — Thông tin trung tâm, cơ sở, tin tức, tuyển dụng và thành tích học viên được phép công khai.
15. `reports` — Báo cáo vận hành, tuyển sinh, doanh thu và chất lượng đào tạo.
16. `vocabulary` — Vườn Từ trong cổng học viên, gồm thư viện cá nhân, chậu, từ, buổi học và lịch ôn.

### Tích hợp backend cho Vườn Từ

Frontend hiện dùng `createGardenRepository(studentId)` ở `apps/client-web/src/features/vocabulary/gardenRepository.ts`. Mỗi tài khoản có thư viện và tiến độ riêng trong localStorage của trình duyệt. Hai chậu mẫu chỉ khởi tạo cho thư viện mới. Trang kiểm tra `StudentPortalDataset.hasEnrollment` trước khi mở thư viện, kể cả khi truy cập trực tiếp vào buổi học.

- Khi triển khai API, lấy học viên từ phiên đăng nhập, kiểm tra ghi danh của trung tâm và quyền sở hữu cho từng lần đọc hoặc ghi khóa từ vựng, chậu, từ và kết quả. Khóa từ vựng do người dùng tự tạo không cấp quyền vào cổng.
- Lưu ảnh bìa (`image`) được chọn ngẫu nhiên một lần khi tạo vườn. Trả cùng ảnh đó cho thẻ thư viện và trang chi tiết, kể cả sau khi đổi tên vườn.
- Lưu khóa từ vựng, chậu, thứ tự từ, nhóm tối đa 5 từ, IPA, từ loại, từ đồng nghĩa và mốc học 0/3/6. Lưu checkpoint khi kết thúc mỗi vòng và đồng bộ lượt đang học để tiếp tục trên thiết bị khác.
- Lưu kỷ lục Speed Review, số lần thắng và hạn tưới theo chậu. Xác thực điểm và nhóm từ, dùng giao dịch và khóa duy nhất theo chậu cùng `attemptId` để lần gửi lại chỉ tính một chiến thắng. Tính hạn héo lúc 07:00 giờ Việt Nam.
- Ghi nhận ngày hoàn thành vòng học hoặc ôn theo múi giờ Việt Nam để tính chuỗi ngày học. Thống kê ở thư viện gồm tổng số chậu, số chậu đang nở và tiến độ theo tổng cấp từ đã đạt trên tổng cấp tối đa.
- Bản frontend nhận dạng ảnh Anh–Việt ngay trên thiết bị, dùng từ điển cục bộ để tra IPA và từ loại. Nếu cần nhận dạng ngữ nghĩa như Vườn Từ gốc, bổ sung dịch vụ nhập ảnh đã xác thực, giữ khóa nhà cung cấp trên server và trả danh sách để người học duyệt. Cấp phát audio theo từ qua API cho nội dung tự nhập. Các từ mẫu đã có MP3 đi kèm.

---

## 3. Khi bắt đầu triển khai Backend thực tế

1. Khởi tạo ứng dụng NestJS tại `apps/backend/`.
2. Bổ sung `"apps/backend"` vào mảng `"workspaces"` trong `package.json` gốc.
3. Kết nối schema DTO với `@english-center/contracts` và cấu hình biến môi trường riêng tại `apps/backend/.env` (tuyệt đối không đưa secret DB/JWT sang các biến `VITE_*` của Frontend).
