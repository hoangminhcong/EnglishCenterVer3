# Kế hoạch triển khai

Phase 00 chuẩn bị môi trường Java 25, kiểm tra build, phản hồi lỗi, phân trang, CORS, cấu hình bảo vệ route và Flyway trên PostgreSQL local. Những chức năng cần dữ liệu nghiệp vụ được triển khai tại phase đầu tiên sử dụng chúng.

## Mỗi phase từ 01 đến 14

1. Đọc [contract](../../frontend/docs/api-contract/phases), giao diện và SQL liên quan. Xác định request, response, quyền, phạm vi và trạng thái lỗi. Ghi lại chỗ chưa thống nhất.
2. Triển khai theo module hiện tại, bổ sung migration nếu cần. Kiểm tra transaction, ràng buộc DB và Idempotency-Key ở các thao tác có khai báo.
3. Viết test luồng thành công, dữ liệu sai, quyền, truy cập chéo và xung đột khi áp dụng. Kiểm tra trên PostgreSQL riêng đối với truy vấn hoặc ràng buộc đặc thù.
4. Tích hợp API vào client-web hoặc staff-web ngay trong phase, thay mock tại các luồng đã kết nối. Giữ nguyên UI/UX và kiểm tra các thao tác thực tế.
5. Build và test phần backend lẫn frontend bị ảnh hưởng, kiểm đếm endpoint theo YAML, cập nhật [tiến độ](PROGRESS.md) kèm phần còn thiếu.

## Phụ thuộc giữa các phase

- 01–02 đặt nền xác thực, phiên, hồ sơ và phân quyền cho hai portal. Gmail SMTP phục vụ khôi phục mật khẩu.
- 03–05 triển khai CMS, Supabase Storage, khóa học và nội dung công khai.
- 06–10 nối CRM, đăng ký, xếp lớp, giảng viên và học viên. Dùng chung dữ liệu lớp và học viên giữa các luồng.
- 11–12 hoàn thiện soạn đề, thi và báo cáo TOEIC. 13 triển khai Vườn Từ theo tài khoản học viên.
- 14 nối Kế toán với phân quyền, danh mục khóa, ghi danh, buổi dạy và lớp quản lý qua migration 016, sau ưu đãi ở migration 015.
