# Tích hợp English Center · 30/11/2026

**PARTIALLY INTEGRATED.** Hai ứng dụng đã dùng chung Express và PostgreSQL cho dữ liệu nghiệp vụ. Chrome đã xác nhận đăng nhập của sáu loại người dùng, cập nhật CMS từ Staff sang Client và gửi tư vấn gắn với khóa học thật. Những giao dịch tài chính, học vụ và thi cử phức tạp có kiểm thử API trên PostgreSQL. Phạm vi trình duyệt của từng nhóm được ghi riêng bên dưới.

## 1. Backend audit

Backend thực tế nằm tại `backend/`. Entry point `src/server.ts` chạy Express 5, middleware request ID, CORS, JSON, route, xử lý 404 và lỗi tập trung. Route chuẩn nằm dưới `/api/v1`, backend còn nhận prefix `/api`. Có 38 thư mục module, bao gồm cả service nội bộ. Router kiểm tra phiên, permission và DTO Zod trước khi controller chuyển sang service. Repository dùng SQL tham số hóa qua `pg`. Một số nghiệp vụ đọc từ view hoặc dùng chung service của module khác. [Entry point](../../../backend/src/server.ts) · [Router](../../../backend/src/routes/index.ts) · [Middleware](../../../backend/src/shared/middlewares)

Đã kiểm tra cấu trúc trên một database thử nghiệm mới sau 18 migration. Catalog có 69 bảng nghiệp vụ và một bảng theo dõi migration. Phụ lục ghi khóa chính, khóa ngoại, unique, chỉ mục unique có điều kiện, số CHECK và bảng liên quan từng module. Bộ kiểm thử tạo dữ liệu cô lập cho các quan hệ, quyền và chuyển trạng thái. Dữ liệu thực tế tại môi trường vận hành chưa được khảo sát. [Catalog PostgreSQL](../api-contract/FULLSTACK_DATABASE.md) · [Migration](../../../backend/src/db/migrations)

Cấu hình backend xác định database, host/port, danh sách origin, cookie và SMTP. Database lưu hash token và thời hạn phiên. Seed phát triển tạo dữ liệu nhận diện và tài khoản mẫu. Phần quan trọng khi triển khai được ghi ở mục 8. [Cấu hình](../../../backend/src/config/env.ts) · [Auth](../../../backend/src/modules/auth)

## 2. API mapping

[Bảng 190 phương thức và endpoint](../api-contract/FULLSTACK_MAPPING.md) đối chiếu route, adapter hiện tại, request, response, query, quyền, schema validation, mã HTTP và bảng/view được truy vấn. 188 endpoint có phản hồi thành công trong bộ kiểm thử backend. Hai danh sách còn lại, tuyển dụng nội bộ và đăng ký khóa học của Sales, trả dữ liệu qua đúng trang và đúng vai trò trong Chrome. Thao tác đọc danh sách ở đây chỉ xác minh phần đọc.

Thứ tự tích hợp theo phụ thuộc là API client và auth → tài khoản, cơ sở và khóa học → CRM, lớp, thu chi và giảng dạy → luyện thi, học liệu và CMS. Các adapter đã có nhánh HTTP khớp contract được dùng lại. Các thay đổi cần phối hợp với backend nằm ở mục 5 và 8.

| Nghiệp vụ | Ứng dụng gọi API | Nguồn PostgreSQL tiêu biểu |
|---|---|---|
| Auth, tài khoản, quyền, hồ sơ | Cả hai portal, Staff quản lý tài khoản | user_accounts, auth_sessions, roles, role_permissions, employee_profiles, student_profiles |
| Cơ sở, khóa học, học phí niêm yết | Cả hai | branches, course_catalogs, tuition_policies |
| Lớp, lịch học, giáo trình | Cả hai | classes, schedule_sessions, course_syllabus_versions |
| Lead, tư vấn, đăng ký | Client gửi, Sales và Giáo vụ xử lý | leads, course_registrations, registration_snapshots |
| Xếp lớp, ghi danh, hồ sơ học viên | Staff thao tác, Client xem của mình | enrollments, student_profiles, class_transfer_history |
| Phải thu, giao dịch, biên nhận, hoàn tiền | Accounting, Client xem tổng quan học phí | receivables, payment_transactions, payment_receipts, refund_records |
| Điểm danh, bài tập, bài nộp, sổ điểm | Giảng viên và học viên theo phạm vi | attendance_records, class_assignments, assignment_submissions, official_exam_grades |
| Study Zone, Test Online, lượt thi, kết quả | Cả hai | study_zone_exercises, test_versions, test_attempts, student_answers, test_results |
| Học liệu, tin tức, tuyển dụng, vinh danh, thông tin trung tâm | Staff biên tập, Client đọc bản công khai hoặc được phép | learning_materials, news_posts, job_posts, student_achievements, center_info |
| Dashboard và báo cáo | Staff | Tổng hợp từ ghi danh, giao dịch, điểm danh và lượt thi theo scope |

