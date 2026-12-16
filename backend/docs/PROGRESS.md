# Tiến độ English Center V3

Ngày 16/12/2026, đã triển khai Phase 00–03 trên môi trường local. Backend có 30/135 API. Cả hai portal dùng HTTP cho xác thực, các module ở phase sau vẫn dùng dữ liệu mẫu.

| Phase | Phạm vi | API đã triển khai ở backend |
| --- | --- | ---: |
| 01 | Xác thực và hồ sơ | 11/11 |
| 02 | Tài khoản và vai trò | 7/7 |
| 03 | CMS và media | 12/12 |
| 04 | Khóa học và combo | 0/6 |
| 05 | Website công khai | 0/10 |
| 06 | Sales CRM | 0/14 |
| 07 | Lớp và giáo trình | 0/9 |
| 08 | Học viên và xếp lớp | 0/7 |
| 09 | Portal giảng viên | 0/14 |
| 10 | Portal học viên | 0/3 |
| 11 | Cấu hình và soạn đề TOEIC | 0/14 |
| 12 | Thi TOEIC và báo cáo | 0/14 |
| 13 | Vườn Từ | 0/14 |

## Kết quả Phase 00

- Java 25, Maven `clean verify` thành công, 11 test qua. Có test CORS, lỗi 401/403, validation, lỗi nghiệp vụ, lỗi hệ thống và phân trang.
- Flyway áp dụng và xác thực đủ 10 migration trên PostgreSQL 19 tạm. Lần chạy thứ hai không áp dụng lại file nào. Flyway 12.11.0 cảnh báo phiên bản PostgreSQL mới nhất đã được xác minh là 18.
- Seed thành công với 5 vai trò và 74 quyền. Chạy thử JAR dùng profile prod trỏ đến DB tạm trên loopback. GET tới route chưa cấp quyền trả 401 với JSON theo schema. Đã dừng ứng dụng và DB sau kiểm tra.
- Phase 00 chỉ thử nghiệm với DB tạm. Supabase Storage thuộc phase media.

## Phase 01 đã triển khai

- [Contract](../../frontend/docs/api-contract/phases/phase-01-auth.yaml) gồm #1–10 và #135. Đã nối đăng ký, đăng nhập, khôi phục và gia hạn phiên, logout, hồ sơ nhân sự, đổi mật khẩu, đổi lần đầu và khôi phục bằng email. Xem [cách chạy và cấu hình](SECURITY.md).
- Backend `clean verify` qua 19/19 test. Typecheck và build cả hai portal thành công. Staff qua 19/19 test, client qua 26/27 test. Test TOEIC đã lỗi trước Phase 01 vì thiếu `apps/client-web/public/audio/tests/2026-01/01.mp3`. Đã build ra thư mục tạm để giữ các bản audio hiện có trong dist.
- Đã kiểm tra bằng Chrome với JAR, PostgreSQL 19 tạm, migration 001–010 và seed gốc. Đăng ký học viên, đổi và reset mật khẩu, đăng nhập lại, kích hoạt tài khoản nhân sự, cập nhật và tải lại hồ sơ, đổi mật khẩu, duy trì hai phiên riêng và logout đều thành công. SMTP thử nghiệm nhận được link và link dùng được. Chưa gửi qua Gmail thật.
- Không có migration mới. Tài khoản mẫu cũ trong trình duyệt không cấp quyền đăng nhập API. Dùng account PostgreSQL có đúng hồ sơ và vai trò.

## Phase 02 đã triển khai

