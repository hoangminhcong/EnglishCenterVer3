# Phân công phát triển English Center V3

| Thành viên | Tỷ lệ dự kiến | Phạm vi phụ trách |
|---|---:|---|
| Công | 30% | Luồng chính từ khi Sale tiếp nhận học viên đến khi Giáo vụ xử lý nguyện vọng |
| Anh Đoàn | 50% | Nền tảng dùng chung, Admin, website công khai, thi TOEIC, từ vựng và báo cáo |
| Đạt | 20% | Kế toán, ưu đãi và tính học phí |

Tỷ lệ trên là ước tính khối lượng lập trình. Mỗi người phụ trách giao diện, API, xử lý dữ liệu, tài liệu API và kiểm thử cho phần mình nhận.

## Công · 30% · Luồng học viên và vận hành lớp

**Sale tiếp nhận → Ghi danh → Xếp lớp → Học và đánh giá → Giáo vụ xử lý nguyện vọng**

| Chặng | Công việc |
|---|---|
| 1. Tiếp nhận | Sale nhận khách từ website hoặc tạo hồ sơ trực tiếp, tìm kiếm, kiểm tra trùng và liên kết tài khoản học viên. |
| 2. Mở lớp và ghi danh | Giáo vụ mở lớp, lập nội dung buổi học, duyệt giảng viên nhận lớp. Sale chọn khóa lẻ hoặc combo, chọn lớp, tạo, sửa và hủy đăng ký. |
| 3. Xếp lớp | Quản lý hàng đợi, sĩ số, xếp và chuyển lớp. Chặn đăng ký trùng khi học viên đang giữ chỗ hoặc đang học. Ngừng nhận học viên từ ngày khai giảng. |
| 4. Học và đánh giá | Giảng viên điểm danh, giao và chấm bài, nhập điểm Mid Test và Final Test. Học viên xem lịch, nộp bài, theo dõi điểm và chuyên cần. |
| 5. Xử lý học vụ | Kiểm tra điều kiện gửi nguyện vọng sau Final Test. Giáo vụ xử lý học lại, bảo lưu, quay lại học, học tiếp, cập nhật cam kết và xếp lớp tiếp theo. |

**Phần code chính** · [Sale](frontend/apps/staff-web/src/features/sales), [Giáo vụ](frontend/apps/staff-web/src/features/academic), [Giảng viên](frontend/apps/staff-web/src/features/teacher), [Học viên](frontend/apps/client-web/src/features/student-portal). Backend gồm `sales`, `training` và `student`. Đối chiếu API giai đoạn 06–10.

## Anh Đoàn · 50% · Nền tảng và các chức năng hỗ trợ

| Nhóm | Công việc |
|---|---|
| Tài khoản và phân quyền | Đăng ký, đăng nhập, OTP, khôi phục mật khẩu, quản lý phiên, hồ sơ, khóa và mở tài khoản, phân quyền hai cổng. |
| Quản trị và danh mục | Dashboard Admin, thông tin trung tâm, cơ sở, khóa học, combo, giá niêm yết và màn hình giám sát đào tạo. |
| Website công khai | Trang chủ, giới thiệu, tin tức, vinh danh, khóa học, lịch khai giảng, biểu mẫu tư vấn và chuyển thông tin khách cho Sale. |
| Thi TOEIC trực tuyến | Soạn và xuất bản đề, quản lý ảnh và audio, bảng quy đổi điểm, phòng thi, lưu tiến độ, chấm điểm và lịch sử bài thi. |
| Tiện ích và báo cáo | Vườn từ vựng, báo cáo thống kê Admin, điều hướng, thông báo, thành phần giao diện và thư viện gọi API dùng chung. |

**Phần code chính** · [Quản trị](frontend/apps/staff-web/src/features), [Website học viên](frontend/apps/client-web/src/features), [Thư viện dùng chung](frontend/packages). Backend gồm `iam`, `cms`, `courses`, `website`, `toeic`, `vocabulary` và `reports`. Đối chiếu API giai đoạn 01–05, 11–13 và phần giám sát Admin ở giai đoạn 07.

