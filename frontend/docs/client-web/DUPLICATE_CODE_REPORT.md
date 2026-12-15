# BÁO CÁO PHÂN TÍCH MÃ TRÙNG LẶP & RANH GIỚI MODULE (DUPLICATE CODE REPORT)

Tài liệu này rà soát tất cả các thành phần có tên gọi hoặc chức năng tương đồng trong codebase **English Center**, phân loại rõ trường hợp nào là **trùng lặp dư thừa cần hợp nhất/xóa bỏ** và trường hợp nào là **tách biệt có chủ đích theo ranh giới miền nghiệp vụ (Bounded Context)**.

---

## 1. CÁC TRÙNG LẶP DƯ THỪA ĐÃ ĐƯỢC HỢP NHẤT HOẶC LOẠI BỎ

| Hạng mục trùng lặp | Các file / Đường dẫn liên quan | Vấn đề trước khi xử lý | Hành động đã thực hiện |
| --- | --- | --- | --- |
| **Route Lịch sử bài làm bị nhân đôi** | `/test-history` vs `/student/history` (`src/app/router.tsx`, `UserAccountDropdown.tsx`) | Hai URL khác nhau cùng render `TestHistoryPage` và `TestHistoryDetailPage`, làm phân tán lịch sử điều hướng và breadcrumb. | Chọn `/test-history` & `/test-history/:attemptId` làm Canonical Route duy nhất; chuyển `/student/history*` thành `<Navigate replace />`. |
| **Component thông tin & chọn cấu hình đề thi thế hệ cũ** | `DurationSelector.tsx`, `PartSelector.tsx`, `TestInfo.tsx`, `TestSummary.tsx` vs giao diện tích hợp trong `TestDetailPage.tsx` & `TestResultSummary.tsx` | Bốn component cũ trùng chức năng với bảng chọn Part/thời gian mới trong `TestDetailPage.tsx` và bảng điểm `TestResultSummary.tsx`. | Đã xóa bỏ hoàn toàn 4 component cũ không còn sử dụng. |
| **Định nghĩa hằng số thông tin liên hệ rời rạc** | `branches.ts`, `jobs.ts`, `studentPortalMockData.ts` vs `src/config/center-info.ts` | Hotline và tên cơ sở được gõ lặp lại thủ công dẫn tới lệch tên cơ sở (`Cầu Giấy` vs `Hà Đông`). | Đã hợp nhất tham chiếu về `centerInfo` và mảng chuẩn `branches` / `courses`. |
