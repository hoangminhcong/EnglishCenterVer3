# BÁO CÁO KIỂM KÊ MÃ NGUỒN & PHÂN TÍCH ĐỒ THỊ PHỤ THUỘC (CODEBASE AUDIT)

- **Dự án:** English Center (`frontend`)
- **Điểm khởi phát phân tích (Entry Point):** `src/main.tsx` -> `src/app/App.tsx` -> `src/app/router.tsx`
- **Phương pháp:** Quét toàn bộ cây thư mục `src/` bằng trình phân tích đồ thị import tĩnh (`import` / `export ... from` / `lazy(() => import(...))`), đối chiếu với Git working tree (không tự động commit/push).

---

## 1. THỐNG KÊ TỔNG QUAN MÃ NGUỒN TRƯỚC & SAU KHI DỌN DẸP

| Chỉ số kiểm kê | Trước khi dọn dẹp | Sau khi dọn dẹp & chuẩn hóa |
| --- | --- | --- |
| Tổng số file trong `src/` | `184` files | `179` files |
| Số file kết nối trực tiếp vào đồ thị chạy từ `src/main.tsx` | `174` files | `178` files |
| Số file mồ côi / không bao giờ được gọi (`Unreachable`) | `10` files (`5` component cũ + `4` file barrel `index.ts` bị bỏ quên + `1` ambient type) | **`1` file duy nhất** (`src/vite-env.d.ts` — file khai báo kiểu môi trường của trình biên dịch Vite, bắt buộc giữ) |
| Số file CSS toàn cục | `1` (`src/index.css`) | `1` (`src/index.css`) |
| Số lần xuất hiện thương hiệu cũ (`HMC TOEIC` / `Zenlish`) trong UI & code | `28+` vị trí | **`0` vị trí** |

---

## 2. Cấu trúc hiện tại của `src/` (198 tệp)

Số liệu ở mục 1 ghi nhận lần kiểm kê trước. Danh sách dưới đây phản ánh cấu trúc sau khi dọn mã nguồn.

- Tại thư mục gốc `src/` có `App.tsx`, `main.tsx`, `index.css` và `vite-env.d.ts`.
- `src/app/` (4 tệp)
- `src/components/` (6 tệp)
- `src/config/` (1 tệp)
- `src/hooks/` (3 tệp)
- `src/layouts/` (10 tệp)
- `src/pages/` (5 tệp)
- `src/services/` (7 tệp)
- `src/utils/` (3 tệp)
- `src/features/` (155 tệp)
  - `src/features/about/` (17 tệp)
  - `src/features/articles/` (11 tệp)
  - `src/features/auth/` (12 tệp)
  - `src/features/consultation/` (5 tệp)
  - `src/features/courses/` (17 tệp)
  - `src/features/learning-materials/` (4 tệp)
  - `src/features/schedules/` (12 tệp)
  - `src/features/student-news/` (5 tệp)
  - `src/features/student-portal/` (23 tệp)
  - `src/features/test-online/` (32 tệp)
  - `src/features/vocabulary/` (17 tệp)

---

## 3. PHÂN TÍCH NGUYÊN NHÂN GỐC RỄ: TẠI SAO GIAO DIỆN CŨ / TÊN CŨ / DỮ LIỆU CŨ TỪNG XUẤT HIỆN LẠI?

Qua kiểm tra toàn bộ luồng nạp module, router và bộ nhớ trình duyệt, đội ngũ xác định **3 nguyên nhân chính**:

1. **Bộ nhớ đệm `localStorage` giữ lại bản ghi Mock thế hệ cũ (Nguyên nhân lớn nhất gây hiện lại dữ liệu cũ):**
   - Các dịch vụ `attemptService.ts`, `studentPortalMockData.ts` và `authService.ts` lưu dữ liệu giả lập vào `localStorage` của trình duyệt. Khi cấu trúc đề thi hoặc email/tên thương hiệu trong code được sửa nhưng khóa lưu trữ (`storage key`) không tăng phiên bản, trình duyệt vẫn ưu tiên đọc JSON cũ đã lưu từ phiên trước.
   - **Cách khắc phục triệt để:** Nâng phiên bản toàn bộ khóa lưu trữ sang chuẩn mới (`ec_toeic_test_seeded_v5`, `ec_portal_submissions_v2_*`, `ec_portal_support_requests_v2_*`) và tự động chuẩn hóa trường dữ liệu qua `normalizeQuestionMedia`.
2. **Tồn tại 2 đường dẫn Router song song cho cùng một màn hình Lịch sử bài làm:**
   - `/student/history` và `/test-history` từng cùng trỏ tới `TestHistoryPage`, khiến menu tài khoản (`UserAccountDropdown`) dẫn người dùng vào một URL khác với các nút điều hướng nội bộ trong trang kết quả thi.
   - **Cách khắc phục triệt để:** Hợp nhất về đường dẫn chuẩn `/test-history` và `/test-history/:attemptId`, chuyển `/student/history*` thành `<Navigate replace />`.
3. **Phân mảnh nguồn thương hiệu giữa các đợt phát triển tính năng:**
   - Phần khung Website ban đầu đọc từ `src/config/center-info.ts` (`English Center`), nhưng các trang xây dựng bổ sung sau (`StudentLayout`, `AuthPage`, `TestListPage`, `TestResultSummary`) lại viết cứng chuỗi `"HMC TOEIC"` trực tiếp trong JSX.
   - **Cách khắc phục triệt để:** Quy chiếu toàn bộ về `centerInfo` và chuẩn hóa thống nhất thương hiệu `English Center` trên mọi file.