## Đạt · 20% · Kế toán, ưu đãi và học phí

| Nhóm | Công việc |
|---|---|
| Ưu đãi và tính học phí | Quản lý chương trình ưu đãi, voucher, điều kiện áp dụng và số tiền phải thu cho khóa lẻ hoặc combo. Cung cấp kết quả tính giá cho website và Sale. |
| Thu và hoàn học phí | Đối soát ghi danh, duyệt thu, xuất biên lai A4, tra cứu phiếu đủ điều kiện ở mọi kỳ. Kiểm tra ngày khai giảng và các khóa thuộc cùng lần mua combo trước khi hoàn. |
| Tiền lương | Đơn giá giảng viên theo khóa, số buổi có điểm danh, phụ cấp quản lý lớp của Giáo vụ, hoa hồng Sale theo thực thu, chi lương và khóa kỳ. |
| Chi phí và báo cáo | Quản lý chi phí, sổ quỹ, tổng hợp doanh thu, hoàn tiền, lương, lợi nhuận theo kỳ và cơ sở, xuất báo cáo PDF. |

**Phần code chính** · [Kế toán](frontend/apps/staff-web/src/features/accounting) và phần ưu đãi trong [Quản lý khóa học](frontend/apps/staff-web/src/features/courses). Backend gồm `accounting` và `promotions`. Đối chiếu API giai đoạn 14 và các nghiệp vụ giá ở giai đoạn 04–06.

## Phối hợp và kiểm thử liên thông

| Tình huống | Phân công | Kết quả cần kiểm tra |
|---|---|---|
| Khách gửi yêu cầu tư vấn | Anh Đoàn xử lý biểu mẫu, Công xử lý tiếp nhận | Khách xuất hiện trong danh sách chờ của Sale. Sau khi nhận, hồ sơ thuộc đúng người phụ trách. |
| Đăng ký có ưu đãi | Anh Đoàn quản lý giá niêm yết, Đạt tính ưu đãi, Công lưu ghi danh | Giá sau ưu đãi trên màn hình xác nhận của Sale khớp số tiền chờ duyệt bên Kế toán. |
| Lớp đến ngày khai giảng | Công kiểm tra điều kiện tuyển sinh, anh Đoàn cập nhật website, Đạt kiểm tra điều kiện hoàn | Từ 00 giờ ngày khai giảng theo giờ Việt Nam, lớp ngừng nhận đăng ký và phiếu liên quan không còn được hoàn. |
| Hoàn tiền trước khai giảng | Đạt ghi phiếu hoàn và hủy ghi danh trong cùng giao dịch. Công kiểm tra các danh sách liên quan | Học viên mất quyền vào lớp, tên biến mất khỏi danh sách lớp của giảng viên và danh sách đăng ký của Sale. Kế toán vẫn tra được phiếu thu và hoàn. |
| Chốt lương | Công cung cấp dữ liệu điểm danh, lớp quản lý và Sale phụ trách. Đạt tính và chốt lương | Đối chiếu được từng khoản lương với buổi dạy, lớp phụ trách và phiếu đã duyệt. |
| Kết thúc khóa | Công phụ trách điểm cuối khóa và nguyện vọng. Anh Đoàn phụ trách điểm thi TOEIC trực tuyến | Điểm thi thử trực tuyến không tự mở nguyện vọng. Kiểm tra bốn lựa chọn trước và sau khi giảng viên nhập Final Test. |

Khi một lỗi liên quan nhiều vai trò, người phụ trách thao tác phát sinh lỗi chủ trì kiểm tra và phối hợp với người phụ trách dữ liệu đầu vào. Các thay đổi dùng chung được đối chiếu với [tổng quan API](frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md), [YAML từng giai đoạn](frontend/docs/api-contract/phases) và [các module backend](backend/src/main/java/englishcenter/modules).
