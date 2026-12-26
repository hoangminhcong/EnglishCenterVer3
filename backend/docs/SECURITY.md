# Xác thực và phân quyền

## Luồng đăng nhập

[Phase 01](../../frontend/docs/api-contract/phases/phase-01-auth.yaml) phục vụ cả hai portal. Đăng nhập bằng username hoặc email, phân biệt portal bằng trường `portal`. Khi mật khẩu đúng nhưng sai cổng, API trả 403 với mã `PORTAL_MISMATCH`. Đăng ký thông thường tạo tài khoản, gán role STUDENT, tạo hồ sơ và cấp phiên trong cùng transaction. Nếu email trùng khách hàng đã ghi danh và chưa liên kết, API #2 lưu đăng ký tạm rồi trả 202 khi SMTP đã nhận thư. API #138 kiểm tra liên kết một lần và ghi danh trước khi tạo tài khoản, gắn lớp và cấp phiên. SMTP từ chối gửi thư xác nhận thì API #2 trả 503 để người dùng có thể đăng ký lại.

API #9 chỉ gửi liên kết đặt lại mật khẩu cho tài khoản ACTIVE không bắt buộc đổi mật khẩu lần đầu. Trả 404 `ACCOUNT_NOT_FOUND` nếu chưa có tài khoản, kể cả đã ghi danh hoặc đang chờ kích hoạt. Người gọi có thể phân biệt email đã đăng ký từ phản hồi này. Tài khoản không đủ điều kiện trả 403. API #9 không thay đổi mã xác nhận đăng ký. API #10 chỉ thay mật khẩu tài khoản hiện có. Chỉ API #138 xác nhận đăng ký tạm.

Khi đăng nhập CLIENT bằng email chưa có tài khoản, API #1 trả 401 `ACCOUNT_NOT_FOUND`. Phản hồi này cho phép phân biệt email chưa đăng ký với trường hợp sai mật khẩu, không cho biết khách đã ghi danh hay chưa.

Nhân sự được cấp mật khẩu tạm nhận `mustChangePassword=true`, access token rỗng và không có cookie mới. API đổi mật khẩu lần đầu kiểm tra lại mật khẩu tạm trước khi kích hoạt phiên. Trường `challengeId` của giao diện cũ chỉ mang username để tạo trường `identifier`, không có giá trị xác thực riêng.

Mật khẩu mới dùng BCrypt. Với mật khẩu Unicode dài hơn 72 byte, backend dùng PBKDF2 để tránh cắt ngắn mật khẩu. Có hỗ trợ hash BCrypt hiện có không kèm tiền tố. Tài khoản demo lưu trên trình duyệt không tự chuyển thành tài khoản PostgreSQL.

## Quản trị tài khoản

[Phase 02](../../frontend/docs/api-contract/phases/phase-02-admin-accounts-roles.yaml) dùng phiên STAFF có vai trò ADMIN, phạm vi ALL và quyền tương ứng với từng API. Ma trận 5 vai trò chỉ đọc từ PostgreSQL. Cấp vai trò ADMIN yêu cầu thêm `accounts.grant_admin`.

- Trang `/accounts` quản lý nhân sự và giám sát học viên. Chỉ tài khoản nhân sự mới có thể được tạo, sửa hồ sơ hoặc cấp lại mật khẩu qua trang này. Quản trị viên dùng hồ sơ cá nhân để đổi mật khẩu của mình và không thể tự khóa hoặc tự hạ quyền.
- Mật khẩu tạm chỉ xuất hiện trong phản hồi tạo hoặc cấp lại. Giao diện giữ mật khẩu trong hộp thoại đến khi đóng. Người nhận phải đổi mật khẩu trước khi nhận phiên đăng nhập. Nếu mất mật khẩu tạm, quản trị viên cần cấp lại.
- Khóa hoặc cấp lại mật khẩu sẽ thu hồi mọi phiên và vô hiệu liên kết khôi phục cũ. Mở khóa chỉ áp dụng cho trạng thái LOCKED. Thay đổi vai trò sẽ thu hồi các phiên khác để tải lại quyền. Phạm vi dữ liệu được cố định theo vai trò (`ADMIN`/`ACADEMIC`/`ACCOUNTANT`: `ALL`, `SALES`/`TEACHER`: `OWN`).
- Các thao tác ghi dùng transaction và ghi `account_audit_logs`. Form chỉnh sửa và khóa/mở khóa gửi `user_accounts.version`. Khi gặp 409 do dữ liệu thay đổi, tải lại tài khoản và kiểm tra lại trước khi xác nhận. Hồ sơ cá nhân Phase 01 có phiên bản riêng ở `employee_profiles.version`.