- [Contract](../../frontend/docs/api-contract/phases/phase-02-admin-accounts-roles.yaml) gồm 7 API #50–56. Backend kiểm tra vai trò ADMIN, phạm vi ALL và quyền ứng với từng thao tác. Xem [quy tắc phân quyền và phiên](SECURITY.md).
- Staff-web dùng dữ liệu PostgreSQL cho `/accounts`, `/accounts/roles` và hai chỉ số tài khoản nhân sự trên dashboard admin. Đã nối tìm kiếm, bộ lọc, phân trang, tạo và sửa nhân sự, cấp mật khẩu tạm, khóa và mở khóa cả nhân sự lẫn học viên. Chức năng cấp lại mật khẩu chỉ áp dụng cho nhân sự.
- Bổ sung trường phản hồi cho số lượng tài khoản, chức danh, cơ sở và phòng ban để loại bỏ mã giả trên form mà vẫn giữ nguyên số API. Sales và Giáo vụ tiếp tục dùng danh bạ mẫu riêng cho đến khi triển khai các API tương ứng. Client-web dùng luồng đăng nhập và phiên của Phase 01.
- Backend Java 25 `clean verify` qua 25/25 test. Typecheck cả hai portal, lint và build staff-web thành công. Staff qua 20/20 test. Không sửa mã client-web trong phase này.
- Đã kiểm tra trên Chrome với JAR và PostgreSQL 19 riêng ở loopback, migration 001–010 và seed gốc. Đã kiểm tra cả 7 endpoint, xử lý 409 khi phiên bản cũ, đổi mật khẩu lần đầu và đăng nhập lại trên portal giảng viên, thu hồi phiên và nhật ký thay đổi.
- Không thêm migration, không chạy test ghi dữ liệu, migration hay seed trên Supabase DEV/TEST hoặc PROD.

## Phase 03 đã triển khai

- [Contract](../../frontend/docs/api-contract/phases/phase-03-admin-cms-media.yaml) có 12 API #57–67 và #88. Đã kiểm đếm 135 API toàn hệ thống. [Cấu hình CMS và Storage](CMS.md).
- Staff-web đã nối thông tin trung tâm, quản lý cơ sở, tin tức và vinh danh học viên. Mã cơ sở khác UUID. Tin tức có bản nháp. Màn vinh danh nhập điểm từng kỹ năng và hiển thị tổng do PostgreSQL tính. Form kiểm tra sự đồng ý khi xuất bản.
- API media nhận multipart cho 6 nhóm tệp. Đã nối tải ảnh tin, ảnh chứng chỉ, ảnh khóa học và ảnh/audio đề thi. Lưu dữ liệu khóa học, đề thi, các luồng tác nghiệp khác và nội dung công khai client-web vẫn thuộc các phase sau.
- Java 25 `clean verify` qua 33/33 test. Typecheck cả hai portal, lint packages và staff-web, build staff-web thành công. Staff qua 21/21 test. Client còn lỗi có từ Phase 01 do thiếu `apps/client-web/public/audio/tests/2026-01/01.mp3`. Giữ nguyên tệp trong dist.
- Đã chạy Chrome với JAR, PostgreSQL 19 tạm (migration 001–010, seed gốc), kiểm tra đủ 12 endpoint và 6 nhóm media với máy chủ mô phỏng Storage trên loopback. Chưa thử upload lên Supabase thật do môi trường DEV chưa có cấu hình Storage. Các API nội dung vẫn hoạt động khi thiếu cấu hình này.
- Không thêm migration. Không chạy migration, seed hoặc kiểm thử ghi dữ liệu trên Supabase DEV/TEST hay PROD.

## Supabase DEV/TEST

- Đã chạy và xác thực migration 001–010 với Flyway trên DEV/TEST và nạp dữ liệu nền gồm 5 vai trò, 74 quyền, 4 khóa học và 5 cơ sở. Đã bật RLS cho 56 bảng trong migration và bảng lịch sử Flyway. Hai portal truy cập dữ liệu qua backend.
- Có 5 tài khoản ứng dụng đang hoạt động, mỗi vai trò một tài khoản kèm hồ sơ. Tài khoản nằm trong `public.user_accounts`. Backend dùng profile dev và đọc cấu hình riêng của máy từ `backend/.env` khi chạy trong thư mục backend.
- Giữ dữ liệu DEV/TEST giữa các lần chạy. Test tự động tiếp tục dùng DB tách biệt. Chưa áp dụng migration hoặc seed lên PROD.

## Tiếp theo

Phase 04 triển khai khóa học và combo theo 6 API của contract.