## 3. Mock data removed

- Đã tách 12 adapter Client và 14 adapter Staff có hai nguồn dữ liệu. Các thao tác nghiệp vụ trong ứng dụng gọi HTTP cả khi chạy dev. Các biến chọn mock cũ không còn điều khiển ứng dụng.
- Đã bỏ luồng đăng nhập nhân sự mô phỏng, kiểm tra mật khẩu bằng digest ở frontend, tạo dữ liệu review, bộ tính điểm TOEIC giả và việc đọc store local để dựng thông báo. Các lời nhắc hiện được tính từ dashboard hoặc danh sách mà phiên được phép đọc.
- Form tư vấn dùng danh mục khóa học của server. Thông tin liên hệ, giờ làm việc và thành tích công khai lấy từ CMS. Màn hình học liệu và biên soạn đề sử dụng URL cho tệp đính kèm.
- Khi khôi phục phiên, ứng dụng dọn các khóa phiên và digest mock đã xác định. Dữ liệu nghiệp vụ trong trình duyệt cũ không được nạp vào ứng dụng hay tự nhập vào PostgreSQL. Người dùng có thể có lịch sử thi thật trong kho cũ, vì vậy không có thao tác xóa hàng loạt lịch sử. Staff còn dùng sessionStorage để tránh vòng lặp tải lại JavaScript chunk.
- Fixture tái hiện review seed, dữ liệu giảng dạy và lịch sử trình duyệt cũ nằm dưới `tests/fixtures`. Các suite tương ứng import trực tiếp fixture. Bốn ca hồi quy mới gọi adapter ứng dụng với phản hồi HTTP kiểm soát được để kiểm tra lỗi máy chủ, nội dung HTML bất thường, phân quyền và dư liệu catalog cũ.

## 4. Backend integration completed

| Nhóm | API connected | CRUD, workflow và permission đã kiểm ở tầng backend | Bằng chứng qua trình duyệt |
|---|---|---|---|
| Auth, accounts, RBAC | Hai portal, khôi phục phiên, quản lý tài khoản | Tạo, sửa, khóa, mở khóa, reset, đổi mật khẩu, kiểm tra scope và rollback khi mail lỗi | Đăng nhập cả 5 role nhân sự và học viên, mở Accounts, reload phiên, student gọi Staff nhận 403, logout rồi /auth/me trả 401 |
| Courses, CRM | Catalog, tư vấn, lead, đăng ký | Trạng thái công khai, trùng contact, scope chủ sở hữu, luồng đăng ký | Tạo khóa học qua API Staff, chọn khóa trong form Client, gửi thành công 201, đọc lại PostgreSQL và khớp ID khóa trên lead. Sales mở danh sách đăng ký |
| Academic, ghi danh | Xếp lớp, lịch, hồ sơ, học vụ | Bộ test cạnh tranh ghế cuối, ghi danh trùng, chuyển lớp và giữ liên kết công nợ | Mở dashboard Giáo vụ, trang lớp Staff, lịch và hồ sơ Student |
| Accounting | Phải thu, thanh toán, hóa đơn và hoàn tiền theo API có sẵn | Retry thanh toán, cấp biên nhận, đối chiếu, hủy, hoàn, scope chi nhánh. Kiểm tổng thu thực và khoản phải thu riêng | Mở dashboard kế toán và học phí học viên |
| Teacher, Student Portal | Bài tập, nộp bài, điểm danh, chấm điểm, gradebook | Kiểm lớp được phân công, roster, bài nộp và lịch sử thay đổi điểm | Mở dashboard giáo viên và danh sách bài tập học viên |
| Study Zone, TOEIC | Đề, nhóm câu, audio, tiến trình, nộp, chấm, lịch sử | Bộ test kiểm phiên bản đề, phạm vi lượt thi, bảo vệ đáp án, tiến trình audio, kết quả và lịch sử. Frontend giữ bộ điều khiển Parts 1–7 | Mở thư viện đề, Study Zone, Test Online và lịch sử. Chưa thi đủ bảy phần trên Chrome |
| CMS, học liệu, báo cáo | Center info, chi nhánh, tin, việc làm, thành tích, materials, dashboard và reports | Kiểm vòng đời xuất bản, đồng ý công khai, trạng thái tài liệu, lọc và tổng hợp theo scope | Lưu bằng form CMS Staff và hộp xác nhận, Client render giá trị mới. Đã mở Jobs, trang học viên, học liệu và báo cáo |

