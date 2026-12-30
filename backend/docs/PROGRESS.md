# Tiến độ English Center V3

Đã triển khai Phase 00–14. Hợp đồng đã ghi nhận **156 API**, gồm theo dõi lớp học, ưu đãi khóa học và kế toán. Hai portal đọc dữ liệu nghiệp vụ qua HTTP. Dữ liệu giả lập phục vụ kiểm thử được tách riêng trong thư mục `tests` của mỗi portal.

| Phase | Phạm vi | API đã triển khai ở backend |
| --- | --- | ---: |
| 01 | Xác thực và hồ sơ | 12/12 |
| 02 | Tài khoản và vai trò | 7/7 |
| 03 | CMS và media | 12/12 |
| 04 | Khóa học, combo và ưu đãi | 11/11 |
| 05 | Website công khai | 13/13 |
| 06 | Sales CRM | 14/14 |
| 07 | Lớp và giáo trình | 9/9 |
| 08 | Học viên và xếp lớp | 7/7 |
| 09 | Portal giảng viên | 15/15 |
| 10 | Portal học viên | 3/3 |
| 11 | Cấu hình và soạn đề TOEIC | 14/14 |
| 12 | Thi TOEIC và báo cáo | 14/14 |
| 13 | Vườn Từ | 14/14 |
| 14 | Kế toán | 11/11 |

## Chọn ưu đãi khi ghi danh (#101, #104–106)

- Ở bước 2, Sale chọn trong danh sách chương trình còn hiệu lực, còn lượt và có lớp phù hợp. Với nhóm, Sale chọn tay và nhập số người trên từng hồ sơ. Bước 3 lọc lớp và bước 4 xác nhận lại học phí. Voucher vẫn cần mã hợp lệ.
- Cập nhật [YAML Phase 06](../../frontend/docs/api-contract/phases/phase-06-sales-crm.yaml) và [API contract](../../frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md). Dùng lại schema 015 và 145 API hiện có. Không có liên kết tự động giữa các thành viên nhóm.
- Java 25 `verify` đạt 60/60, staff 24/24 và client 32/32. Lint và build thành công. Đã kiểm tra giao diện 1440 px và 390 px, lọc ưu đãi, ghi danh hai người, kiểm tra hạn mức từng người, trả suất khi hủy trên PostgreSQL riêng.

## Ưu đãi khóa học (#140–145)

