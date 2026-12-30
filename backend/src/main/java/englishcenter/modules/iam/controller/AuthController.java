package englishcenter.modules.iam.controller;

import java.time.Clock;
import java.time.Duration;

import englishcenter.common.response.MessageResponse;
import englishcenter.modules.iam.dto.AuthRequests.*;
import englishcenter.modules.iam.dto.AuthSessionResponse;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.iam.dto.RegisterStudentRequest;
import englishcenter.modules.iam.dto.StaffProfileDto;
import englishcenter.modules.iam.service.AccountService;
import englishcenter.modules.iam.service.RefreshSessionService;
import englishcenter.modules.iam.service.RefreshSessionService.Renewal;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.WebUtils;

// [Phụ trách: Anh Đoàn] Phase 01 · Xác thực, quản lý phiên & hồ sơ cá nhân (API #1–10, #135, #138).
@RestController
@RequestMapping("/auth")
public class AuthController {
    private final RefreshSessionService sessions;
    private final AccountService accounts;
    private final Clock clock;
    private final boolean secure;

    public AuthController(RefreshSessionService sessions, AccountService accounts, Clock clock,
                          @Value("${app.auth.secure-cookie:true}") boolean secure) {
        this.sessions = sessions;
        this.accounts = accounts;
        this.clock = clock;
        this.secure = secure;
    }

    // [#1 | Anh Đoàn] Đăng nhập hợp nhất cho cả cổng STAFF và CLIENT.
    // Bước 1 (Đăng nhập - dùng chung cho cả STAFF và CLIENT): POST /api/v1/auth/login
    // - Endpoint công khai (permitAll, yêu cầu Content-Type: application/json).
    // - Input gồm identifier (username hoặc email), password, portal ("STAFF" | "CLIENT") và rememberMe.
    // - Nếu Staff phải đổi mật khẩu lần đầu (mustChangePassword=true), respond() KHÔNG set cookie và trả accessToken rỗng.
    // - Đăng nhập thành công: trả 200 OK kèm JWT access token + header Set-Cookie HttpOnly (ec_refresh_staff / ec_refresh_client).
    @PostMapping("/login")
    ResponseEntity<AuthSessionResponse> login(@Valid @RequestBody Login input, HttpServletRequest request) {
        return respond(accounts.login(input, agent(request)), HttpStatus.OK, request);
    }

    public record PendingVerificationResponse(boolean verificationRequired, String message) {}

    // [#2 | Anh Đoàn] Đăng ký tài khoản học viên mới (201) hoặc gửi email xác nhận nếu đã ghi danh (202).
    // Bước 1 (Đăng ký học viên - cổng CLIENT): POST /api/v1/auth/register
    // - Endpoint công khai (permitAll trong SecurityConfig, yêu cầu Content-Type: application/json).
    // - Có 2 nhánh trả về:
    //   1. Nếu email trùng khách hàng đã ghi danh tại trung tâm nhưng chưa liên kết tài khoản:
    //      -> Trả 202 Accepted (verificationRequired = true), yêu cầu học viên mở email xác nhận.
    //   2. Nếu đăng ký mới bình thường:
    //      -> Tạo tài khoản xong trả 201 Created kèm JWT access token + cookie HttpOnly ec_refresh_client.
    @PostMapping("/register")
    ResponseEntity<?> register(@Valid @RequestBody RegisterStudentRequest input,
                               HttpServletRequest request) {
        var result = accounts.register(input, agent(request));
        if (result.verificationRequired()) {
            return ResponseEntity.status(HttpStatus.ACCEPTED)
                    .cacheControl(CacheControl.noStore())
                    .body(new PendingVerificationResponse(true, result.message()));
        }
        return respond(result.session(), HttpStatus.CREATED, request);
    }

    // [#138 | Anh Đoàn] Xác nhận liên kết email một lần để tạo tài khoản và gắn lớp đã ghi danh.
    // Bước 2 (Xác nhận đăng ký tạm qua link email): POST /api/v1/auth/verify-registration
    // - Dành cho nhánh 202 Accepted ở trên khi học viên bấm link trong email (token dùng 1 lần, hạn 15 phút).
    // - Xác nhận thành công sẽ tạo tài khoản, tự động nối các lớp/ghi danh sẵn có và cấp JWT + cookie phiên.
    @PostMapping("/verify-registration")
    ResponseEntity<AuthSessionResponse> verifyRegistration(@Valid @RequestBody VerifyRegistration input,
                                                           HttpServletRequest request) {
        return respond(accounts.verifyRegistration(input, agent(request)), HttpStatus.OK, request);
    }

    // [#8 | Anh Đoàn] Đổi mật khẩu bắt buộc lần đầu khi kích hoạt tài khoản nhân sự.
    // Chặng 2 (Kích hoạt tài khoản Staff lần đầu): POST /api/v1/auth/first-login-password
    // - Sau khi Staff đăng nhập bằng mật khẩu tạm ở /auth/login (nhận mustChangePassword=true, chưa có token/cookie),
    //   FE chuyển sang màn đổi mật khẩu lần đầu và gọi API này để đặt mật khẩu mới và nhận JWT + cookie ec_refresh_staff.
    @PostMapping("/first-login-password")
    ResponseEntity<AuthSessionResponse> first(@Valid @RequestBody FirstPassword input, HttpServletRequest request) {
        return respond(accounts.firstPassword(input, agent(request)), HttpStatus.OK, request);
    }