Backend test bao phủ cả lệnh ghi, chuyển trạng thái, validation và từ chối truy cập. Mỗi màn hình mở trong Chrome chỉ chứng minh thao tác và endpoint thực sự được gọi ở màn đó. [Bộ test nghiệp vụ](../../../backend/tests/modules) · [Bằng chứng từng endpoint](../api-contract/FULLSTACK_MAPPING.md)

## 5. Modules not integrated

| Phần | Mức | Giao diện hiện tại | Việc cần phía backend hoặc vận hành |
|---|---|---|---|
| Upload tệp học liệu, audio và ảnh đề lên kho tệp | E cho upload nhị phân | Nhập URL, lưu metadata qua API hiện có | Nếu cần chọn tệp từ máy, thiết kế lưu trữ, quyền đọc, giới hạn và vòng đời tệp |
| Danh mục phòng ban để chọn khi tạo/sửa hồ sơ nhân sự | E cho lookup | Nhập mã phòng ban của trung tâm. Backend kiểm tra mã và loại hồ sơ khi lưu | Bổ sung lookup có quyền đọc với mã, tên, loại hồ sơ và trạng thái nếu cần dropdown động |
| Giới thiệu dài của trung tâm trên website | C | CMS Staff lưu intro. Phần công khai hiển thị các thuộc tính thực có trong response | Thêm intro vào DTO công khai và cập nhật contract nếu cần xuất bản trường này |
| Di chuyển lịch sử thi từng được lưu cục bộ | E cho import lịch sử | Test History lấy dữ liệu máy chủ. Lịch sử cũ trên thiết bị chưa được nhập | Cần quy tắc chứng minh chủ sở hữu và xác minh kết quả trước khi thiết kế migration |

## 6. Authentication & authorization

Hai portal gửi cookie với `credentials: include`. Cookie host-only, path `/`, HttpOnly, SameSite=Lax, bật Secure ở production. Sau đăng nhập, Client kiểm tra `/auth/me`; Staff đọc phiên do API cấp. Cả hai kiểm tra lại khi tab nhận focus. 401 xóa phiên trong bộ nhớ, 403 được xử lý theo quyền, lỗi mạng hoặc 5xx khi khôi phục được báo cho người dùng. Frontend không lưu bearer hay mật khẩu.

Backend phân biệt origin nhân sự, loại tài khoản, hồ sơ, permission và scope. Student dùng các route `/students/me/*`. Test Online có cookie riêng cho khách và backend kiểm tra chủ sở hữu lượt thi. Guard giao diện dựa trên phiên server. Admin có danh sách quyền cụ thể. Ở lượt kiểm Chrome, mỗi dashboard phòng ban được mở với chính role đó. [Auth controller](../../../backend/src/modules/auth/auth.controller.ts) · [RBAC](../../../backend/src/shared/middlewares/rbac.middleware.ts)

## 7. Build & testing

| Kiểm tra | Client | Staff | Backend |
|---|---|---|---|
| TypeScript | Đạt | Đạt | Đạt |
| Lint | Đạt, không cảnh báo | Đạt, không cảnh báo | package.json chưa có script lint |
| Build | Vite đạt | Vite đạt | tsc đạt |
| Test tự động | 18/18 | 17/17 | 129/129, PostgreSQL thật, 0 skip |
| Runtime | Chrome, bản build | Chrome, bản build, 5 role | Express thật, database đã migrate |
| Tích hợp | Đọc dữ liệu CMS, gửi tư vấn, portal và ba khu học liệu/luyện thi | Auth, CMS, catalog, dashboard, lookup và báo cáo | Theo dõi method, route, mã HTTP và bảng SQL trên bộ test |

Các lệnh tại `frontend/` là `npm run typecheck`, `npm run lint`, `npm run build` và `npm test`. Tại `backend/` dùng `npm run typecheck`, `npm run build` và `npm test` với `TEST_DATABASE_URL` trỏ vào PostgreSQL thử nghiệm. Chrome dùng profile mới, hai origin riêng, Express cùng database và tài khoản thử nghiệm. Các luồng được kiểm không phát sinh JavaScript exception hay console.error. Việc gửi email thật, chất lượng ảnh từ CDN, HTTPS sản xuất và phát audio trên thiết bị di động chưa được nghiệm thu.

