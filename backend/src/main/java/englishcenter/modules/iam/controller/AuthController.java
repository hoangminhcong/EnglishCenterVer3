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

    @PostMapping("/login")
    ResponseEntity<AuthSessionResponse> login(@Valid @RequestBody Login input, HttpServletRequest request) {
        return respond(accounts.login(input, agent(request)), HttpStatus.OK, request);
    }

    public record PendingVerificationResponse(boolean verificationRequired, String message) {}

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

    @PostMapping("/verify-registration")
    ResponseEntity<AuthSessionResponse> verifyRegistration(@Valid @RequestBody VerifyRegistration input,
                                                           HttpServletRequest request) {
        return respond(accounts.verifyRegistration(input, agent(request)), HttpStatus.OK, request);
    }

    @PostMapping("/first-login-password")
    ResponseEntity<AuthSessionResponse> first(@Valid @RequestBody FirstPassword input, HttpServletRequest request) {
        return respond(accounts.firstPassword(input, agent(request)), HttpStatus.OK, request);
    }

    @GetMapping("/me")
    AuthUserSession me(@AuthenticationPrincipal SessionPrincipal current) {
        return current.user();
    }

    @GetMapping("/me/profile")
    StaffProfileDto profile(@AuthenticationPrincipal SessionPrincipal current) {
        return accounts.profile(current.user());
    }

    @PatchMapping("/me/profile")
    StaffProfileDto update(@AuthenticationPrincipal SessionPrincipal current, @Valid @RequestBody UpdateProfile input) {
        return accounts.update(current.user(), input);
    }

    @PostMapping("/change-password")
    MessageResponse change(@AuthenticationPrincipal SessionPrincipal current, @Valid @RequestBody ChangePassword input) {
        accounts.changePassword(current, input);
        return new MessageResponse("Mật khẩu đã được cập nhật.");
    }

    @PostMapping("/forgot-password")
    MessageResponse forgot(@Valid @RequestBody ForgotPassword input) {
        accounts.forgot(input);
        return new MessageResponse("Nếu tài khoản hợp lệ, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu.");
    }

    @PostMapping("/reset-password")
    MessageResponse reset(@Valid @RequestBody ResetPassword input) {
        accounts.reset(input);
        return new MessageResponse("Mật khẩu đã được đặt lại. Vui lòng đăng nhập lại.");
    }

    @PostMapping("/logout")
    ResponseEntity<MessageResponse> logout(@RequestHeader("X-Portal") String portal, HttpServletRequest request) {
        sessions.logout(portal, readCookie(portal, request));
        var cleared = cookie(portal, "", request).maxAge(0).build();
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cleared.toString())
                .body(new MessageResponse("Đã đăng xuất."));
    }

    @PostMapping("/refresh")
    ResponseEntity<AuthSessionResponse> refresh(@RequestHeader("X-Portal") String portal, HttpServletRequest request) {
        return respond(sessions.refresh(portal, readCookie(portal, request)), HttpStatus.OK, request);
    }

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

    private String cookieName(String portal) {
        return "CLIENT".equals(portal) ? "ec_refresh_client" : "ec_refresh_staff";
    }

    private String readCookie(String portal, HttpServletRequest request) {
        var cookie = WebUtils.getCookie(request, cookieName(portal));
        return cookie == null ? null : cookie.getValue();
    }

    private ResponseCookie.ResponseCookieBuilder cookie(String portal, String token, HttpServletRequest request) {
        return ResponseCookie.from(cookieName(portal), token).httpOnly(true).secure(secure || request.isSecure())
                .sameSite("Strict").path(request.getContextPath() + "/auth");
    }

    private String agent(HttpServletRequest request) {
        return request.getHeader(HttpHeaders.USER_AGENT) == null ? "" : request.getHeader(HttpHeaders.USER_AGENT);
    }
}