## Phiên và cookie

| X-Portal | Cookie HttpOnly |
| --- | --- |
| CLIENT | `ec_refresh_client` |
| STAFF | `ec_refresh_staff` |

- JWT HS256 mang user ID, session ID và portal, có hạn tối đa 15 phút. Backend kiểm tra phiên, trạng thái ACTIVE, hồ sơ và quyền hiện tại từ DB trên mỗi yêu cầu Bearer. Cookie lưu refresh token riêng cho từng portal.
- Mặc định cookie tồn tại trong phiên trình duyệt, hạn phía server là 24 giờ. Chọn ghi nhớ khi đăng nhập để nhận cookie 7 ngày. Token có tiền tố `s.` dành cho cookie phiên. Cả hai loại đều có 32 byte ngẫu nhiên. Cột `auth_sessions.refresh_token_hash` lưu SHA-256 dạng hex của toàn bộ token.
- POST refresh và logout gửi header X-Portal cùng cookie. Trình duyệt chỉ được gửi header này từ origin khác sau khi CORS preflight thành công. Giữ danh sách origin tin cậy cụ thể. Cookie dùng SameSite=Strict, Path=/api/v1/auth và Secure trên production. Dùng cùng site cho portal và API.
- Refresh thay hash trong transaction, giữ nguyên hạn phiên. Chỉ một yêu cầu được dùng mỗi token. Hai portal dùng [API client](../../frontend/packages/api-client/src/auth/portalAuth.ts) lưu JWT trong bộ nhớ, gộp yêu cầu gia hạn đồng thời và thử lại một lần sau 401. Khi refresh bị từ chối, người dùng đăng nhập lại.
- Đăng xuất thu hồi phiên theo cookie và xóa cookie tương ứng. Đổi mật khẩu thu hồi mọi phiên khác. Đặt lại qua email thu hồi tất cả phiên. Mã reset dùng một lần, lưu hash trong DB và hết hạn sau 15 phút. Link mới vô hiệu hóa link cũ. Hệ thống gửi email sau khi transaction thành công.
- GET và PATCH hồ sơ chỉ dành cho chính nhân sự đã xác thực. PATCH dùng version của employee_profiles để phát hiện thay đổi đồng thời. Trả 409 khi phiên bản cũ.

## Chạy local

1. Chuẩn bị PostgreSQL theo [hướng dẫn DB](DATABASE.md), gồm seed vai trò và quyền. Cấu hình `backend/.env` dựa vào [mẫu](../.env.example). Tài khoản nhân sự cần có user_accounts, employee_profiles và một role phù hợp trong user_role_assignments.
2. Trong thư mục gốc chạy `.\backend\mvn25.ps1 spring-boot:run`. Trong terminal khác, vào `frontend` và chạy `npm run dev`. Client ở `http://127.0.0.1:5173`, staff ở `http://127.0.0.1:5174`. Vite chuyển tiếp /api/v1 sang `http://127.0.0.1:8080`.
3. Để gửi thư qua Gmail, đặt SMTP_USERNAME, SMTP_PASSWORD (mật khẩu ứng dụng) và CLIENT_WEB_URL cho trang nhận link. Mặc định dùng smtp.gmail.com cổng 587, yêu cầu STARTTLS. Với tài khoản đủ điều kiện, API #9 trả 503 nếu thiếu cấu hình hoặc SMTP báo lỗi và chỉ trả 200 sau khi SMTP tiếp nhận thư. Log gửi thư chỉ ghi loại thao tác và loại lỗi khi có. SMTP chấp nhận thư chưa đảm bảo thư vào hộp thư chính.
4. Khi triển khai, cấu hình DB_URL dạng JDBC, DB_USERNAME, DB_PASSWORD và JWT_SECRET_BASE64 từ ít nhất 32 byte ngẫu nhiên. Dev tạo khóa tạm nếu thiếu. Đặt CLIENT_WEB_URL là origin HTTPS của client và CORS_ALLOWED_ORIGINS theo hai portal. Dùng reverse proxy cùng site cho /api/v1 hoặc đặt VITE_API_BASE_URL gồm /api/v1 khi build từng portal.

## Tư vấn và ghi danh