## 8. Remaining issues

Các đề xuất backend dưới đây cần được chủ sở hữu backend duyệt.

| Mức | Phát hiện và vị trí | Thay đổi, ảnh hưởng |
|---|---|---|
| Critical | Chưa ghi nhận trong phạm vi đã kiểm | Theo dõi lại với cấu hình triển khai thực |
| High | Seed phát triển có thông tin đăng nhập cố định và ghi lại password hash khi gặp tài khoản cùng username | Chặn seed tài khoản mẫu trên production và tách bootstrap quyền khỏi cấp tài khoản. Ảnh hưởng lệnh seed và quy trình cấp tài khoản ban đầu. [Seed](../../../backend/src/db/seeds/seed.ts) |
| High | Login đặt HttpOnly cookie và còn trả cùng token trong JSON. Client và Staff chỉ cần cookie | Đề xuất profile trả lời riêng cho trình duyệt, kiểm kê caller dùng Bearer trước khi đổi response. Ảnh hưởng login và cấp phiên sau đổi mật khẩu đầu tiên. [Auth service](../../../backend/src/modules/auth/auth.service.ts) |
| Medium | Middleware CORS thiết lập allowlist và SameSite=Lax cho cookie. Chưa có bước từ chối origin lạ chung cho các lệnh thay đổi trạng thái | Chốt origin production, reverse proxy và chính sách CSRF với backend. Kiểm tra caller ngoài trình duyệt khi áp dụng. [App](../../../backend/src/app.ts) · [Cookie](../../../backend/src/shared/utils/response.ts) |
| Medium | Chưa nghiệm thu giao dịch tiền, nhập điểm và toàn bộ kỳ thi bằng thao tác trình duyệt trên dữ liệu gần vận hành | Backend có regression database cho từng workflow. Cần UAT UI với tài khoản nghiệp vụ, dữ liệu liên quan và audio thật |
| Medium | SMTP, cấu hình reset link và hostname triển khai còn phụ thuộc vận hành | Xác minh email tới hộp thư nhận thử ở staging, expiry và link đúng portal. [Mail](../../../backend/src/modules/mail/mail.service.ts) |
| Low | Một số nhãn tiến độ “planned/partial” và dòng x-frontend trong YAML thuộc thời điểm đặc tả | Dùng phụ lục đối chiếu route hiện hành để cập nhật đặc tả trong đợt bảo trì backend |

## 9. Final integration score

Điểm là đánh giá kỹ thuật trên môi trường thử nghiệm. Mức 10 cần đủ contract, UI, lỗi, phạm vi dữ liệu và kiểm thử workflow thực tế.

| Tiêu chí | Điểm/10 | Căn cứ |
|---|---:|---|
| Backend Compatibility | 9 | Hai ứng dụng dùng chung 190 route đã đối chiếu, còn thiếu một số capability |
| Client Integration | 9 | Form, portal, học liệu và CMS chạy qua HTTP, chưa UAT toàn bộ đề thi |
| Staff Integration | 8 | Năm vai trò và các dashboard hoạt động, còn thiếu lookup phòng ban |
| Authentication | 8 | Đã kiểm cookie, restore, logout và sai cổng. JSON login vẫn có token |
| Authorization | 9 | Guard server, scope và ownership có kiểm thử tích cực và từ chối |
| Data Consistency | 9 | Đã đọc lại DB sau ghi và kiểm tra xung đột trong các transaction |
| Business Workflows | 8 | Hai luồng xuyên portal đã nghiệm thu. Một số luồng chỉ được chạy đầy đủ ở API |
| API Contracts | 8 | DTO và SQL có đối chiếu, tài liệu lịch sử cần đồng bộ |
| Error Handling | 8 | Phân biệt rỗng, validation, lỗi kết nối và lỗi quyền. Chưa thử mọi lỗi trên từng màn |
| Testing | 8 | 164 test đạt và có kiểm Chrome. Còn thiếu thiết bị di động, SMTP thật và UAT nghiệp vụ |

## 10. Final verdict

**PARTIALLY INTEGRATED.** Bản hiện tại đủ để tiếp tục phát triển fullstack với dữ liệu chung và kiểm thử trên staging. Các mục upload, danh mục phòng ban, lịch sử cũ và các điều kiện phát hành ở mục 8 cần quyết định riêng trước khi nghiệm thu vận hành.
