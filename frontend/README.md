# English Center

Chạy các lệnh sau trong thư mục `frontend`:

```sh
npm ci
npm run dev
```

Client chạy tại **localhost:5173** và staff tại **localhost:5174**. Lệnh trên mở cả hai cổng. Để chạy riêng, dùng `npm run dev:client` hoặc `npm run dev:staff`.

| Giao diện | Địa chỉ | Tài khoản mẫu | Mật khẩu |
| --- | --- | --- | --- |
| Nhân sự | http://localhost:5174/login | admin | Staff@2026 |
| Học viên | http://localhost:5173/login | hocvien.demo | Hocvien-68f84bc8a08e! |
| Website công khai | http://localhost:5173/ | | |

Dữ liệu mẫu và nội dung đã chỉnh sửa được lưu trong trình duyệt. Dùng cùng địa chỉ máy chủ và cùng hồ sơ trình duyệt để thấy nội dung nhân sự xuất bản trên website công khai. Ở trang Lịch khai giảng, nút Đăng ký đưa người dùng đến biểu mẫu tư vấn ở cuối trang.

Ba tài khoản nhân sự mẫu `tuvan` (sale), `hocvu` (giáo vụ) và `giaovien` (giảng viên) cùng dùng mật khẩu `Staff@2026`.

Mã giao diện nằm trong `apps/staff-web` và `apps/client-web`, các thành phần dùng chung nằm trong `packages`. Chạy `npm test` để kiểm thử, `npm run lint` để kiểm tra mã và `npm run build` để kiểm tra kiểu và tạo bản đóng gói trong `dist`.