- Các API #94–107 yêu cầu phiên STAFF, vai trò SALES và quyền theo từng thao tác. Backend lấy chủ hồ sơ từ phiên. Sale chỉ thao tác với khách và đăng ký mình phụ trách. Danh sách khách web chưa có người nhận được chia sẻ. Lệnh nhận cập nhật có điều kiện, chỉ một người có thể nhận thành công.
- Quyền tra cứu trùng áp dụng trên toàn bộ khách hàng và chỉ trả hai cờ trùng email, số điện thoại. Khóa và combo đang hoạt động dùng chung cho tư vấn. Danh sách lớp #91 dành cho Sale có `sales.courses.view` hoặc Admin có `training.view` và phạm vi ALL.
- Sale xác nhận email khi nhận khách từ website hoặc thêm khách thủ công. Khi ghi danh hồ sơ chưa liên kết, backend yêu cầu email và chỉ ghép với đúng một tài khoản học viên CLIENT đang hoạt động có email khớp, bỏ qua hoa thường và khoảng trắng hai đầu. Không dùng tên hoặc số điện thoại để ghép. Hồ sơ đã liên kết giữ nguyên chủ khi sửa thông tin liên hệ. Mã học viên từ giao diện dùng để xác nhận kết quả đã xem trước. API #33 lấy mã hồ sơ từ phiên CLIENT của chính học viên.
- #101, #104–106 và xếp lớp từ hàng đợi (#118–119) kiểm tra cả lớp đã xếp và lớp đang học trên toàn hệ thống. Chỉ báo xung đột, không trả thông tin lớp hoặc khách hàng ngoài phạm vi. Khi lưu, khóa theo học viên, khách hàng và email chuẩn hóa trong giao dịch rồi kiểm tra lại. Tạo mới không được dùng `registrationId` do client gửi để bỏ qua kiểm tra.
- Khi ghi danh, khóa lớp trước khi đếm chỗ, đối chiếu phiên bản gói học và tính học phí từ danh mục. `Idempotency-Key` tùy chọn cho #105 có phạm vi theo người gửi và API trong 24 giờ. Cùng khóa và nội dung trả kết quả cũ. Cùng khóa khác nội dung trả 409. Ghi danh và lưu kết quả nằm trong cùng transaction.

## Lớp học, giáo trình và lịch giảng

- #89–90 yêu cầu phiên STAFF của ADMIN có phạm vi ALL và quyền `training.view`. #108–113 yêu cầu ACADEMIC với phạm vi ALL và quyền xem, tạo, duyệt lớp hoặc quyền nội dung khóa tương ứng.
- #121–125 yêu cầu TEACHER có phạm vi OWN. Backend lấy mã nhân viên từ phiên. Tổng quan, danh sách lớp đã nhận, lịch và kế hoạch chỉ truy vấn lớp của người đăng nhập. Tab OPEN giới hạn ở lớp còn nhận giảng viên và chỉ ghép đơn của chính người xem.
- Nộp và duyệt đơn đều khóa dòng lớp trước khi kiểm tra. Khi phân công, backend xác minh đơn thuộc lớp, tài khoản giảng viên còn hoạt động và lịch không trùng. Chỉ một đơn được duyệt. Duyệt lớp và cập nhật buổi giáo trình kiểm tra phiên bản. Khóa dòng khóa học khi sửa giáo trình để kiểm soát trùng số buổi và số buổi tối đa.

