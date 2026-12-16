# Kiến trúc backend

Ứng dụng Spring Boot chạy trong một tiến trình. Mã nguồn nằm tại [englishcenter](../src/main/java/englishcenter). Mỗi module phụ trách một nhóm nghiệp vụ. Một phase có thể dùng lại nhiều module.

| Thư mục | Trách nhiệm |
| --- | --- |
| `modules/iam` | Xác thực, tài khoản, vai trò và phiên của Phase 01–02. Dùng cấu trúc này làm mẫu cho module mới. |
| `modules/cms` | Cơ sở, thông tin trung tâm, tin tức, vinh danh và metadata tệp ở Phase 03. Xem [CMS và Storage](CMS.md). |
| `common` | Lỗi API, phản hồi, phân trang, chuẩn hóa và validation không phụ thuộc nghiệp vụ. |
| `security` | Cấu hình HTTP, JWT, xác thực, kiểm tra quyền và phạm vi dữ liệu. |
| `config` | CORS và đồng hồ nghiệp vụ theo Asia/Ho_Chi_Minh. |
| `infrastructure` | Tích hợp Gmail SMTP và Supabase Storage. |

Controller nhận DTO, gọi service và trả DTO theo OpenAPI. Service kiểm tra phạm vi dữ liệu, điều phối nghiệp vụ và quản lý transaction. Repository truy cập PostgreSQL. Nếu cần dữ liệu thuộc module khác, dùng chức năng do service của module đó cung cấp.

Giữ DTO trong `dto` như IAM hiện tại. Chỉ tách mapper hoặc interface khi có nhu cầu tái sử dụng hay nhiều cách triển khai.
