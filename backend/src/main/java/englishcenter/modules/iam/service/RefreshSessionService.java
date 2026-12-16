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

    @Transactional
    public Renewal start(AuthUserSession user, boolean rememberMe, String userAgent) {
        if (user.mustChangePassword()) {
            return new Renewal(new AuthSessionResponse("", 0, user), null, null);
        }
        String token = (rememberMe ? "" : "s.") + TokenSecrets.generate();
        UUID sessionId = UUID.randomUUID();
        Instant expiry = clock.instant().plus(Duration.ofDays(rememberMe ? 7 : 1));
        sessions.create(sessionId, user.userId(), user.portalType(), TokenSecrets.hash(token), expiry, userAgent);
        return issue(user, sessionId, expiry, token);
    }

    public void logout(String portal, String token) {
        if (token != null && TOKEN.matcher(token).matches()) sessions.revoke(portal, TokenSecrets.hash(token));
    }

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
