# Tiến độ English Center V3

Ngày 16/12/2026, đã triển khai Phase 00 và Phase 01 trên môi trường local. Backend có 11/135 API. Cả hai portal dùng HTTP cho xác thực, các module ở phase sau vẫn dùng dữ liệu mẫu.

| Phase | Phạm vi | API đã triển khai ở backend |
| --- | --- | ---: |
| 01 | Xác thực và hồ sơ | 11/11 |
| 02 | Tài khoản và vai trò | 0/7 |
| 03 | CMS và media | 0/12 |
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

## Supabase DEV/TEST

- Đã chạy và xác thực migration 001–010 với Flyway trên DEV/TEST và nạp dữ liệu nền gồm 5 vai trò, 74 quyền, 4 khóa học và 5 cơ sở. Đã bật RLS cho 56 bảng trong migration và bảng lịch sử Flyway. Hai portal truy cập dữ liệu qua backend.
- Có 5 tài khoản ứng dụng đang hoạt động, mỗi vai trò một tài khoản kèm hồ sơ. Tài khoản nằm trong `public.user_accounts`. Backend dùng profile dev và đọc cấu hình riêng của máy từ `backend/.env` khi chạy trong thư mục backend.
- Giữ dữ liệu DEV/TEST giữa các lần chạy. Test tự động tiếp tục dùng DB tách biệt. Chưa áp dụng migration hoặc seed lên PROD.

## Tiếp theo

Phase 02 triển khai tài khoản và vai trò nhân sự theo 7 API của contract.
