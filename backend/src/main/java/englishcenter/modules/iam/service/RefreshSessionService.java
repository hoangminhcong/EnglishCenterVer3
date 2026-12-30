package englishcenter.modules.iam.service;

import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.security.authentication.TokenSecrets;
import java.util.regex.Pattern;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthSessionResponse;
import englishcenter.modules.iam.repository.AuthSessionRepository;
import englishcenter.security.jwt.AccessTokenIssuer;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// [Phụ trách: Anh Đoàn] Phase 01 · Quản lý vòng đời phiên đăng nhập, phát hành JWT và xoay vòng refresh token (API #4, #135).
@Service
public class RefreshSessionService {
    private static final Pattern TOKEN = Pattern.compile("(?:s[.])?[A-Za-z0-9_-]{43}");
    private final AuthSessionRepository sessions;
    private final AccessTokenIssuer issuer;
    private final Clock clock;

    public RefreshSessionService(AuthSessionRepository sessions, AccessTokenIssuer issuer, Clock clock) {
        this.sessions = sessions;
        this.issuer = issuer;
        this.clock = clock;
    }

    public record Renewal(AuthSessionResponse body, String refreshToken, Instant expiresAt) {
        @Override
        public String toString() {
            return "Renewal[redacted]";
        }
    }

    // [#135 | Anh Đoàn] Gia hạn phiên bằng xoay vòng refresh token một lần và cấp JWT access token mới.
    // Gia hạn phiên (refresh token rotation):
    // - Sinh refresh token mới (giữ nguyên tiền tố "s." nếu là session cookie) và thay thế hash nguyên tử trong DB.
    // - Mỗi refresh token chỉ dùng được 1 lần; hạn tối đa của phiên (expiresAt) giữ nguyên không kéo dài vô hạn.
    @Transactional
    public Renewal refresh(String portal, String token) {
        if (token == null || !TOKEN.matcher(token).matches()) throw invalidSession();

        String replacement = (token.startsWith("s.") ? "s." : "") + TokenSecrets.generate();
        var session = sessions.rotate(portal, TokenSecrets.hash(token), TokenSecrets.hash(replacement), clock.instant())
                .orElseThrow(RefreshSessionService::invalidSession);
        var user = sessions.activeUser(session.userId(), portal)
                .orElseThrow(RefreshSessionService::invalidSession);

        return issue(user, session.id(), session.expiresAt(), replacement);
    }

    // [Dùng bởi #1, #2, #8, #138 | Anh Đoàn] Khởi tạo phiên auth_sessions, lưu SHA-256 refresh token và phát hành JWT.
    @Transactional
    public Renewal start(AuthUserSession user, boolean rememberMe, String userAgent) {
        // Staff mới được Admin tạo (hoặc vừa bị reset mật khẩu) có mustChangePassword = true:
        // Chặn cấp phiên, trả accessToken rỗng và không set cookie -> buộc đổi mật khẩu ở /auth/first-login-password.
        if (user.mustChangePassword()) {
            return new Renewal(new AuthSessionResponse("", 0, user), null, null);
        }
        // Tạo refresh token ngẫu nhiên: tiền tố "s." cho phiên tạm (hạn server 24h), không tiền tố nếu rememberMe (7 ngày).
        String token = (rememberMe ? "" : "s.") + TokenSecrets.generate();
        UUID sessionId = UUID.randomUUID();
        Instant expiry = clock.instant().plus(Duration.ofDays(rememberMe ? 7 : 1));
        // DB chỉ lưu mã băm SHA-256 của refresh token để phòng lộ token gốc khi đọc DB.
        sessions.create(sessionId, user.userId(), user.portalType(), TokenSecrets.hash(token), expiry, userAgent);
        return issue(user, sessionId, expiry, token);
    }

    // [#4 | Anh Đoàn] Đăng xuất: thu hồi phiên khớp với hash của refresh token trong cổng tương ứng.
    public void logout(String portal, String token) {
        if (token != null && TOKEN.matcher(token).matches()) sessions.revoke(portal, TokenSecrets.hash(token));
    }

    // Phát hành JWT HS256 (hạn tối đa 15 phút và không vượt quá hạn phiên refresh).
    // JWT chỉ mang userId (sub), sessionId (sid) và portal; quyền thực tế luôn kiểm tra lại từ DB trên mỗi request.
    private Renewal issue(AuthUserSession user, UUID sessionId, Instant expiry, String replacement) {
        Instant now = clock.instant().truncatedTo(ChronoUnit.SECONDS);
        long seconds = Math.min(AccessTokenIssuer.LIFETIME.toSeconds(), now.until(expiry, ChronoUnit.SECONDS));
        if (seconds <= 0) throw invalidSession();
        String jwt = issuer.issue(user.userId(), sessionId, user.portalType(), now, now.plusSeconds(seconds));
        return new Renewal(new AuthSessionResponse(jwt, seconds, user), replacement, expiry);
    }

    private static ApiException invalidSession() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "Phiên không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.");
    }
}