- #114–120 yêu cầu phiên STAFF của ACADEMIC có phạm vi ALL và đúng quyền tương ứng (`students.view`, `class-placement.view`, `class-placement.assign`, `student-status.manage`, `classes.transfer_students`). Sửa cam kết kiểm tra `placement_queue.version`; duyệt bảo lưu kiểm tra `student_academic_requests.version` (`requestVersion`). Xác nhận xếp lớp (#119) khóa dòng hàng đợi, ghi danh cũ và lớp đích, hỗ trợ `Idempotency-Key` 24 giờ trong `idempotency_keys`; chuyển lớp (#120) ghi `class_transfer_history` trong cùng transaction.
- #126–134 yêu cầu phiên STAFF của TEACHER có phạm vi OWN cùng đúng quyền (`attendance.view`/`create`/`update`, `assignments.view`/`create`/`update`/`grade`, `grades.view`/`create`/`update`). Mọi thao tác đọc/ghi đều xác minh lớp hoặc buổi học/bài tập/bảng điểm thuộc `employee_id` của giảng viên đang đăng nhập, khóa dòng mục tiêu (`FOR UPDATE`) khi cập nhật, kiểm tra `version` (trả `409` khi xung đột hoặc trùng khóa) và ghi nhật ký thay đổi vào `attendance_audit_logs` / `grade_audit_logs`.
- #33–35 yêu cầu phiên CLIENT của STUDENT có phạm vi CLIENT và `student_id` hợp lệ. Nộp bài tập (#34) kiểm tra ghi danh đang hoạt động thuộc lớp của bài tập, chặn bài đã đóng hoặc đã xác nhận `PASS`/`COMPLETED` và áp dụng optimistic locking (`version`). Gửi yêu cầu học vụ (#35) khóa dòng ghi danh của chính học viên, kiểm tra đó là ghi danh hiện tại của #33 và đã có điểm `FINAL` trong `official_exam_grades` đúng lớp, đúng ghi danh. API chặn đơn `PENDING` trùng loại và đồng bộ nguyên tử vào `placement_queue`.
- #74–87 yêu cầu phiên STAFF của ADMIN có phạm vi ALL và đúng quyền tương ứng (`toeic_config.view|tests.view`, `toeic_config.create`/`update`/`activate`, `tests.view`/`create`/`update`/`publish`). Bảng quy đổi điểm khóa dòng khi sửa/xóa/kích hoạt và chặn xóa bảng đang áp dụng hoặc đang được gắn đề. Lưu đề thi (#82) áp dụng optimistic locking (`version`), tự tách sang `toeic_test_working_drafts` nếu đề đã xuất bản/có lượt thi để bảo toàn tính bất biến của `toeic_test_versions` và khóa đáp án riêng tại `toeic_answer_keys`.
- #21–32 yêu cầu phiên CLIENT của STUDENT có phạm vi CLIENT và `student_id` hợp lệ. Các route đọc đề (#21–23) tuyệt đối không truy vấn hoặc trả về `toeic_answer_keys`. Mọi thao tác trên lượt thi (#24–32) đều lọc theo `student_id` của chính người đăng nhập, khóa dòng lượt thi (`FOR UPDATE`) khi lưu/hủy/nộp, cưỡng chế trạng thái audio phát 1 lần đơn điệu ở `toeic_attempt_audio_states` và chấm điểm hoàn toàn phía server.
- #92–93 yêu cầu phiên STAFF của ADMIN có phạm vi ALL và quyền `dashboard.view` (#92) hoặc `reports.view` (#93).
- #36–49 (cùng 2 helper `/students/me/vocabulary/lookup` và `/students/me/vocabulary/parse-text`) yêu cầu phiên CLIENT của STUDENT có phạm vi CLIENT, `student_id` hợp lệ và đang có ghi danh hợp lệ (`hasEnrollment`, không ở trạng thái `STOPPED`). Mọi truy vấn vườn từ, chậu từ, từ vựng, lịch sử Speed Review và chuỗi ngày học đều lọc cứng theo `student_id` để chặn IDOR, khóa dòng `vocab_pots`/`vocab_student_activity` (`FOR UPDATE`) khi cập nhật tiến độ và chống trùng Speed Review bằng ràng buộc duy nhất `(pot_id, attempt_id)`. Các khóa API Cerebras chỉ nạp qua biến môi trường hoặc `backend/.env` ở backend, không gửi xuống trình duyệt và không ghi vào log.

## Kế toán

- API #146–156 yêu cầu phiên STAFF, vai trò ACCOUNTANT, phạm vi ALL và đúng quyền finance.* của từng hành động trong [Phase 14](../../frontend/docs/api-contract/phases/phase-14-accounting.yaml). Admin cấp tài khoản, không mặc nhiên được đọc hoặc ghi tài chính.
- Duyệt khóa ghi danh và so phiên bản. Khi hoàn tiền, khóa ghi danh và biên lai, giữ khóa đọc trên lớp và kiểm tra ngày khai giảng theo giờ Việt Nam. Ghi phiếu hoàn và hủy ghi danh trong cùng giao dịch. Phiếu chi và hoàn dùng UUID do client sinh chống gửi lặp. Bảng lương khóa cấu hình và đối chiếu cả hai phiên bản. Không nhận số buổi, doanh thu hay tổng chi từ frontend làm căn cứ tính lương.
- Mọi chứng từ lưu người ghi và thời điểm. Xác nhận chi chỉ ghi nhận khoản đã thanh toán ngoài hệ thống.

## Các phase sau

Tiếp tục kiểm tra x-permission và x-scope theo [ma trận quyền](../../frontend/apps/staff-web/src/services/permissions/permissions.config.ts) và seed SQL. ADMIN không mặc định tác nghiệp SALES, ACADEMIC hay TEACHER. Giới hạn dữ liệu theo người dùng đã xác thực với SELF, OWN và CLIENT. Các route chưa khai báo trong SecurityConfig vẫn bị chặn.