    // [#3 | Anh Đoàn] Khôi phục và lấy thông tin phiên hiện tại, vai trò và danh sách quyền.
    @GetMapping("/me")
    AuthUserSession me(@AuthenticationPrincipal SessionPrincipal current) {
        return current.user();
    }

    // [#5 | Anh Đoàn] Xem hồ sơ cá nhân của nhân sự đang đăng nhập (/profile).
    @GetMapping("/me/profile")
    StaffProfileDto profile(@AuthenticationPrincipal SessionPrincipal current) {
        return accounts.profile(current.user());
    }

    // [#6 | Anh Đoàn] Nhân sự tự cập nhật thông tin liên hệ được phép trên trang /profile.
    @PatchMapping("/me/profile")
    StaffProfileDto update(@AuthenticationPrincipal SessionPrincipal current, @Valid @RequestBody UpdateProfile input) {
        return accounts.update(current.user(), input);
    }

    // [#7 | Anh Đoàn] Đổi mật khẩu khi đang đăng nhập (dùng chung STAFF & CLIENT).
    @PostMapping("/change-password")
    MessageResponse change(@AuthenticationPrincipal SessionPrincipal current, @Valid @RequestBody ChangePassword input) {
        accounts.changePassword(current, input);
        return new MessageResponse("Mật khẩu đã được cập nhật.");
    }

    // [#9 | Anh Đoàn] Gửi email chứa liên kết đặt lại mật khẩu cho tài khoản đã tạo.
    @PostMapping("/forgot-password")
    MessageResponse forgot(@Valid @RequestBody ForgotPassword input) {
        accounts.forgot(input);
        return new MessageResponse("Đã gửi liên kết đặt lại mật khẩu.");
    }

    // [#10 | Anh Đoàn] Đặt lại mật khẩu mới từ liên kết một lần (hạn 15 phút) và thu hồi phiên cũ.
    @PostMapping("/reset-password")
    MessageResponse reset(@Valid @RequestBody ResetPassword input) {
        accounts.reset(input);
        return new MessageResponse("Mật khẩu đã được đặt lại. Vui lòng đăng nhập lại.");
    }

    // [#4 | Anh Đoàn] Đăng xuất, thu hồi phiên hiện tại và xóa cookie refresh.
    // Đăng xuất: thu hồi phiên (đánh dấu revoked_at) theo refresh cookie tương ứng với X-Portal và xóa cookie (maxAge=0).
    @PostMapping("/logout")
    ResponseEntity<MessageResponse> logout(@RequestHeader("X-Portal") String portal, HttpServletRequest request) {
        sessions.logout(portal, readCookie(portal, request));
        var cleared = cookie(portal, "", request).maxAge(0).build();
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cleared.toString())
                .body(new MessageResponse("Đã đăng xuất."));
    }

    // [#135 | Anh Đoàn] Gia hạn phiên đăng nhập bằng refresh cookie HttpOnly và xoay vòng token.
    // Gia hạn phiên: gửi kèm header X-Portal ("STAFF" | "CLIENT") và cookie HttpOnly chứa refresh token.
    // - Backend xoay vòng (rotate) refresh token mới trong DB và trả về JWT access token mới.
    @PostMapping("/refresh")
    ResponseEntity<AuthSessionResponse> refresh(@RequestHeader("X-Portal") String portal, HttpServletRequest request) {
        return respond(sessions.refresh(portal, readCookie(portal, request)), HttpStatus.OK, request);
    }

    // Đóng gói phản hồi đăng nhập/refresh:
    // - Gắn Cache-Control: no-store để trình duyệt/proxy không lưu token.
    // - Chỉ set cookie khi refreshToken != null (trường hợp mustChangePassword=true sẽ bỏ qua bước này).
    // - Token có tiền tố "s." là session cookie (tự mất khi đóng trình duyệt); không có "s." (rememberMe) sẽ set maxAge.
    private ResponseEntity<AuthSessionResponse> respond(Renewal result, HttpStatus status, HttpServletRequest request) {
        var response = ResponseEntity.status(status).cacheControl(CacheControl.noStore());
        if (result.refreshToken() != null) {
            var cookie = cookie(result.body().user().portalType(), result.refreshToken(), request);
            if (!result.refreshToken().startsWith("s.")) {
                cookie.maxAge(Duration.between(clock.instant(), result.expiresAt()));
            }
            response.header(HttpHeaders.SET_COOKIE, cookie.build().toString());
        }
        return response.body(result.body());
    }

    // Tách biệt tên cookie giữa hai cổng để đăng nhập Staff và Client trên cùng trình duyệt không ghi đè nhau.
    private String cookieName(String portal) {
        return "CLIENT".equals(portal) ? "ec_refresh_client" : "ec_refresh_staff";
    }

    private String readCookie(String portal, HttpServletRequest request) {
        var cookie = WebUtils.getCookie(request, cookieName(portal));
        return cookie == null ? null : cookie.getValue();
    }

    // Cấu hình cookie bảo mật: HttpOnly (JS không đọc được), SameSite=Strict (chống CSRF), chỉ gửi tới /auth.
    private ResponseCookie.ResponseCookieBuilder cookie(String portal, String token, HttpServletRequest request) {
        return ResponseCookie.from(cookieName(portal), token).httpOnly(true).secure(secure || request.isSecure())
                .sameSite("Strict").path(request.getContextPath() + "/auth");
    }

    private String agent(HttpServletRequest request) {
        return request.getHeader(HttpHeaders.USER_AGENT) == null ? "" : request.getHeader(HttpHeaders.USER_AGENT);
    }
}
