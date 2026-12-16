# English Center V3

## Quyết định đã chốt

1. Giữ Java 25 trong `backend/pom.xml`. Trên Windows, chạy `.\backend\mvn25.ps1 clean verify` từ thư mục gốc để chọn JDK 25 cho riêng lần build.
2. Dùng Java thuần, DTO dạng record, constructor injection. Không thêm Lombok.
3. Dùng JWT access token và refresh token trong cookie HttpOnly. Kiểm tra phiên, quyền và phạm vi dữ liệu ở backend.
4. Dùng Flyway với SQL trong `database/migrations`, giữ schema Supabase hiện có. Xem [hướng dẫn dữ liệu](backend/docs/DATABASE.md).
5. Dùng Supabase Storage cho ảnh, audio và tài liệu.
6. Dùng Gmail SMTP cho email OTP và khôi phục mật khẩu theo nghiệp vụ của từng phase.
7. Làm backend và tích hợp frontend theo từng phase. Giữ UI/UX, thay mock cho luồng đã nối API và kiểm tra cả hai portal khi liên quan.
8. Có thể tự viết migration mới. Phải hỏi người dùng trước khi áp dụng thay đổi schema hoặc baseline lên DB thật. Dùng DB tạm riêng để test.

## Khi triển khai

- Đọc [tiến độ](backend/docs/PROGRESS.md) và [kế hoạch](backend/docs/IMPLEMENTATION_PLAN.md) trước khi bắt đầu phase tiếp theo.
- Đối chiếu `frontend/docs/api-contract/phases/phase-*.yaml`, `common-schemas.yaml`, SQL và giao diện đang chạy. Báo mâu thuẫn trước khi thay đổi hợp đồng hoặc nghiệp vụ.
- Giữ [kiến trúc module](backend/docs/ARCHITECTURE.md) theo mẫu `modules/iam`, [quy ước code](backend/docs/CODING_CONVENTIONS.md) và [quy tắc bảo mật](backend/docs/SECURITY.md).
- Không đưa thông tin kết nối, token, mật khẩu hay khóa dịch vụ vào Git, log hoặc tài liệu. Dùng biến môi trường hoặc `backend/.env` đã được Git bỏ qua.
- Sau mỗi phase, ghi kết quả build, test, phần đã nối frontend và phần còn thiếu vào `backend/docs/PROGRESS.md`.
