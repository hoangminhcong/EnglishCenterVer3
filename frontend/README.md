# English Center

Chạy các lệnh sau trong thư mục `frontend`:

```sh
npm ci
npm run dev
```

Client chạy tại **localhost:5173** và staff tại **localhost:5174**. Lệnh trên mở cả hai cổng. Để chạy riêng, dùng `npm run dev:client` hoặc `npm run dev:staff`.

Đăng nhập bằng tài khoản đã được cấp trong cơ sở dữ liệu của backend. Ảnh và audio do API `/api/v1/public/media/{id}` phục vụ. Khi tạo DB mới, xem [cách nhập media](../database/tools/README.md). Bộ nhớ trình duyệt chỉ hỗ trợ trạng thái giao diện, đồng bộ phiên và tiến trình học chưa gửi.

Khi build cho hai tên miền, đặt `VITE_CLIENT_APP_URL` và `VITE_STAFF_APP_URL` rồi chuyển tiếp `/api/v1/` tới cùng backend trên cả hai portal.

Mã giao diện nằm trong `apps/staff-web` và `apps/client-web`, các thành phần dùng chung nằm trong `packages`. Chạy `npm test` để kiểm thử, `npm run lint` để kiểm tra mã và `npm run build` để kiểm tra kiểu và tạo bản đóng gói trong `dist`.
