# Nhập ảnh và âm thanh

Công cụ cần Python 3 và psql. Tạo gói ở thư mục gốc của dự án bằng `python database/tools/import_media.py pack media.zip`. Chọn tên tệp mới, lưu gói bên ngoài Git và chỉ nhập gói tin cậy do chính bạn tạo.

Gói lấy ảnh và audio trong `picture`, đối chiếu các đường dẫn cũ trong `frontend/apps/client-web/public` và giữ các biến thể hiển thị dùng cho trang chủ và Vườn Từ. Tệp ZIP, tệp tải dở và định dạng ngoài danh sách được bỏ qua. Không xóa các tệp nguồn khi cần tạo lại gói.

Sau khi áp dụng schema của ứng dụng và có tài khoản quản trị, chạy trong môi trường có quyền truy cập DB thử nghiệm.

```sh
python database/tools/import_media.py import media.zip --db "$PGDATABASE" --actor "$ADMIN_USERNAME"
```

Lệnh trên kết thúc bằng ROLLBACK. Thêm `--commit` để lưu. Dùng cấu hình libpq của môi trường. Không đưa mật khẩu vào câu lệnh hay kho mã.

Mỗi tệp được đối chiếu theo SHA-256 và nội dung. Công cụ chỉ thay URL cũ khớp, giữ đường dẫn tùy chỉnh và không tạo tài khoản, bài đăng hoặc điểm thi. Tệp chưa có liên kết chỉ được lưu trong kho. API đọc theo UUID là công khai, vì thế chỉ nhập nội dung phù hợp để phục vụ trên web. Không gán chứng chỉ cho tài khoản nếu chưa xác minh đúng học viên và quyền công bố.