- Admin quản lý ưu đãi trong tab thứ ba ở Quản lý khóa học. Web công khai hiển thị giá tự động trên danh sách, chi tiết khóa và lịch khai giảng. Sale kiểm tra mã và số người trong nhóm ở bước xác nhận. Xem [quy tắc tính học phí](../../frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md#học-phí-sau-ưu-đãi).
- Migration [015](../../database/migrations/015_course_promotions.sql) bổ sung chương trình, liên kết khóa và combo, lịch sử áp dụng. Ghi danh chốt học phí sau giảm trong cùng giao dịch với giữ suất. Hủy ghi danh trả suất và giữ lịch sử. Dashboard và báo cáo cộng học phí đã chốt. Chưa theo dõi số tiền đã đóng.
- Java 25 `verify` đạt 58/58 trên PostgreSQL riêng được tạo từ 15 migration. Kiểm tra thêm trên bản sao dữ liệu với hai yêu cầu cùng lấy suất cuối, gửi lại yêu cầu, hủy ghi danh và đối chiếu báo cáo. Client đạt 32/32 và staff đạt 24/24, lint và build thành công. Đã kiểm tra hai portal bằng Chrome và đối chiếu YAML với 145 API.
- Đã áp dụng và xác thực migration 015 trên PostgreSQL local. Học phí của các ghi danh cũ giữ nguyên. Chưa thêm chương trình mẫu vào dữ liệu đang dùng.

## Liên kết lớp theo email Sale xác nhận

- Bấm “Tư vấn” nhận khách từ web và mở ngay form cập nhật. Sale kiểm tra email như khi thêm khách thủ công. API #104 và #105 yêu cầu email cho hồ sơ chưa liên kết và chỉ đối chiếu email tài khoản học viên đang hoạt động. Giữ nguyên chủ của hồ sơ đã liên kết.
- Nếu đã có tài khoản, menu học viên cập nhật khi mở và mỗi 15 giây khi đang mở ở tab hiển thị. Nếu chưa có tài khoản, đăng nhập bằng email ở client trả 401 `ACCOUNT_NOT_FOUND`. Học viên đăng ký đúng email và mở liên kết xác nhận để vào lớp. Đã cập nhật YAML Phase 01, Phase 06 và API contract.
- Java 25 `clean verify` đạt 48/48, gồm các test dùng PostgreSQL tạm. Frontend đạt 30/30 client và 24/24 staff, lint và build thành công. Đã kiểm tra 14 tệp YAML, 138 operationId riêng biệt. Thử nghiệm dùng email giả lập, chưa triển khai lên VPS hay thay đổi dữ liệu thực.

## Xác nhận đăng ký và khôi phục mật khẩu học viên

- Với email đã ghi danh nhưng chưa có tài khoản, API #2 gửi thư kích hoạt và trả 202 sau khi SMTP tiếp nhận. Client chỉ nhắc kiểm tra hộp thư và Thư rác. API #138 dùng liên kết xác nhận một lần để tạo tài khoản, gắn lớp và cấp phiên.
- API #9 trả 404 `ACCOUNT_NOT_FOUND` nếu chưa có tài khoản, kể cả đã ghi danh hoặc đang chờ kích hoạt. Không gửi thư và không thay đổi liên kết kích hoạt. Tài khoản không đủ điều kiện trả 403. Với tài khoản hợp lệ, API trả 200 sau khi SMTP nhận thư. Lỗi cấu hình hoặc lỗi gửi trả 503 `MAIL_UNAVAILABLE`. API #10 chỉ đổi mật khẩu của tài khoản đã tạo, dùng liên kết mới nhất một lần trong 15 phút và thu hồi các phiên.
- Đã cập nhật [YAML](../../frontend/docs/api-contract/phases/phase-01-auth.yaml), [API contract](../../frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md) và [quy tắc bảo mật](SECURITY.md). Đã kiểm tra 138 operationId riêng biệt và tham chiếu Phase 01.
- Java 25 `clean verify` đạt 50/50 với H2 và PostgreSQL tạm. Frontend đạt 32/32 client và 24/24 staff, lint và build thành công. Đã khởi động backend local và kiểm tra 404 qua hai cổng 8081 và 5173. Xác thực SMTP thành công, các bài test dùng bộ gửi thư giả lập. Chưa xác minh giao thư vào Gmail thật. Không đổi schema DB thật và chưa triển khai lên VPS.

## Dọn mã demo và cập nhật kiểm thử frontend

- Đã gỡ kho tài khoản, CMS, khóa học, lịch học, các trang kế toán và học phí mô phỏng, dữ liệu giới thiệu mẫu, các đường dẫn `/demo/student/*` và dữ liệu mẫu xuất từ package contracts. Học viên dùng `/student/*`. Điểm thi thử và buổi học thử vẫn dùng nghiệp vụ hiện tại.
- Đã sửa 7 lỗi ở client và 2 lỗi ở staff ghi nhận trong đợt rà soát VPS. Test đăng nhập có trạng thái ghi danh, 5 test Vườn Từ kiểm tra yêu cầu HTTP và file thi online chạy lại đủ 6 ca sau khi gỡ import dịch vụ cũ. Các test nhân sự đã thiết lập phản hồi tạo đề và tải hồ sơ giáo vụ. Đã bổ sung kiểm tra từ chối đăng nhập bằng tài khoản demo.
- `npm test` đạt 27/27 client và 24/24 staff. `npm run lint` và `npm run build` gồm kiểm tra kiểu đều đạt. Các test frontend mô phỏng phản hồi HTTP và dùng dữ liệu kiểm thử riêng. Đợt dọn mã này chỉ thay đổi source, không thay đổi hợp đồng API, dữ liệu trên VPS hay bản triển khai.

## Rà soát dữ liệu và media trên VPS

- API #136 cung cấp vị trí ảnh trang chủ, ảnh Vườn Từ và hướng dẫn Part 1. API #137 đọc ảnh và âm thanh đã lưu bằng migration 012. Đã bổ sung cả hai vào YAML và API contract. Đã xác nhận 137 operationId riêng biệt.
- Hai bản build chỉ đóng gói tài nguyên chạy ứng dụng, gồm favicon và dữ liệu OCR. Client đọc bảng vinh danh được công bố và số lượt làm thật. Các mô-đun tuyển dụng và tài liệu cũ không có route riêng. Những bài có danh mục tương ứng dùng dữ liệu CMS đã xuất bản.
- [Công cụ nhập](../../database/tools/import_media.py) đóng gói 105 ảnh và âm thanh khác nhau trong picture cùng 5 phiên bản dùng cho giao diện. DB đã có 3 nội dung, bổ sung 107. Đã xác minh SHA-256 và MIME của 111 bản ghi, gồm một bản trùng có sẵn. Đã thử nhập lặp trên DB tạm và kiểm tra các tham chiếu sau khi nhập vào DB chính. Không đổi schema, không tự tạo thành tích từ ảnh.
- Đã đóng gói Java 25, build và triển khai hai portal, kiểm tra HTTPS, Range, kết xuất thẻ khóa học với dữ liệu thật và 3 ca kiểm thử bài viết, âm thanh. Chưa chạy toàn bộ Maven verify. Bộ kiểm thử frontend có 15/22 ca client và 21/23 ca staff đạt. Chín ca lỗi cũng xuất hiện khi chạy trên bản Git gốc, liên quan đến đăng nhập, module thi cũ, fixture Vườn Từ, soạn đề và lớp học. Chưa kiểm tra trực quan mọi màn hình có đăng nhập.

## Kết quả Phase 00

- Java 25, Maven `clean verify` thành công, 11 test qua. Có test CORS, lỗi 401/403, validation, lỗi nghiệp vụ, lỗi hệ thống và phân trang.
- Flyway áp dụng và xác thực đủ 10 migration trên PostgreSQL 19 tạm. Lần chạy thứ hai không áp dụng lại file nào. Flyway 12.11.0 cảnh báo phiên bản PostgreSQL mới nhất đã được xác minh là 18.
- Seed thành công với 5 vai trò và 74 quyền. Chạy thử JAR dùng profile prod trỏ đến DB tạm trên loopback. GET tới route chưa cấp quyền trả 401 với JSON theo schema. Đã dừng ứng dụng và DB sau kiểm tra.
- Phase 00 chỉ thử nghiệm với DB tạm. Supabase Storage thuộc phase media.

## Phase 01 đã triển khai

- [Contract](../../frontend/docs/api-contract/phases/phase-01-auth.yaml) gồm #1–10 và #135. Đã nối đăng ký, đăng nhập, khôi phục và gia hạn phiên, logout, hồ sơ nhân sự, đổi mật khẩu, đổi lần đầu và khôi phục bằng email. Xem [cách chạy và cấu hình](SECURITY.md).
- Backend `clean verify` qua 19/19 test. Typecheck và build cả hai portal thành công. Staff qua 19/19 test, client qua 26/27 test. Test TOEIC đã lỗi trước Phase 01 vì thiếu `apps/client-web/public/audio/tests/2026-01/01.mp3`. Đã build ra thư mục tạm để giữ các bản audio hiện có trong dist.
- Đã kiểm tra bằng Chrome với JAR, PostgreSQL 19 tạm, migration 001–010 và seed gốc. Đăng ký học viên, đổi và reset mật khẩu, đăng nhập lại, kích hoạt tài khoản nhân sự, cập nhật và tải lại hồ sơ, đổi mật khẩu, duy trì hai phiên riêng và logout đều thành công. SMTP thử nghiệm nhận được link và link dùng được. Chưa gửi qua Gmail thật.
- Không có migration mới. Tài khoản mẫu cũ trong trình duyệt không cấp quyền đăng nhập API. Dùng account PostgreSQL có đúng hồ sơ và vai trò.

## Phase 02 đã triển khai

- [Contract](../../frontend/docs/api-contract/phases/phase-02-admin-accounts-roles.yaml) gồm 7 API #50–56. Backend kiểm tra vai trò ADMIN, phạm vi ALL và quyền ứng với từng thao tác. Xem [quy tắc phân quyền và phiên](SECURITY.md).
- Staff-web dùng dữ liệu PostgreSQL cho `/accounts`, `/accounts/roles` và hai chỉ số tài khoản nhân sự trên dashboard admin. Đã nối tìm kiếm, bộ lọc, phân trang, tạo và sửa nhân sự, cấp mật khẩu tạm, khóa và mở khóa cả nhân sự lẫn học viên. Chức năng cấp lại mật khẩu chỉ áp dụng cho nhân sự.
- Bổ sung trường phản hồi cho số lượng tài khoản, chức danh, cơ sở và phòng ban để loại bỏ mã giả trên form mà vẫn giữ nguyên số API. Sales và Giáo vụ tiếp tục dùng danh bạ mẫu riêng cho đến khi triển khai các API tương ứng. Client-web dùng luồng đăng nhập và phiên của Phase 01.
- Backend Java 25 `clean verify` qua 25/25 test. Typecheck cả hai portal, lint và build staff-web thành công. Staff qua 20/20 test. Không sửa mã client-web trong phase này.
- Đã kiểm tra trên Chrome với JAR và PostgreSQL 19 riêng ở loopback, migration 001–010 và seed gốc. Đã kiểm tra cả 7 endpoint, xử lý 409 khi phiên bản cũ, đổi mật khẩu lần đầu và đăng nhập lại trên portal giảng viên, thu hồi phiên và nhật ký thay đổi.
- Không thêm migration, không chạy test ghi dữ liệu, migration hay seed trên Supabase DEV/TEST hoặc PROD.

## Phase 03 đã triển khai

- [Contract](../../frontend/docs/api-contract/phases/phase-03-admin-cms-media.yaml) có 12 API #57–67 và #88. Đã kiểm đếm 135 API toàn hệ thống. [Cấu hình CMS và Storage](CMS.md).
- Staff-web đã nối thông tin trung tâm, quản lý cơ sở, tin tức và vinh danh học viên. Mã cơ sở khác UUID. Tin tức có bản nháp. Màn vinh danh nhập điểm từng kỹ năng và hiển thị tổng do PostgreSQL tính. Form kiểm tra sự đồng ý khi xuất bản.
- API media nhận multipart cho 6 nhóm tệp. Đã nối tải ảnh tin, ảnh chứng chỉ, ảnh khóa học và ảnh/audio đề thi. Lưu dữ liệu khóa học, đề thi, các luồng tác nghiệp khác và nội dung công khai client-web vẫn thuộc các phase sau.
- Java 25 `clean verify` qua 33/33 test. Typecheck cả hai portal, lint packages và staff-web, build staff-web thành công. Staff qua 21/21 test. Client còn lỗi có từ Phase 01 do thiếu `apps/client-web/public/audio/tests/2026-01/01.mp3`. Giữ nguyên tệp trong dist.
- Đã chạy Chrome với JAR, PostgreSQL 19 tạm (migration 001–010, seed gốc), kiểm tra đủ 12 endpoint và 6 nhóm media với máy chủ mô phỏng Storage trên loopback. Chưa thử upload lên Supabase thật do môi trường DEV chưa có cấu hình Storage. Các API nội dung vẫn hoạt động khi thiếu cấu hình này.
- Không thêm migration. Không chạy migration, seed hoặc kiểm thử ghi dữ liệu trên Supabase DEV/TEST hay PROD.

## Phase 04 · Khóa học và combo

- Đã triển khai [6 API #68–73](../../frontend/docs/api-contract/phases/phase-04-courses-combos.yaml) trong `modules/courses`. Admin xem, tạo và sửa khóa học, combo. Giáo vụ được đọc khóa học. Backend kiểm tra quyền, phạm vi ALL và phiên bản gửi lên khi sửa. Mã hoặc slug trùng và phiên bản cũ trả 409.
- `staff-web` dùng HTTP cho trang `/courses`, tab combo và số liệu danh mục trên dashboard. Form lấy phiên bản lúc mở. Combo phải có ít nhất hai khóa khác nhau. API lưu thứ tự trong cùng transaction và trả khóa đầu tiên qua `firstCourseId`.
- Danh sách chọn khóa khi tạo lớp và xếp lớp dùng `CLASS_CREATE` (chỉ ACTIVE). Màn hình giáo trình dùng `CURRICULUM`. Ghi lớp, buổi học, xếp lớp và các luồng Sale còn dùng dữ liệu mẫu đến Phase 06–08. Website công khai thuộc Phase 05.
- Java 25 `clean verify` qua 37/37 test. Typecheck các package và hai portal thành công. Lint, build và 23/23 test của staff-web đều qua.
- Đã kiểm thử Chrome với backend, PostgreSQL 19 tạm, migration 001–010 và seed gốc. Đã chạy đủ 6 API với Admin, kiểm tra thứ tự combo sau khi tải lại, hai ngữ cảnh Giáo vụ và ảnh COURSE với Storage mô phỏng. Upload thật cần [cấu hình Supabase Storage](CMS.md).
- Không thêm migration. Không chạy migration, seed hay kiểm thử ghi trên Supabase DEV/TEST hoặc PROD.

## PostgreSQL local · Phase 01–04

- Môi trường dev trên máy hiện dùng PostgreSQL local. Flyway đã áp dụng 001–010. Dữ liệu lấy từ seed SQL và các mẫu của hai portal. Không sao chép dữ liệu, phiên đăng nhập hay mã khôi phục từ Supabase.
- Có 7 hồ sơ nhân sự và 3 học viên, trong đó 1 tài khoản nhân sự bị khóa theo dữ liệu mẫu. Đã nạp 5 vai trò, 74 quyền, thông tin trung tâm, 5 cơ sở, 9 tin, 3 bản ghi vinh danh, 4 khóa học và 1 combo gồm 2 khóa. Ảnh khóa học dùng tệp có sẵn ở client-web.
- Hai portal dùng chung proxy Vite. Khi cần đổi cổng API trên máy, đặt `DEV_API_PORT` trong `frontend/.env.local` trùng với `server.port` trong `backend/.env`, rồi khởi động lại hai dịch vụ. Cấu hình tải tệp của Phase 03 vẫn tách khỏi PostgreSQL.
- Đã đối chiếu số bản ghi và kết nối của backend. Không build hoặc chạy lại bộ test trong lần chuyển DB này theo yêu cầu.

## Supabase DEV/TEST (trước khi chuyển sang local)

- Đã chạy và xác thực migration 001–010 với Flyway trên DEV/TEST và nạp dữ liệu nền gồm 5 vai trò, 74 quyền, 4 khóa học và 5 cơ sở. Đã bật RLS cho 56 bảng trong migration và bảng lịch sử Flyway. Hai portal truy cập dữ liệu qua backend.
- Có 5 tài khoản ứng dụng đang hoạt động, mỗi vai trò một tài khoản kèm hồ sơ. Tài khoản nằm trong `public.user_accounts`. Backend dùng profile dev và đọc cấu hình riêng của máy từ `backend/.env` khi chạy trong thư mục backend.
- Giữ dữ liệu DEV/TEST giữa các lần chạy. Test tự động tiếp tục dùng DB tách biệt. Chưa áp dụng migration hoặc seed lên PROD.

## Phase 05 · Website công khai

### Điều kiện nhận tư vấn (25/12/2026)

- Web ẩn biểu mẫu và các nút tư vấn khi học viên còn ít nhất một lượt ghi danh đang học. Lịch khai giảng, thông tin khóa học và liên hệ trung tâm vẫn hiển thị. API #33 trả thêm `studying` cho từng lượt ghi danh để phân biệt khóa đang học với lịch sử học tập.
- API #20 kiểm tra tài khoản nếu có phiên đăng nhập và đối chiếu số điện thoại, email với hồ sơ học viên, tài khoản và khách hàng. Chỉ chặn lượt ghi danh `ENROLLED`, `STUDYING` ở lớp chưa hoàn thành hoặc hủy, bao gồm lớp sắp khai giảng. Kiểm tra và tạo đơn dùng chung một câu SQL.
- Java 25 `clean verify` đạt 75/75 với PostgreSQL tạm. Frontend đạt 72/72, lint và build thành công. Đã kiểm tra hiển thị bằng trình duyệt với phiên mô phỏng. Không thay đổi schema hoặc ghi đơn thử trên DB thật.

### Triển khai ban đầu

- Đã triển khai đủ [10 API #11–20](../../frontend/docs/api-contract/phases/phase-05-public-website.yaml) trong `modules/website`, dùng lại `CmsService` và `CourseService`. `SecurityConfig` đã mở 9 route `GET /public/*` và `POST /public/consultations` (JSON).
- `GET /public/schedules` lọc lớp đã duyệt và công khai (`is_published_on_web = true`, `approval_status = 'APPROVED'`) theo `branchId`, `courseId`, `month`, `year`, trả đủ `courseSubtitle`, `branchShortLabel`, `studyDays`, `startTime`, `endTime`. `POST /public/consultations` chuẩn hóa SĐT Việt Nam, nhận đủ 5 trường thông tin bổ sung (`facebookUrl`, `schoolOrWork`, `purpose`, `currentLevel`, `targetScoreText`) cùng `source`, `scheduleId` tùy chọn và lưu vào `leads` (`bucket = 'WEB_UNASSIGNED'`).
- `client-web` đã nối HTTP cho toàn bộ 10 luồng công khai: thông tin trung tâm (`useCenterInfo`), hệ thống cơ sở (`branchApi`), danh sách và chi tiết khóa học (`courseApi`), lịch khai giảng chỉ hiển thị lớp công khai từ DB (`scheduleApi`, `SchedulePage`), vinh danh học viên (`achievements.ts`), tin tức và chi tiết bài viết (`newsApi`) và form đăng ký tư vấn (`consultationApi`, `ConsultationForm`, `ConsultationModal`).
- `staff-web` đã nối `/public/schedules/references` qua HTTP cho danh mục khung ca học chuẩn; `/public/branches` trong `localWorkflow` vẫn giữ mock đến Phase 06–08 để khớp mã cơ sở của các luồng Sales/Academic chưa chuyển DB.
- Biên dịch backend Java 25 (`clean compile`, bỏ qua test theo yêu cầu), typecheck (`tsc -b`) và lint (`oxlint`) cả `client-web` lẫn `staff-web` đều qua với 0 lỗi, 0 cảnh báo. Chưa chạy bộ test tự động và kiểm thử trình duyệt theo yêu cầu.
- Không thêm migration, không thay đổi schema trên DB.

## Phase 06 · Sales CRM

- Đã triển khai [14 API #94–107](../../frontend/docs/api-contract/phases/phase-06-sales-crm.yaml). Thống kê tháng tính theo ngày tạo khách ở Việt Nam, đếm mỗi khách có ghi danh chưa hủy một lần. Đã nối tìm kiếm, phân trang, nhận khách từ website, tra cứu trùng, thêm và sửa hồ sơ theo phiên bản.
- `staff-web` dùng HTTP cho bốn trang Sales và thông báo khách web. Đăng ký hỗ trợ khóa lẻ, lớp của khóa đầu tiên trong combo, xem trước cam kết và học phí, xác nhận tài khoản học viên, sửa và hủy. Đã gỡ kho CRM, các trang mock Sales cũ, các bước duyệt hồ sơ Sale mẫu và đồng bộ tư vấn, ghi danh qua trình duyệt. Xem [quyền và giao dịch](SECURITY.md).
- Đã nối [API danh sách lớp #91](../../frontend/docs/api-contract/phases/phase-07-academic-classes-syllabus.yaml) cùng danh mục cơ sở thật. [API tổng quan #33](../../frontend/docs/api-contract/phases/phase-10-student-portal.yaml) trả ghi danh chưa hủy và dữ liệu lớp cho học viên đã liên kết. `client-web` dùng kết quả này cho quyền vào “Khóa học của tôi”. Đường dẫn cũ `/demo/student` chuyển sang trang thật. Nộp bài và gửi yêu cầu học vụ (#34–35) chưa nối backend, vẫn là tác vụ cục bộ thuộc Phase 10.
- Backend dùng cấu hình PostgreSQL local hiện có. DB đã có migration 001–010, có khóa và combo nhưng chưa có lớp. Chưa thể chọn lớp để ghi danh trên DB này. Không thêm hay áp dụng migration, không baseline, không nạp seed và không ghi dữ liệu thử.
- Đã biên dịch backend Java 25 (`-DskipTests compile`) và kiểm tra kiểu TypeScript hai portal cùng các gói contracts và api-client. Chưa chạy kiểm thử tự động, kiểm thử API hay trình duyệt theo yêu cầu.

## Phase 07 · Lớp, giáo trình và giám sát đào tạo

### Duyệt đơn nhận dạy và chia sẻ giáo trình (25/12/2026)

- Tab Duyệt lớp và API #110 yêu cầu một đơn nhận dạy hợp lệ. Đã kiểm tra trên trình duyệt với dữ liệu mô phỏng, gồm lớp chưa có đơn và nhiều giảng viên cùng đăng ký. Kiểm thử PostgreSQL bao gồm đơn sai lớp, tài khoản bị khóa, lịch phát sinh trùng và lớp đã mở theo quy trình cũ.
- Giảng viên và học viên dùng chung giáo trình theo tên khóa và số buổi. Hệ thống bỏ khoảng trắng ở hai đầu và không phân biệt hoa thường. Khi có nhiều bản cho cùng buổi, hệ thống chọn bản cập nhật gần nhất. Lịch học, điểm danh và quyền truy cập vẫn riêng theo lớp.
- Java 25 chạy `verify` đạt 74/74 với hai DB PostgreSQL tạm. Lint, test, kiểm tra kiểu và build cả hai portal đều qua. Đã đối chiếu giáo trình trên DB thật ở chế độ chỉ đọc. Không thay đổi schema hoặc phân công giảng viên cho các lớp cũ.

### Cập nhật kiểm tra trùng lịch nhận dạy (17/12/2026)

- API #123 trả mã lớp và ngày trùng đầu tiên trên tab OPEN. Trang Lịch giảng dạy của staff-web hiện cảnh báo thay nút Nộp đơn. API #124 kiểm tra lại trước khi lưu đơn và trả 409 nếu lịch đã thay đổi gây trùng.
- Đối chiếu cả khóa với lịch đã phân công của giảng viên, bỏ qua lớp hoặc buổi đã hủy. Lớp chờ duyệt chưa có buổi dùng cùng cách tính ngày với bước duyệt. Hai ca liền nhau và đơn đang chờ duyệt không gây trùng.
- Kiểm thử `TeachingSchedulePostgresTests` qua với `TRAINING_TEST_DB_URL` trỏ tới PostgreSQL tạm có migrations 001–007. Build, lint staff-web và kiểm tra render React bằng dữ liệu mô phỏng đều qua. Chưa thử trực tiếp trong trình duyệt. Không thay đổi DB thật.
- Bộ kiểm thử chung còn lỗi ngoài luồng này. Java 25 `clean verify` đạt 33/38, 5 lỗi ở đăng ký tài khoản và CMS. Staff-web đạt 21/23, 2 lỗi ở tạo đề TOEIC và mock đăng nhập giáo vụ.

### Triển khai ban đầu

- Đã nối [9 API #89–91 và #108–113](../../frontend/docs/api-contract/phases/phase-07-academic-classes-syllabus.yaml). Giáo vụ mở lớp theo UUID khóa và cơ sở, ngày khai giảng, mã ca, phòng và sức chứa. Lớp mới chờ duyệt, chưa mở tuyển sinh. Khi duyệt, lớp mở tuyển sinh và Sale có thể ghi danh trực tiếp nếu còn chỗ. Website tiếp tục dùng #15 với các điều kiện công khai của Phase 05.
- Giáo vụ soạn giáo trình theo tên khóa và số buổi. Các lớp cùng tên khóa dùng chung nội dung, kể cả khi khác mã lớp, cơ sở hoặc mã khóa. Khi trùng tên và số buổi, hệ thống lấy bản cập nhật gần nhất. Giảng viên và học viên thấy nội dung hiện tại trên lịch đã sinh, kể cả lớp đã kết thúc. Buổi chưa có giáo trình giữ nội dung riêng. Khi sửa, hệ thống không ghi lại lịch sử lớp đã kết thúc hoặc đã hủy.
- [#121–125](../../frontend/docs/api-contract/phases/phase-09-teacher-portal.yaml) cho phép giảng viên xem lớp phụ trách, lịch tháng, nộp đơn và xem kế hoạch giảng dạy. Giáo vụ chỉ duyệt khi có đơn đang chờ của giảng viên còn hoạt động, đúng lớp và không trùng lịch. Hệ thống chốt một giảng viên, từ chối các đơn còn lại và sinh lịch trong cùng giao dịch. Lớp cũ đã được duyệt nhưng chưa phân công vẫn nhận đơn và giữ nguyên lịch.
- Admin xem lớp, tiến độ, sĩ số, chuyên cần và lịch công khai đang tuyển. Bổ sung trường tùy chọn `attendanceCount` cho số lượt điểm danh để tính tỷ lệ theo cơ sở. Các trang đã nối dùng API, bỏ kho lớp mẫu, ánh xạ UUID sang mã khóa mẫu và ca học dự phòng. Dữ liệu xếp lớp học viên ở Phase 08, điểm danh, bài tập và điểm số ở phần còn lại của Phase 09 vẫn tách riêng cho đến khi nối API.
- PostgreSQL local `dbEC` đã có 4 ca chuẩn, 5 cơ sở và 4 khóa đang hoạt động. Tại thời điểm đọc chưa có lớp và giáo trình. Không đổi schema, không chạy migration, baseline, seed hay ghi dữ liệu thử.
- Biên dịch Java 25 với `-DskipTests compile` và kiểm tra kiểu TypeScript cho cả hai portal, contracts và api-client thành công. Chưa chạy bộ test, thử API hay kiểm thử trình duyệt theo yêu cầu.

## Phase 08 · Học viên, hàng đợi xếp lớp, bảo lưu và chuyển lớp

- Cập nhật 17/12/2026. Khi xếp lớp từ hàng đợi trước ngày khai giảng lớp nguồn, lượt ghi danh cũ chuyển sang `TRANSFERRED/CANCELLED` để trả chỗ. Đã sửa một lượt ghi danh cũ bị đánh dấu hoàn thành sớm, giữ nguyên điểm và học phí. Không thay đổi schema hoặc giao diện.
- Đã thử [dữ liệu mẫu 2026](../../database/seed/002_completed_cohort_2026.sql) trên PostgreSQL tạm rồi nạp một lần vào DB dự án. Có 4 lớp kết thúc trong quá khứ, 31 hồ sơ mẫu không kèm tài khoản đăng nhập, 40 lượt ghi danh và 22 hồ sơ đang chờ. Script cần đúng các combo đang có trong DB dự án.
- Java 25 biên dịch thành công. `PlacementPostgresTests` và `TeachingSchedulePostgresTests` đều qua trên PostgreSQL tạm. Chưa kiểm tra giao diện sau khi nạp dữ liệu.

- Đã triển khai đủ [7 API #114–120](../../frontend/docs/api-contract/phases/phase-08-academic-students-placement.yaml) trong `modules/training` (`PlacementController`, `PlacementService`, `PlacementRepository`, `PlacementKeys`, `PlacementDtos`) và mở route tương ứng trong `SecurityConfig`.
- Giáo vụ tra cứu danh sách học viên có phân trang (`STUDYING`, `ON_HOLD`, `STOPPED`), tra cứu hàng đợi xếp lớp & bảo lưu (`NEW`, `CONTINUE`, `RETAKE`, `RETURN`, `HOLD`) kèm mã ca gợi ý, cập nhật cam kết đầu ra (`VALID`/`LOST`, kiểm tra `placement_queue.version`), duyệt bảo lưu (`APPROVE_HOLD`, kiểm tra `student_academic_requests.version`, đồng bộ trạng thái `ON_HOLD` sang `enrollments`, `placement_queue` và `student_profiles`).
- Luồng xem trước (`#118`), xác nhận xếp lớp (`#119`, có `Idempotency-Key` trong `idempotency_keys`, khóa dòng lớp & kiểm tra sức chứa, tự tính phí học lại khi `RETAKE`/`RETURN+REPEAT` + cam kết `LOST`, đóng ghi danh cũ và tạo ghi danh mới) và chuyển lớp (`#120`, ghi `class_transfer_history`) đều chạy trong transaction. Truy vấn đọc `resume_mode` tương thích ngược trên schema `001–010` hiện tại của `dbEC` mà không cần sửa DB.
- `staff-web` đã nối HTTP 100% cho [AcademicStudentsPage.tsx](../../frontend/apps/staff-web/src/features/academic/pages/AcademicStudentsPage.tsx) (dùng lại `#108` thay cho `/placement-options` giả) và thông báo trên [StaffHeader.tsx](../../frontend/apps/staff-web/src/layouts/StaffLayout/StaffHeader.tsx) (gỡ hoàn toàn `localWorkflow` khỏi header). Đã xóa toàn bộ mock Giáo vụ (`roleWorkflows/academic.mjs`, `academicApi.ts`, `useAcademic.ts` và 5 trang mock cũ của phân hệ Giáo vụ).
- Biên dịch Java 25 (`-o -DskipTests compile`), typecheck (`tsc -b`) và lint (`oxlint`) `staff-web` đều qua với 0 lỗi, 0 cảnh báo. Chưa chạy bộ test tự động hay kiểm thử trình duyệt theo yêu cầu.
- Không thay đổi schema trên `dbEC` (giữ nguyên `001–010`).

## Phase 09 · Điểm danh, bài tập về nhà và bảng điểm giảng viên

- Đã hoàn thiện đủ 9 API còn lại [#126–134](../../frontend/docs/api-contract/phases/phase-09-teacher-portal.yaml) trong `modules/training` (`TeacherController`, `TeacherService`, `TeacherRepository`, `TeacherDtos`) và mở route tương ứng trong `SecurityConfig`, nâng tổng số API Giảng viên lên 14/14 (#121–134).
- Điểm danh (`#126–127`): tải danh sách học viên theo buổi học đã sinh của lớp phụ trách, lưu hàng loạt trạng thái `Present`/`Late`/`Excused`/`Unexcused` kèm ghi chú và optimistic locking (`version`), tự động ghi nhận lịch sử vào `attendance_audit_logs` khi thay đổi trạng thái hoặc ghi chú.
- Bài tập về nhà (`#128–131`): tải danh mục bài tập của lớp cùng danh sách nộp bài theo từng bài tập, giao bài mới (`assignmentNumber` duy nhất theo lớp), chỉnh sửa bài tập có kiểm tra `version` và chấm bài từng học viên (`PASS`/`FAIL`/`COMPLETED`/`MISSING`, ghi `graded_by`, kiểm tra `version`).
- Bảng điểm kiểm tra (`#132–134`): nhập và sửa điểm `MID`/`FINAL` theo đủ 8 phần TOEIC (`p1`, `p2`, `p3`, `p4`, `p5`, `p6`, `p7s`, `p7d`), quy đổi điểm Nghe/Đọc từ bảng quy đổi đang hoạt động (`toeic_conversion_rows`, có công thức dự phòng chuẩn TOEIC khi DB chưa có bảng quy đổi hoạt động), ghi `grade_audit_logs`, và tự động đẩy vào `placement_queue` khi nhập điểm `FINAL` (`RETAKE` nếu chưa đạt `passing_score`, `CONTINUE` sang khóa tiếp theo trong combo nếu đạt). Truy vấn đọc `exam_date` tương thích ngược trên schema `001–010` của `dbEC` mà không cần đổi DB.
- `staff-web` đã nối HTTP 100% cho [teacherWorkflow.ts](../../frontend/apps/staff-web/src/features/teacher/api/teacherWorkflow.ts) (dùng `#122`), [TeacherAttendancePage.tsx](../../frontend/apps/staff-web/src/features/teacher/pages/TeacherAttendancePage.tsx) (dùng `#125`, `#126`, `#127`), [TeacherAssignmentsPage.tsx](../../frontend/apps/staff-web/src/features/teacher/pages/TeacherAssignmentsPage.tsx) (`#128–131`) và [TeacherGradebookPage.tsx](../../frontend/apps/staff-web/src/features/teacher/pages/TeacherGradebookPage.tsx) (`#132–134`). Đã xóa hoàn toàn thư mục `services/mock/roleWorkflows/`, `services/api/workflow.ts` và toàn bộ các tệp mock/trang cũ của phân hệ Giảng viên (`teacherApi.ts`, `useTeacher.ts`, 4 trang Teacher cũ).
- Biên dịch backend Java 25 (`-o -DskipTests compile`, 105 file nguồn), typecheck (`tsc -b`) và lint (`oxlint`, 158 file) `staff-web` đều qua với 0 lỗi, 0 cảnh báo. Chưa chạy bộ test tự động hay kiểm thử trình duyệt theo yêu cầu.
- Không thay đổi schema trên `dbEC` (giữ nguyên `001–010`).

### Theo dõi lớp học (#139)

- Thêm API đọc `GET /staff/teacher/class-progress?classId=…` và màn `/teacher/progress` trên `staff-web`. Màn hình dùng #122 để chọn lớp và dùng #139 cho tiến độ, điểm danh, BTVN, cam kết và điểm MID/FINAL. API kiểm tra phiên Giảng viên, phạm vi OWN, bốn quyền đọc và phân công lớp.
- Cảnh báo `AT_RISK` chỉ dùng khi hiển thị số liệu cam kết. Dữ liệu lấy từ schema hiện có. Đã cập nhật [YAML Phase 09](../../frontend/docs/api-contract/phases/phase-09-teacher-portal.yaml) và [bảng tổng quan 139 API](../../frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md).
- Backend đạt 51/51 test, gồm tổng hợp và phân quyền trên PostgreSQL thử nghiệm riêng. Build, lint và 24/24 test staff đạt. Đã thử đăng nhập, chọn lớp và lọc bảng trên Chrome với backend thật trong môi trường thử nghiệm. Đã kiểm tra 139 operationId và 725 tham chiếu OpenAPI.

## Phase 10 · Cổng học viên (Nộp bài tập về nhà & Yêu cầu học vụ)

- Đã hoàn thiện đủ 3/3 API [#33–35](../../frontend/docs/api-contract/phases/phase-10-student-portal.yaml) trong `modules/student` (`StudentPortalController`, `StudentPortalService`, `StudentPortalRepository`, `PortalDtos`) và mở route `POST /assignments/{id}/submissions`, `POST /support-requests` cho `PORTAL_CLIENT` trong `SecurityConfig`.
- Tổng quan cổng học viên (`#33`): sửa truy vấn bài tập sang `LEFT JOIN assignment_submissions` để học viên chuyển lớp hoặc ghi danh sau vẫn thấy toàn bộ bài tập giảng viên đã giao trong lớp.
- Nộp/sửa bài tập về nhà (`#34` `POST /assignments/{id}/submissions`): xác minh học viên thuộc lớp của bài tập, kiểm tra trạng thái đóng (`is_closed`) và trạng thái đã đạt (`PASS`/`COMPLETED`), kiểm tra `version` chống ghi đè, chuẩn hóa link HTTP(S), hỗ trợ cả BTVN thường lẫn tự nhập điểm luyện tập/Demo Test, và tự đặt lại `grade_status = ''` khi nộp lại bài `MISSING`.
- Gửi yêu cầu học vụ (`#35` `POST /support-requests`): hỗ trợ đủ 4 loại `REPEAT`, `HOLD`, `RETURN`, `CONTINUE`, khóa dòng `enrollments`, chống trùng đơn `PENDING` cùng loại, kiểm tra cơ sở nguyện vọng hoạt động và tự ánh xạ `REPEAT -> RETAKE` khi ghi vào `placement_queue` (tự gắn vào hàng đợi `WAITING` chưa có đơn từ Final Test nếu có để tránh trùng hàng đợi Giáo vụ). Ghi cột `resume_mode` linh hoạt theo `information_schema.columns` nên chạy an toàn trên schema `001–010` của `dbEC` và tự bật đủ khi áp dụng migration `011`.
- `client-web` đã nối HTTP 100% cho [studentPortal.repository.ts](../../frontend/apps/client-web/src/features/student-portal/repositories/studentPortal.repository.ts), [portalOverview.ts](../../frontend/apps/client-web/src/features/student-portal/repositories/portalOverview.ts), [useStudentPortal.ts](../../frontend/apps/client-web/src/features/student-portal/hooks/useStudentPortal.ts), [StudentAssignmentsPage.tsx](../../frontend/apps/client-web/src/features/student-portal/pages/StudentAssignmentsPage.tsx) (gửi kèm `version`, hiển thị nhận xét giảng viên, bỏ trùng tiêu đề `BTVN01`, và render HTML định dạng an toàn qua [homeworkHtml.ts](../../frontend/apps/client-web/src/features/student-portal/utils/homeworkHtml.ts)) và [StudentExamResultsPage.tsx](../../frontend/apps/client-web/src/features/student-portal/pages/StudentExamResultsPage.tsx). Đã xóa hoàn toàn `features/student-portal/mocks/studentPortalMockData.ts` cùng toàn bộ lưu cục bộ `localStorage` và `mockDelay` của Cổng học viên.
- Biên dịch backend Java 25 (`-o -DskipTests clean compile`, 105 file nguồn), typecheck (`tsc -b`) và lint (`oxlint`, 220 file) `client-web` đều qua với 0 lỗi, 0 cảnh báo. Chưa chạy bộ test tự động hay kiểm thử trình duyệt theo yêu cầu.
- Không thay đổi schema trên `dbEC` (giữ nguyên `001–010`).

## Phase 11 · Cấu hình bảng quy đổi điểm TOEIC và soạn ngân hàng đề thi

- Đã triển khai đủ 14/14 API [#74–87](../../frontend/docs/api-contract/phases/phase-11-toeic-config-authoring.yaml) trong module mới `modules/toeic` (`ToeicConversionController/Service/Repository`, `ToeicAuthoringController/Service/Repository`, `ToeicTestValidator`, `ToeicAuthoringDtos`) và mở route `/staff/config/toeic/conversions/**`, `/staff/learning/tests/**` trong `SecurityConfig`.
- Bảng quy đổi điểm TOEIC (`#74–78`): quản lý bảng quy đổi 0–100 câu đúng → 5–495 điểm (bội số của 5) cho Listening & Reading, không còn khung thang điểm hay mốc điểm dư thừa; chặn xóa bảng đang `active` hoặc đang được gắn với đề thi (`409`); kích hoạt nguyên tử (lưu trữ bảng cũ trước khi kích hoạt bảng mới theo chỉ mục duy nhất `uq_toeic_conversion_tables_single_active`).
- Ngân hàng và soạn thảo đề TOEIC (`#79–87`): danh sách đề kèm bộ lọc trạng thái/bộ sưu tập/tìm kiếm và số lỗi kiểm định (`validationErrorCount`), chi tiết đủ 7 Part/nhóm câu hỏi/câu hỏi/phương án/đáp án/lịch sử phiên bản/working draft, khởi tạo bản nháp 7 Part với mã & slug duy nhất, lưu biên tập có optimistic locking (`version`), nhân bản độc lập toàn bộ UUID, mở/hủy bản nháp chỉnh sửa (`toeic_test_working_drafts`) bảo toàn phiên bản đang phát hành, kiểm định và xuất bản phiên bản bất biến (`toeic_test_versions` — sinh UUID mới cho `v2+` để không đụng khóa chính của `v1`), và chuyển trạng thái `published`/`hidden`/`archived`.
- `staff-web` đã nối HTTP 100% cho [toeicConfigApi.ts](../../frontend/apps/staff-web/src/features/toeic-config/api/toeicConfigApi.ts), [ToeicConfigPage.tsx](../../frontend/apps/staff-web/src/features/toeic-config/pages/ToeicConfigPage.tsx), [testAuthoringApi.ts](../../frontend/apps/staff-web/src/features/learning/api/testAuthoringApi.ts), [TestsListPage.tsx](../../frontend/apps/staff-web/src/features/learning/pages/TestsListPage.tsx) (tải chi tiết `#80` khi bấm Xem thử), [TestAuthoringPage.tsx](../../frontend/apps/staff-web/src/features/learning/pages/TestAuthoringPage.tsx) (dùng `crypto.randomUUID()` cho nhóm/câu hỏi/phương án mới và gắn `conversionTableId` UUID) và [TestPreviewModal.tsx](../../frontend/apps/staff-web/src/features/learning/components/TestPreviewModal.tsx). Đã gỡ toàn bộ mock `localStorage` của TOEIC config & ngân hàng đề (`ec_demo_public_tests`, `ec_staff_mock_toeic_*`) và xóa 3 file mock Study Zone không dùng (`learningApi.ts`, `MaterialsPage.tsx`, `learning.types.ts`).
- Biên dịch backend Java 25 (`-o -DskipTests clean compile`, 113 file nguồn), typecheck (`tsc -b`) và lint (`oxlint`, 155 file) `staff-web` đều qua với 0 lỗi, 0 cảnh báo. Chưa chạy bộ test tự động hay kiểm thử trình duyệt theo yêu cầu.
- Không thay đổi schema trên `dbEC` (giữ nguyên `001–010`).

## Phase 12 · Thi TOEIC Online, Lịch sử thi & Báo cáo tổng quan Admin

- Đã triển khai đủ 14/14 API [#21–32 và #92–93](../../frontend/docs/api-contract/phases/phase-12-toeic-online-reports.yaml) gồm 12 API thi TOEIC Online & Lịch sử (`ToeicExamController`, `ToeicExamService`, `ToeicExamRepository`, `ToeicExamDtos` trong `modules/toeic`) và 2 API tổng quan/báo cáo quản trị (`AdminReportController`, `AdminReportService`, `AdminReportRepository`, `AdminReportDtos` trong `modules/reports`), đồng thời mở route bảo vệ theo từng portal trong `SecurityConfig`.
- Thi TOEIC Online & Lịch sử (`#21–32`): danh mục & chi tiết đề xuất bản (hỗ trợ tải đúng phiên bản bất biến qua `versionId`, tuyệt đối không lộ `toeic_answer_keys`), kiểm tra lượt đang làm dở (`in_progress`), khởi tạo lượt thi mới (Full Test hoặc chọn Part & thời lượng, chặn trùng `in_progress` trả `409`), lưu tiến độ đáp án/cờ xem lại/tạm dừng đồng hồ ở màn hình giới thiệu Part (`timer_paused_at`) và khóa phát âm thanh 1 lần đơn điệu (`NOT_PLAYED -> PLAYING -> COMPLETED/LOCKED` trong `toeic_attempt_audio_states`), hủy lượt thi (`discarded`), nộp bài & chấm điểm 100% trên server (quy đổi điểm Listening/Reading từ `toeic_conversion_rows` khi đủ điều kiện Full Test và tăng `toeic_tests.attempts_count`), xem kết quả và lịch sử/chi tiết lượt thi.
- Dashboard & Báo cáo Admin (`#92–93`): tổng hợp trực tiếp từ PostgreSQL các KPI học viên, nhân sự, khóa học, lớp học, ghi danh, doanh thu ghi danh (`enrollments.agreed_tuition_vnd`), đề thi TOEIC Online, tỷ lệ chuyên cần thực tế theo cơ sở (`attendance_records`) và bảng xếp hạng lượt thi theo bộ đề (`toeic_tests`).
- `client-web` đã nối HTTP 100% cho [testApi.ts](../../frontend/apps/client-web/src/features/test-online/api/testApi.ts), [attemptApi.ts](../../frontend/apps/client-web/src/features/test-online/api/attemptApi.ts), [historyApi.ts](../../frontend/apps/client-web/src/features/test-online/api/historyApi.ts), [useTestAttempt.ts](../../frontend/apps/client-web/src/features/test-online/hooks/useTestAttempt.ts) (truyền `testVersionId` bất biến) và dọn [App.tsx](../../frontend/apps/client-web/src/App.tsx). Đã xóa hoàn toàn `test-online/mocks/`, `test-online/services/` (`testMockData.ts`, `attemptService.ts`, `scoringService.ts`) và `services/api/portalSync.ts`.
- `staff-web` đã nối HTTP 100% cho [dashboardApi.ts](../../frontend/apps/staff-web/src/features/dashboard/api/dashboardApi.ts) và [reportsApi.ts](../../frontend/apps/staff-web/src/features/reports/api/reportsApi.ts), gỡ toàn bộ `operationsMockStore` và `mockDelay` khỏi Dashboard và Báo cáo.
- Biên dịch backend Java 25 (`-o -DskipTests clean compile`, 121 file nguồn), typecheck (`tsc -b`) và lint (`oxlint`) cả `client-web` (216 file) lẫn `staff-web` (155 file) đều qua với 0 lỗi, 0 cảnh báo. Chưa chạy bộ test tự động hay kiểm thử trình duyệt theo yêu cầu.
- Không thay đổi schema trên `dbEC` (giữ nguyên `001–010`).

## Phase 13 · Vườn Từ — Học từ vựng cá nhân của học viên

- Đã triển khai đủ 14/14 API [#36–49](../../frontend/docs/api-contract/phases/phase-13-vocabulary-garden.yaml) trong module mới `modules/vocabulary` (`VocabularyController`, `VocabularyService`, `VocabularyRepository`, `VocabularyEnrichmentService`, `VocabularyDtos`) và mở route `/students/me/vocabulary/**` cho `PORTAL_CLIENT` trong `SecurityConfig`.
- Đã cấu hình `infrastructure/ai/CerebrasClient` hỗ trợ xoay vòng nhiều khóa Cerebras (`CEREBRAS_API_KEY`, `CEREBRAS_API_KEY_2`, `CEREBRAS_API_KEY_3` đặt riêng trong `backend/.env` đã được Git bỏ qua, không ghi vào log/tài liệu), tự chuyển khóa kèm cooldown khi gặp `429`/`401`/`403`/`5xx`/lỗi mạng và tự dò model dự phòng khi gặp `404`.
- Tự động điền phiên âm IPA (General American) và từ loại (`pos`) còn trống qua Cerebras (ngoài DB transaction, có cache trong bộ nhớ và fallback an toàn khi mất mạng) khi tạo chậu (`#40`) hoặc thêm từ (`#44`), đồng thời cung cấp 2 helper nội bộ bảo vệ cùng quyền (`POST /students/me/vocabulary/lookup`, `POST /students/me/vocabulary/parse-text`) thay thế bộ từ điển `.gz` trống ở client và hỗ trợ tách từ vựng từ văn bản OCR/dán tự do.
- Toàn bộ thao tác học tập và tiến độ đều kiểm tra học viên đã ghi danh hợp lệ (`hasEnrollment`, không ở trạng thái `STOPPED`) và cô lập chặt theo `student_id`: nhóm từ theo batch 5 từ, chống trùng `(en, vi)` không phân biệt hoa thường, nâng cấp `level 0 -> 3 -> 6` theo vòng học (`#46`), chống trùng chiến thắng Speed Review theo `attemptId` trong `vocab_speed_review_wins` và tự tính hạn héo 07:00 giờ Việt Nam (`#47`), đổi lịch ôn khi chậu đã nở hoa (`#48`), và duy trì chuỗi ngày học theo múi giờ `Asia/Ho_Chi_Minh` trong `vocab_student_activity` (`#49`). Kiểm tra động độ dài cột `vocab_words` qua `information_schema.columns` để tương thích an toàn cả schema `001–010` hiện có trên `dbEC` lẫn migration `011`.
- `client-web` đã nối HTTP 100% cho [gardenRepository.ts](../../frontend/apps/client-web/src/features/vocabulary/gardenRepository.ts) (gỡ sạch `starterWords`, `seedGarden` và kho `localStorage` `ec:vocabulary:garden:v1:*`), [dictionary.ts](../../frontend/apps/client-web/src/features/vocabulary/dictionary.ts), [ImageScan.jsx](../../frontend/apps/client-web/src/features/vocabulary/ImageScan.jsx), [Library.jsx](../../frontend/apps/client-web/src/features/vocabulary/Library.jsx) và [useSpeech.ts](../../frontend/apps/client-web/src/features/vocabulary/useSpeech.ts) (gỡ tải tệp âm thanh mẫu không tồn tại).
- Biên dịch backend Java 25 (`-o -DskipTests clean compile`, 128 file nguồn), typecheck (`tsc -b`) và lint (`oxlint`, 216 file) `client-web` đều qua với 0 lỗi, 0 cảnh báo. Chưa chạy bộ test tự động hay kiểm thử trình duyệt theo yêu cầu.
- Không thay đổi schema trên `dbEC` (giữ nguyên `001–010`).

## Hoàn tất & Phần còn lại trước khi lên môi trường thật

- Đã hoàn thành đủ **135/135 API** của cả 13 phase giữa backend Java 25, `client-web` và `staff-web`.
- Trước khi triển khai production, cần chạy kiểm thử tự động (`clean verify` + test hai portal), cấu hình biến môi trường thật (PostgreSQL, `JWT_SECRET_BASE64`, Gmail SMTP, Supabase Storage, Cerebras API keys) và rà soát trên môi trường staging.

## Bổ sung Phase 04–05 · Nội dung trang chi tiết khóa học

- Admin mở nút **Sửa chi tiết** tại `/courses` hoặc chọn thẻ **Trang chi tiết** trong form thêm/sửa khóa học. Ảnh dùng API tải tệp COURSE. Các mục giới thiệu, lợi ích, đầu ra, video, phương pháp, chương trình, thư viện ảnh, cảm nhận và câu hỏi được lưu cùng phiên bản khóa học.
- API #68–70 và #14 dùng `details`. Website chỉ hiển thị khóa ACTIVE và dùng mô tả chi tiết nếu chưa có giới thiệu riêng. Đã bỏ dữ liệu mẫu phía client, giữ giáo trình của Giáo vụ độc lập.
- Được người dùng duyệt, Flyway đã áp dụng 011–014 trên DB đang cấu hình và xác nhận đủ 14 migration. 014 chuyển nội dung Foundation đang hiển thị sang `courses.details`, giữ nguyên các khóa còn lại.
- Đã bổ sung ca kiểm thử API. Lần chạy clean verify ban đầu dừng khi Maven tải POM. Theo yêu cầu tiếp theo của người dùng, không chạy lại build, test hay kiểm thử trình duyệt.

## Phase 06 và 08 · Khóa chuyển lớp từ ngày khai giảng

- Tab Học viên của Giáo vụ hiển thị và lọc Đã xếp (`ASSIGNED`) trước ngày khai giảng. Từ ngày khai giảng đến hết ngày kết thúc theo giờ Việt Nam, học viên ở trạng thái Đang học (`STUDYING`). Backend tính theo từng lượt ghi danh, không cần thay đổi schema. Giữ nguyên Bảo lưu và Ngừng học.
- Backend kiểm tra quyền xếp lại ở cả bước xem trước và xác nhận, chặn thay lớp đang học qua hàng đợi và khi Sale sửa đăng ký. Đã cập nhật giao diện staff-web, YAML Phase 06, Phase 08 và SYSTEM_API_OVERVIEW.md.
- Đã biên dịch Java 25 và chạy thành công 2/2 ca PlacementPostgresTests trên PostgreSQL tạm, gồm mốc nửa đêm, ngày cuối khóa, hàng đợi và sửa đăng ký. Typecheck staff-web và lint ba file giao diện đã qua. Đã đọc được hai YAML và đối chiếu 129 tham chiếu. Đã nạp lại backend local và kiểm tra kết nối qua proxy staff-web. Chưa chạy toàn bộ clean verify hay thao tác trên trình duyệt.

## Phase 14 · Kế toán và tài chính

- Đã thêm vai trò STAFF `ACCOUNTANT` với phạm vi `ALL` và 10 quyền độc lập. Admin cấp tài khoản từ trang Quản lý tài khoản. Đã nối 11/11 API [#146–156](../../frontend/docs/api-contract/phases/phase-14-accounting.yaml), cập nhật schema chung, Phase 02, Phase 06 và [tổng quan hệ thống](../../frontend/docs/api-contract/SYSTEM_API_OVERVIEW.md).
- `staff-web` có tổng quan thu chi và xuất bảng tính Excel XML, lịch sử đóng tiền, duyệt thu đủ, biên lai, hoàn tiền, chi vận hành, quỹ tiền mặt và ngân hàng. Sale có thể khai báo hình thức thu khi ghi danh và xem trạng thái đối soát. Ghi danh có phí chưa duyệt là khoản chờ. Không chuyển lịch sử ghi danh thành doanh thu đã duyệt.
- Bảng lương lấy các khóa học đang hoạt động cho dropdown và lưu giá mỗi buổi theo UUID khóa. Số buổi căn cứ buổi hoàn thành hoặc có điểm danh, Giáo vụ theo lớp đã duyệt do mình tạo, Sale theo phiếu thu đã duyệt. Hỗ trợ điều chỉnh từng người, in phiếu, ghi nhận lương đã chuyển khoản, khóa và mở lại kỳ. Không có tích hợp chuyển tiền ngân hàng. Chỉ số doanh thu ghi danh của Admin được giữ riêng.
- Kiểm thử Kế toán dùng `ACCOUNTING_TEST_DB_URL` và kiểm thử đào tạo dùng `TRAINING_TEST_DB_URL` trỏ đến DB tạm có tên kết thúc bằng `_test`, đã migrate và seed core.
- Trên DB tạm đã thử lưu hai đơn giá cùng lúc, đối chiếu tổng lương, duyệt phiếu và kiểm tra thực thu, quỹ ngân hàng và hoa hồng. Chưa kiểm tra bản in và mở file xuất bằng Excel.

## Tích hợp Theo dõi lớp, Ưu đãi và Kế toán

- Giữ #139 cho Theo dõi lớp, #140–145 cho Ưu đãi và #146–156 cho Kế toán. Dùng [015 Ưu đãi](../../database/migrations/015_course_promotions.sql) và [016 Kế toán](../../database/migrations/016_accounting.sql). Đã thử cả cài mới và [nâng cấp từ bản Kế toán cũ](DATABASE.md) trên PostgreSQL tạm.
- Ghi danh lưu phương thức thanh toán cùng giá gốc và giá sau ưu đãi. Bài kiểm thử liên thông tạo ưu đãi, kiểm tra giá công khai, ghi danh, đổi phương thức thu, kiểm tra chỉ có một lượt sử dụng, duyệt thu và đối chiếu doanh số Sale. Giữ khóa học phí đã chốt và chặn Sale sửa hoặc hủy sau đối soát.
- Java 25 `mvn25.ps1 -o clean verify` qua 65/65 bài, không bỏ qua bài nào. Frontend build, typecheck, lint và 57/57 bài kiểm thử đều qua (client-web 32, staff-web 25). Đã đọc 15 YAML, 156 operationId, 865 tham chiếu hợp lệ và đối chiếu 11 phương thức cùng đường dẫn Kế toán với controller.
- Trên trình duyệt với dữ liệu giả lập, Giảng viên chuyển được giữa hai lớp, Kế toán xem được bốn màn hình và đơn giá riêng theo từng khóa, Admin tạo được ưu đãi tự động. API công khai trả đúng giá giảm 10% cho cả bốn khóa thử nghiệm.
- Đã sao lưu DB local theo phê duyệt, kiểm tra bản sao, chuyển lịch sử Kế toán sang 016, áp dụng 015 Ưu đãi và validate đủ 16 migration. Số tài khoản, ghi danh, phiếu thu, phiếu hoàn, phiếu chi và kỳ lương không đổi. Đã kiểm tra kết nối qua cả hai portal. Không ghi nghiệp vụ thử vào DB thật khi hợp nhất.

## Phase 14 · Hoàn học phí và danh mục đang hoạt động

- API #147 trả mã lớp, ngày khai giảng và số có thể hoàn. API #149 kiểm tra lại ngày theo giờ Việt Nam và trạng thái dạy khi đã khóa ghi danh, biên lai và lớp. Từ ngày khai giảng, hoặc khi lớp đang dạy hay đã kết thúc, yêu cầu hoàn trả 409.
- Hoàn lần đầu kể cả một phần sẽ hủy đúng ghi danh, đóng các yêu cầu học vụ và lượt chờ xếp lớp liên quan, giữ chứng từ và lịch sử học tập. Học viên rời lớp, Giảng viên không còn thấy học viên trong danh sách và số bài đã giao, Sale không còn thấy hồ sơ đăng ký. Có thể hoàn phần còn lại trước ngày khai giảng. Tài khoản và các lớp khác vẫn được giữ.
- Chỉ trả danh mục cơ sở đang hoạt động và khóa ACTIVE để chọn. Kiểm tra lại cơ sở khi tạo phiếu chi và khóa khi lưu đơn giá. Giữ tổng giao dịch cũ, công đã dạy và lịch sử thu chi. Đã cập nhật tổng quan API và YAML Phase 06, 14.
- Java 25 `mvn25.ps1 -o clean verify` qua 66/66 bài gồm 5 bài PostgreSQL Kế toán. Frontend build, typecheck, lint và 57/57 bài đều qua. Đã kiểm 156 operationId và 865 tham chiếu trong 15 YAML. Đã chạy form React bằng Happy DOM với API và dữ liệu tạm để kiểm tra lọc cơ sở, khóa học, gửi hoàn và loại biên lai đã hoàn đủ. Chưa kiểm tra trực quan bản sửa trên trình duyệt.
- Đã sao lưu DB local và hủy riêng một ghi danh cũ đã hoàn theo phê duyệt. Đối chiếu lại phiếu gốc, phiếu hoàn và ghi danh còn lại. Không cần migration mới. Đã nạp backend và kiểm tra kết nối hai portal.

## Phase 06, 08, 10 · Một lớp tại một thời điểm và điều kiện gửi nguyện vọng

- Sale kiểm tra khi chọn khách, khi xem trước và khi lưu. Nếu học viên đã được xếp lớp hoặc đang học, không thể đăng ký thêm khóa lẻ hoặc combo, kể cả khác lớp, cơ sở hoặc chưa duyệt học phí. Cho phép sửa chính hồ sơ đó theo quyền hiện có. Giáo vụ kiểm tra cùng điều kiện khi xếp lớp từ hàng đợi. Chuyển lớp trước khai giảng vẫn dùng một ghi danh.
- Bốn nút Học lại, Bảo lưu, Bảo lưu quay lại học và Học tiếp bị khóa đến khi có điểm Final Test chính thức ở đúng lớp và lượt ghi danh hiện tại. API #35 kiểm tra lại khi gửi. Điểm Mid Test và điểm lớp cũ không mở nguyện vọng. Không yêu cầu điểm đạt. Nhập điểm Final Test không tự kết thúc lớp.
- Đã cập nhật tổng quan API và YAML Phase 06, 08, 10. Đã kiểm tra 15 tệp, 156 operationId và 868 tham chiếu. Không cần migration.
- Java 25 `mvn25.ps1 -o clean verify` đạt 68/68, gồm các kiểm thử trên PostgreSQL tạm. Thử qua HTTP với hai tài khoản Sale cùng đăng ký một học viên vào hai khóa khác nhau, cả 3 lần đều nhận một 201, một 409 và chỉ có một ghi danh.
- Frontend build, typecheck, lint và 58/58 bài kiểm thử đều qua (33 client, 25 staff). Kiểm tra form Sale và bốn nút nguyện vọng bằng Happy DOM. Chưa kiểm tra trực quan trên trình duyệt. Đã nạp lại backend local và xác nhận hai portal gọi API danh sách cơ sở thành công.

## Phase 14 · Thẻ chỉ số Kế toán

- Bốn trang Kế toán dùng chung `AdminKpiCard` và `AnimatedNumber`, chuyển giữa một, hai và bốn cột theo chiều rộng. Biểu đồ tỷ trọng doanh thu dùng `AdminChartCard`. Đã bỏ mô tả phụ, giữ nhãn nhập liệu, cảnh báo xác nhận và trạng thái thao tác.
- Trang Lịch sử đóng tiền tổng hợp số phiếu và số tiền từng trạng thái trên toàn bộ kết quả theo tháng, cơ sở, hình thức và từ khóa trước khi phân trang. Trang Chi phí thêm số phiếu chi trong kỳ, trang Lương hiển thị tổng nhân sự. Giữ nguyên cách tính cũ, các API và DB.
- Build, typecheck, lint và 58/58 bài kiểm thử frontend đều qua. Đã kiểm tra riêng 16 thẻ trên Happy DOM, xem cả bốn trang trên Edge và đối chiếu bố cục một, hai, bốn cột ở trang Tổng quan. Không thực hiện giao dịch thật.

## 23/12/2026 · Tuyển sinh, thi trực tuyến và chứng từ Kế toán

- Website dùng tông xanh lá nhạt cho học phí và trạng thái mở đăng ký. Website, Sale và Giáo vụ ngừng nhận học viên mới từ 00 giờ ngày khai giảng theo giờ Việt Nam. API #95 lọc học viên đã giữ chỗ hoặc đang học trước khi phân trang ở bước chọn khách hàng. Khi sửa hồ sơ, Sale vẫn chọn được chính ghi danh đó.
- API #27 giữ mốc đồng hồ máy chủ khi tải lại phòng thi. Trình phát lưu tệp và vị trí nghe theo lượt thi trong tab. Khi trình duyệt chặn tự phát, nút Tiếp tục phần nghe cho phép mở âm thanh và chạy tiếp đồng hồ. Chỉ chuyển câu sau khi nghe hết các tệp.
- API #157 trả biên lai đã duyệt còn số dư trên tất cả các kỳ. API #149 kiểm tra lại ngày khai giảng và chuỗi ghi danh của cùng lần mua combo trước khi hoàn. Báo cáo doanh thu xuất PDF theo kỳ và cơ sở. Biên lai và phiếu hoàn dùng tài liệu A4 riêng khi tải hoặc in.
- Đã cập nhật tổng quan API cùng YAML Phase 05, 06, 07, 08, 12 và 14. Kiểm tra 15 tệp YAML, 157 operationId và 873 tham chiếu. Không cần migration.
- Java 25 `mvn25.ps1 -o clean verify` đạt 72/72 với PostgreSQL tạm. Build, typecheck, lint và 59/59 kiểm thử frontend đạt (33 client, 26 staff). Đã dùng Happy DOM kiểm tra F5, tự phát và chặn âm thanh giữa các tệp. Chưa thử phát âm thanh thật trên trình duyệt. Đã dựng và xem PDF, cả biên lai và phiếu hoàn có lý do 500 ký tự đều một trang A4. Vite cảnh báo kích thước hai gói PDF và phông chữ, chỉ tải khi xuất hoặc in.

## 25/12/2026 · Nghe tiếp sau khi tải lại Test Online

- Web học viên tự phát tiếp từ đúng tệp và vị trí đã lưu trong cùng tab, theo lượt thi và nhóm câu hỏi. Khi trình duyệt chặn tự phát, học viên có thể chạm, nhấp hoặc nhấn phím trên trang để nghe tiếp. Đã bỏ nút “Tiếp tục phần nghe”. Giữ nguyên API và cơ sở dữ liệu.
- Build, typecheck, lint và 62/62 kiểm thử frontend đạt (36 client, 26 staff). Trên trình duyệt tích hợp, thử trình phát với tệp WAV im lặng và tải lại hai lần khi bị chặn tự phát. Vị trí vẫn ở giây 2,39 và chạy tiếp khi nhấn phím. Chưa thử trực tiếp trên từng trình duyệt hoặc trên lượt thi thật.

## 26/12/2026 · Cố định phạm vi dữ liệu theo vai trò & rút gọn hồ sơ nhân sự

- Cố định phạm vi dữ liệu cho 5 vai trò nhân sự trực tiếp từ `roles.default_scope_type`: `ADMIN` (`ALL`), `ACADEMIC` (`ALL`), `ACCOUNTANT` (`ALL`), `SALES` (`OWN`), `TEACHER` (`OWN`), không cho chọn phạm vi thủ công khi tạo/sửa tài khoản nhân sự. `SalesAccess` và `permissions.config.ts` siết phạm vi của `SALES` đúng bằng `OWN`.
- Thêm migration [017_fixed_staff_scope_drop_profile_fields.sql](../../database/migrations/017_fixed_staff_scope_drop_profile_fields.sql) để giới hạn `roles.default_scope_type` trong `('CLIENT', 'OWN', 'ALL')`, xóa cột `branch_id`, `department_id`, `job_title`, `scope_type` trên `employee_profiles` và xóa bảng `departments`. Đã cập nhật [001_seed_core_data.sql](../../database/seed/001_seed_core_data.sql) bỏ phần seed `departments`. Theo phê duyệt của người dùng, đã chạy `flyway:migrate flyway:validate` lên PostgreSQL local (`dbEC`), nâng schema lên `v017` và xác thực đủ 17 migration.
- Đã cập nhật OpenAPI YAML (`common-schemas.yaml`, `phase-01-auth.yaml`, `phase-02-admin-accounts-roles.yaml`, `phase-14-accounting.yaml`), gói `@english-center/contracts`, backend (`modules/iam`, `modules/sales`, `modules/accounting`) và `staff-web` (`AccountsPage`, `RolesPage`, `StaffProfilePage`, `StaffHeader`, `PayrollPage`, `httpAuthAdapter`, `permissions.config.ts`). Bảng `branches` (cơ sở đào tạo) vẫn giữ nguyên cho lớp học, học viên, kế toán và website.
- Kiểm chứng: `.\backend\mvn25.ps1 clean verify` đạt `BUILD SUCCESS` (60/60 test H2 chạy qua, 15 test PostgreSQL cần biến `ACCOUNTING_TEST_DB_URL`/`TRAINING_TEST_DB_URL` được bỏ qua). Frontend: `typecheck` (tất cả packages + 2 portal), `lint` (0 cảnh báo, 0 lỗi), `test` (72/72: 42 client-web, 30 staff-web) và `build` cả hai portal đều thành công.

## 25/12/2026 · Đồng bộ phiên và điều hướng theo quyền

- Staff Web dùng chung danh mục trang và đường dẫn chuyển tiếp cho router, sidebar và kiểm tra quyền. Khi phiên thay đổi, trang ngoài phạm vi mới được thay bằng trang làm việc hợp lệ. Truy cập trực tiếp trái quyền vẫn hiện 403 với hai nút trở về an toàn, không hiển thị mã quyền.
- Hai cổng xác minh phiên theo cookie riêng khi đồng bộ, kiểm tra `from` và `returnUrl` sau đăng nhập. Client Web kiểm tra thêm ghi danh và chủ sở hữu lượt thi. Không thay đổi API, quyền backend hay schema.
- Build, typecheck, lint và 68/68 kiểm thử frontend đạt (38 client, 30 staff). React Router với Happy DOM đã kiểm tra đổi tài khoản qua sự kiện storage, focus và đồng bộ, thu hồi quyền, thông báo cũ, đường dẫn bị từ chối và nút quay lại.
- Đã thử bản build trên hai tab Chrome ở chế độ khách với API và cookie giả lập cục bộ. Khi tab thứ hai đổi từ Kế toán sang Sale, tab bảng lương về trang Khách hàng. Gõ trực tiếp URL bảng lương bằng phiên Sale vẫn hiện 403. Quay lại về trang Sale và tiêu đề tab không còn giữ chữ 403.
- Java 25 `mvn25.ps1 -o clean verify` đạt 73/73 với PostgreSQL tạm. Kiểm thử MockMvc cùng API bảng lương trả 200 cho Kế toán, 403 cho Sale, Giáo vụ, Giảng viên và Admin.

## 29/12/2026 · Mã học viên, ghi danh, yêu cầu và chứng từ

- [Migration 019](../../database/migrations/019_sequential_business_codes.sql) dùng sáu dãy số PostgreSQL cho học viên và khách tư vấn (HV), ghi danh (GD), yêu cầu học vụ (YC), thu (PT), hoàn (HT) và chi (PC). Mỗi mã có ít nhất bốn chữ số. Bộ đếm có thể bỏ qua số khi giao dịch bị hủy. UUID và hợp đồng API giữ nguyên.
- Khách từ website chưa có người nhận vẫn chờ cấp mã. Khi liên kết, hồ sơ tư vấn dùng mã học viên nếu chưa có hồ sơ khác giữ mã đó. Hồ sơ tư vấn phụ có mã riêng. [Seed lớp đã kết thúc](../../database/seed/002_completed_cohort_2026.sql) dùng UUID để theo dõi học viên học tiếp và để PostgreSQL cấp mã.
- Theo xác nhận của người dùng, đã sao lưu rồi chuẩn hóa dữ liệu có sẵn riêng trên VPS đồ án. Có 264 học viên, 11 hồ sơ tư vấn có mã riêng chưa liên kết, 275 ghi danh, 37 yêu cầu, 201 phiếu thu, 6 phiếu hoàn và 28 phiếu chi. Đã đối chiếu 90 liên kết, toàn bộ sổ quỹ và 27 phiếu chờ. Giữ thông tin nguồn mô phỏng trong ghi chú nội bộ. Migration không đánh lại số chứng từ lịch sử ở DB khác.
- Đã migrate và validate đủ 19 phiên bản trên VPS. Kiểm tra quyền cấp số của ứng dụng bằng truy vấn chỉ đọc. Java 25 `mvn25.ps1 -o clean verify` đạt 77/77, gồm kiểm thử API của cả hai portal với PostgreSQL tạm. Thử 8 kết nối đồng thời tạo 200 hồ sơ nhận 200 mã khác nhau. Frontend giữ nguyên giao diện và đọc mã qua API hiện có, 42/42 test học viên và 30/30 test nhân sự đạt. Chưa kiểm tra trực quan trên trình duyệt.
