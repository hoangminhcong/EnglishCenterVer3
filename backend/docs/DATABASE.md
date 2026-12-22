# PostgreSQL và Flyway

Spring Boot đọc `DB_URL` ở dạng JDBC, `DB_USERNAME` và `DB_PASSWORD`. Profile dev đọc thêm `backend/.env` khi chạy trong thư mục backend. Xem [mẫu cấu hình](../.env.example). Giữ `ddl-auto: validate` cho dev và prod. Chạy ứng dụng hoặc build thông thường không kích hoạt Flyway.

## Khởi tạo PostgreSQL local trống

Chạy từ thư mục gốc. Ví dụ dùng database local riêng đã tạo tên `english_center_v3` và tài khoản có quyền tạo extension pgcrypto. Cung cấp `FLYWAY_PASSWORD` qua môi trường của phiên làm việc. Maven không đọc file `.env` của Spring.

```powershell
$env:FLYWAY_URL = 'jdbc:postgresql://127.0.0.1:5432/english_center_v3'
$env:FLYWAY_USER = 'postgres'
.\backend\mvn25.ps1 flyway:migrate flyway:validate
```

Kiểm tra lệnh thành công trước khi nạp seed. Nếu cần dữ liệu mẫu, dùng psql cho đúng DB local. Lệnh dưới đây yêu cầu psql trong PATH.

```powershell
psql -X -h 127.0.0.1 -p 5432 -U postgres -d english_center_v3 -v ON_ERROR_STOP=1 -f database/seed/001_seed_core_data.sql
```

Flyway đọc [thư mục SQL gốc](../../database/migrations) theo mẫu `001_description.sql`. Giữ file đã áp dụng, thêm phiên bản kế tiếp khi cần thay đổi. Lịch sử nằm trong `flyway_schema_history`. Tách seed khỏi migration. Không chạy xen kẽ với `run_migrations.ps1` vì script cũ dùng bảng `_migrations` riêng.

## Khi ghép Ưu đãi và Kế toán

- DB mới hoặc đã dùng `015_course_promotions.sql` chạy Flyway theo thứ tự thông thường. Kế toán nằm ở `016_accounting.sql`.
- Riêng bản thử nghiệm từng dùng `015_accounting.sql` cần sao lưu và thử nâng cấp trên DB tạm trước. Xác minh lịch sử 001–015 thành công, chưa có Ưu đãi hay 016 và nội dung migration Kế toán trùng bản 016. Dừng nếu có chênh lệch.
- Sau khi được duyệt, chỉ đổi `version` và `script` của đúng bản ghi Kế toán thành `016` và `016_accounting.sql` trong giao dịch có khóa bảng lịch sử. Giữ nguyên checksum và thứ tự cài đặt. Bật `flyway.outOfOrder=true` riêng cho lần bổ sung 015 Ưu đãi. Chạy lại `flyway:validate` với cấu hình mặc định và đối chiếu dữ liệu. Không chạy lại SQL Kế toán hoặc seed trên DB đã có dữ liệu.

## DB có sẵn và Supabase

1. Đối chiếu schema, constraint, index, trigger, lịch sử SQL và dữ liệu seed. Chỉ chọn phiên bản baseline khi đã xác minh tương đương.
2. Nếu có chênh lệch, ghi rõ tác động và chuẩn bị migration phù hợp trên DB tạm. Flyway đã tắt tự động baseline và vô hiệu hóa clean.
3. Hỏi người dùng trước khi baseline, migrate hoặc ghi seed lên DB thật. Không giả định Supabase đang ở phiên bản 010 từ kết quả test local.
4. Sau khi áp dụng trên DB đã được duyệt, chạy validate và kiểm tra lại nghiệp vụ liên quan.
