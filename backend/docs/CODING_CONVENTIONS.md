# Quy ước triển khai

- Đặt tên class, method, biến bằng tiếng Anh. Dùng tiếng Việt cho thông báo người dùng và giải thích quy tắc nghiệp vụ khó hiểu.
- Dùng record cho DTO và constructor injection. Tránh trả JPA entity, log DTO chứa mật khẩu hoặc tự thêm lớp bọc JSON.
- So sánh kiểu, độ dài, trường bắt buộc, mã HTTP và cấu trúc phản hồi với [schema chung](../../frontend/docs/api-contract/phases/common-schemas.yaml) và YAML của endpoint.
- Đặt transaction tại service. Chuyển lỗi nghiệp vụ đã biết thành `ApiException` với thông báo công khai. Dùng `@Valid` cho body và query. Không gửi chi tiết SQL hay giá trị người dùng nhập trong thông báo lỗi.
- Với endpoint phân trang, nhận `@Valid @ModelAttribute PageQuery`, gọi `toPageRequest(sort)` bằng thứ tự ổn định, thêm khóa định danh làm tiêu chí phụ nếu cần. Trả `PaginationMeta.from(page)` theo contract. Trang đầu là 1, mặc định 20 phần tử, tối đa 100.
- Dùng `Clock` được inject cho logic theo ngày. Lưu thời điểm theo UTC và tính ngày tại Việt Nam theo Asia/Ho_Chi_Minh.

## Chạy kiểm tra

Từ thư mục gốc trên Windows, chạy `.\backend\mvn25.ps1 clean verify`. Script tìm JDK từ `JAVA_HOME_25`, `JAVA_HOME`, thư mục Java trong Program Files hoặc `~/.jdks`. Script ưu tiên Maven đã cài và dùng Maven Wrapper nếu thiếu Maven. Có thể chạy `.\backend\mvn25.ps1 -v` để xác nhận phiên bản.

Trên môi trường đã cấu hình JDK 25, dùng `./mvnw clean verify` trong `backend`. Test Spring dùng H2 theo profile test. Kiểm tra riêng các tính năng phụ thuộc PostgreSQL theo [hướng dẫn DB](DATABASE.md).
