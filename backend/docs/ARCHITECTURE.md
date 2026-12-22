# Kiến trúc backend

Ứng dụng Spring Boot chạy trong một tiến trình. Mã nguồn nằm tại [englishcenter](../src/main/java/englishcenter). Mỗi module phụ trách một nhóm nghiệp vụ. Một phase có thể dùng lại nhiều module.

| Thư mục | Trách nhiệm |
| --- | --- |
| `modules/iam` | Xác thực, tài khoản, vai trò và phiên của Phase 01–02. Dùng cấu trúc này làm mẫu cho module mới. |
| `modules/cms` | Cơ sở, thông tin trung tâm, tin tức, vinh danh và metadata tệp ở Phase 03. Xem [CMS và Storage](CMS.md). |
| `modules/courses` | Danh mục khóa học, học phí, điểm đầu vào và đầu ra, lộ trình combo theo thứ tự ở Phase 04. |
| `modules/website` | Nội dung công khai, lịch khai giảng, khung ca học chuẩn và form đăng ký tư vấn ở Phase 05. |
| `modules/sales` | Khách hàng, nhận tư vấn, thống kê, xem trước và ghi danh khóa lẻ hoặc combo ở Phase 06. |
| `modules/training` | Giám sát đào tạo, lớp và sĩ số, giáo trình, duyệt đơn, sinh lịch, kế hoạch dạy, học viên, hàng đợi xếp lớp, bảo lưu, chuyển lớp, điểm danh, bài tập về nhà và bảng điểm giảng viên (#89–91, #108–134). |
| `modules/student` | Cổng học viên: tổng quan khóa học, nộp/sửa bài tập về nhà và gửi yêu cầu học vụ đồng bộ sang hàng đợi Giáo vụ (#33–35). |
| `modules/toeic` | Cấu hình bảng quy đổi điểm TOEIC 0–100, soạn thảo/xuất bản đề thi bất biến (#74–87) và thi TOEIC Online, chấm điểm server, lịch sử bài làm (#21–32). |
| `modules/accounting` | Kế toán toàn trung tâm, đối soát học phí, hoàn tiền, chi phí, sổ quỹ, cấu hình đơn giá và trả lương theo kỳ. |
| `modules/reports` | Admin Dashboard tổng quan và Báo cáo thống kê tuyển sinh, doanh thu ghi danh, chuyên cần và lượt thi TOEIC Online (#92–93). |
| `modules/vocabulary` | Vườn Từ cá nhân của học viên đã ghi danh: vườn từ, chậu từ, từ vựng (batch 5, level 0/3/6), vòng học, Speed Review, lịch ôn và streak (#36–49) cùng làm giàu IPA/từ loại & tách văn bản OCR qua Cerebras. |
| `common` | Lỗi API, phản hồi, phân trang, chuẩn hóa và validation không phụ thuộc nghiệp vụ. |
| `security` | Cấu hình HTTP, JWT, xác thực, kiểm tra quyền và phạm vi dữ liệu. |
| `config` | CORS và đồng hồ nghiệp vụ theo Asia/Ho_Chi_Minh. |
| `infrastructure` | Tích hợp Gmail SMTP, Supabase Storage và Cerebras Inference (xoay vòng nhiều API key phía server). |

Controller nhận DTO, gọi service và trả DTO theo OpenAPI. Service kiểm tra phạm vi dữ liệu, điều phối nghiệp vụ và quản lý transaction. Repository truy cập PostgreSQL. Nếu cần dữ liệu thuộc module khác, dùng chức năng do service của module đó cung cấp.

Giữ DTO trong `dto` như IAM hiện tại. Chỉ tách mapper hoặc interface khi có nhu cầu tái sử dụng hay nhiều cách triển khai.
