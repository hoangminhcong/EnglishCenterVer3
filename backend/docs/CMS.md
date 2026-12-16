# Quản trị CMS và lưu tệp

[Phase 03](../../frontend/docs/api-contract/phases/phase-03-admin-cms-media.yaml) có 12 API cho ADMIN thuộc cổng STAFF với phạm vi ALL. Các thao tác dùng phiên đăng nhập Phase 01 và quyền tương ứng trong DB.

| Màn hình | Dữ liệu và quy tắc |
| --- | --- |
| `/content/branches` | Mã cơ sở khác UUID. Cập nhật xong, trang tài khoản tải lại danh sách cơ sở đang hoạt động. |
| `/content/center-info` | Một bản ghi chung. Tài khoản cập nhật lấy từ phiên đang đăng nhập. |
| `/content/news` | Tin nháp, xuất bản, lưu trữ. Nội dung lưu theo khối, liên kết phải là HTTP hoặc HTTPS. |
| `/content/achievements` | Năm 2015–2100. Mỗi kỹ năng 5–495 theo bước 5. PostgreSQL tính tổng. Form mặc định lưu nháp, cần đánh dấu đồng ý trước khi xuất bản. |

Thao tác trên tin hoặc thành tích đang xuất bản và thao tác đưa lên trạng thái xuất bản cần thêm quyền `news.publish` hoặc `achievements.publish`. Các form có `updatedAt` gửi lại mốc đã đọc. Khi gặp 409, tải lại bản mới nhất trước khi sửa tiếp. Các trang công khai của client-web thuộc Phase 05.

## Cấu hình Supabase Storage

Chuẩn bị một bucket public riêng cho nội dung công khai của đúng dự án DEV/TEST hoặc PROD. Backend không tự tạo bucket. Theo [hướng dẫn cấp URL tệp công khai của Supabase](https://supabase.com/docs/guides/storage/serving/downloads), ai có URL đều có thể xem tệp trong bucket public. Không tải tài liệu riêng tư lên đây. Với ảnh chứng chỉ, hãy kiểm tra sự đồng ý của học viên và che thông tin cần giữ kín trước khi tải.

Đặt các biến sau trong môi trường backend, hoặc trong `backend/.env` khi chạy profile dev từ thư mục backend. Xem [mẫu cấu hình](../.env.example).

| Biến | Giá trị |
| --- | --- |
| `SUPABASE_URL` | Project URL của Supabase, không gồm đường dẫn Storage. |
| `SUPABASE_STORAGE_BUCKET` | Tên bucket public đã có. |
| `SUPABASE_SERVICE_ROLE_KEY` | [Secret key máy chủ hoặc service_role cũ](https://supabase.com/docs/guides/api/api-keys). Chỉ đặt ở backend. Không đưa vào Vite, Git, log hoặc chat. |

Khởi động lại backend sau khi cấu hình. Nếu thiếu biến hoặc Storage không truy cập được, API upload trả 503. Những API quản lý nội dung vẫn hoạt động. Form tin tức và vinh danh có thể gắn URL HTTP/HTTPS có sẵn.

## Upload

`POST /api/v1/staff/media/upload` nhận multipart với `file` và `category`. Backend dùng [Standard Upload của Supabase](https://supabase.com/docs/guides/storage/uploads/standard-uploads) với tên đối tượng UUID, không ghi đè. Sau khi tải lên thành công, backend ghi người tải, tên tệp gốc, MIME, kích thước, đường dẫn và URL vào `media_assets`. Nếu ghi DB thất bại, backend yêu cầu Storage gỡ đối tượng vừa tạo.

- Ảnh PNG, JPEG, WebP, GIF tối đa 5 MiB. Audio MP3, WAV, OGG, M4A tối đa 25 MiB.
- Tệp được lưu ngay khi upload. Đóng form, gỡ ảnh khỏi bài viết hoặc ẩn bài không xóa tệp trên Storage.
- API lưu khóa học và đề thi thuộc các phase sau. Chức năng tải tệp của các màn này sử dụng API media Phase 03.
