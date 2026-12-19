package englishcenter.modules.iam.service;

import java.time.Clock;
import java.time.Duration;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.infrastructure.mail.ResetMail;
import englishcenter.modules.iam.dto.AuthRequests.*;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.iam.dto.RegisterStudentRequest;
import englishcenter.modules.iam.dto.StaffProfileDto;
import englishcenter.modules.iam.repository.AccountRepository;
import englishcenter.modules.iam.repository.AuthSessionRepository;
import englishcenter.modules.iam.service.RefreshSessionService.Renewal;
import englishcenter.security.authentication.SessionPrincipal;
import englishcenter.security.authentication.TokenSecrets;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static englishcenter.common.normalization.ContactNormalizer.identifierKey;
import static org.springframework.http.HttpStatus.*;

@Service
public class AccountService {
    private final AccountRepository accounts;
    private final AuthSessionRepository sessions;
    private final RefreshSessionService refresh;
    private final PasswordEncoder encoder;
    private final Clock clock;
    private final ResetMail mail;
    private static final Duration LINK_LIFETIME = Duration.ofMinutes(15);
    private final String dummyHash;

    public AccountService(AccountRepository accounts, AuthSessionRepository sessions, RefreshSessionService refresh,
                          PasswordEncoder encoder, Clock clock, ResetMail mail) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.refresh = refresh;
        this.encoder = encoder;
        this.clock = clock;
        this.mail = mail;
        this.dummyHash = encoder.encode(TokenSecrets.generate());
    }

    @Transactional
    public Renewal login(Login input, String agent) {
        var account = verify(input.identifier(), input.password(), "CLIENT".equals(input.portal()));
        if (input.portal() != null && !input.portal().equals(account.portal())) {
            throw new ApiException(FORBIDDEN, "PORTAL_MISMATCH", "STAFF".equals(account.portal())
                    ? "Vui lòng đăng nhập tại Cổng Nhân sự." : "Vui lòng đăng nhập tại Cổng Học viên.");
        }
        var user = sessions.user(account.id(), account.portal()).orElseThrow(AccountService::unavailable);
        return refresh.start(user, Boolean.TRUE.equals(input.rememberMe()), agent);
    }

    public record RegisterResult(Renewal session, boolean verificationRequired, String message) {}

    @Transactional
    public RegisterResult register(RegisterStudentRequest input, String agent) {
        String email = identifierKey(input.email());
        if (accounts.identifierExists(identifierKey(input.username()), email)) {
            throw new ApiException(CONFLICT, "Tên đăng nhập hoặc email đã được sử dụng.");
        }
        String passwordHash = encoder.encode(input.password());
        if (accounts.hasUnlinkedEnrolledLeadByEmail(email)) {
            mail.requireConfigured();
            String token = TokenSecrets.generate();
            accounts.createPendingRegistration(input, email, passwordHash, TokenSecrets.hash(token),
                    clock.instant().plus(LINK_LIFETIME));
            mail.verifyAfterCommit(email, token);
            return new RegisterResult(null, true,
                    "Vui lòng kiểm tra hộp thư và mục Thư rác.");
        }
        UUID id = accounts.register(input, email, passwordHash);
        var user = sessions.activeUser(id, "CLIENT").orElseThrow(() ->
                new ApiException(SERVICE_UNAVAILABLE, "Chưa cấu hình vai trò học viên."));
        return new RegisterResult(refresh.start(user, false, agent), false, "Đăng ký thành công.");
    }

    @Transactional
    public Renewal verifyRegistration(VerifyRegistration input, String agent) {
        var pending = accounts.consumePendingRegistration(TokenSecrets.hash(input.token()), clock.instant())
                .orElseThrow(AccountService::invalidVerification);
        String email = identifierKey(pending.email());
        if (accounts.identifierExists(identifierKey(pending.username()), email)) {
            throw new ApiException(CONFLICT, "Tên đăng nhập hoặc email đã được sử dụng. Vui lòng đăng ký lại hoặc đăng nhập.");
        }
        if (!accounts.hasUnlinkedEnrolledLeadByEmail(email)) throw invalidVerification();
        UUID id = accounts.registerRaw(pending.username(), email, pending.passwordHash(),
                pending.fullName(), pending.phone());
        accounts.linkExistingEnrollmentsByEmail(id, email);
        var user = sessions.activeUser(id, "CLIENT").orElseThrow(AccountService::unavailable);
        return refresh.start(user, false, agent);
    }

    private static ApiException invalidVerification() {
        return new ApiException(BAD_REQUEST, "Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng đăng ký lại.");
    }

    @Transactional
    public Renewal firstPassword(FirstPassword input, String agent) {
        var account = verify(input.identifier(), input.temporaryPassword(), false);
        if (!account.firstLogin() || !"STAFF".equals(account.portal())) {
            throw new ApiException(BAD_REQUEST, "Tài khoản không cần đổi mật khẩu lần đầu.");
        }
        replacePassword(account.id(), input.newPassword(), account.hash(), true, null);
        return refresh.start(sessions.activeUser(account.id(), "STAFF").orElseThrow(AccountService::unavailable),
                false, agent);
    }

    @Transactional
    public void changePassword(SessionPrincipal current, ChangePassword input) {
        UUID id = current.user().userId();
        String hash = accounts.currentHash(id);
        if (!encoder.matches(input.currentPassword(), hash)) {
            throw new ApiException(BAD_REQUEST, "Mật khẩu hiện tại chưa đúng.");
        }
        replacePassword(id, input.newPassword(), hash, false, current.sessionId());
    }

    @Transactional
    public void forgot(ForgotPassword input) {
        String email = identifierKey(input.email());
        var account = accounts.resetAccount(email)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "ACCOUNT_NOT_FOUND", "Tài khoản chưa tồn tại."));
        if (!account.eligible()) throw unavailable();
        mail.requireConfigured();
        String token = TokenSecrets.generate();
        accounts.createReset(account.id(), TokenSecrets.hash(token), clock.instant().plus(LINK_LIFETIME));
        mail.resetAfterCommit(email, token);
    }

    @Transactional
    public void reset(ResetPassword input) {
        UUID id = accounts.consumeReset(TokenSecrets.hash(input.token()), clock.instant())
                .orElseThrow(() -> new ApiException(BAD_REQUEST, "Liên kết đặt lại mật khẩu không còn hiệu lực."));
        replacePassword(id, input.newPassword(), accounts.currentHash(id), false, null);
    }

    public StaffProfileDto profile(AuthUserSession user) {
        return accounts.profile(user);
    }

    @Transactional
    public StaffProfileDto update(AuthUserSession user, UpdateProfile input) {
        String fullName = input.fullName() == null ? null : input.fullName().strip();
        if ((fullName == null && input.phone() == null)
                || (fullName != null && fullName.codePointCount(0, fullName.length()) < 2)) {
            throw new ApiException(BAD_REQUEST, "Kiểm tra họ tên và thông tin cần cập nhật.");
        }
        if (!accounts.update(user.userId(), input.version(), fullName,
                input.phone() == null ? null : input.phone().strip())) {
            throw new ApiException(CONFLICT, "Hồ sơ đã thay đổi. Vui lòng tải lại trang.");
        }
        return accounts.profile(user);
    }

    private AccountRepository.Account verify(String identifier, String password, boolean clientLogin) {
        var account = accounts.login(identifierKey(identifier));
        boolean validPassword = encoder.matches(password, account.map(AccountRepository.Account::hash).orElse(dummyHash));
        if (clientLogin && account.isEmpty() && identifier.contains("@")) {
            throw new ApiException(UNAUTHORIZED, "ACCOUNT_NOT_FOUND",
                    "Tài khoản chưa tồn tại. Vui lòng đăng ký bằng email đã cung cấp cho trung tâm. Nếu đã đăng ký, hãy mở thư xác nhận.");
        }
        if (!validPassword || account.isEmpty()) {
            throw new ApiException(UNAUTHORIZED, "Tên đăng nhập hoặc mật khẩu chưa đúng.");
        }
        if (!"ACTIVE".equals(account.get().status())) throw unavailable();
        return account.get();
    }

    private void replacePassword(UUID id, String password, String previousHash, boolean first, UUID keep) {
        if (encoder.matches(password, previousHash)) {
            throw new ApiException(BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại.");
        }
        accounts.password(id, encoder.encode(password), first);
        sessions.revokeOthers(id, keep);
    }

    private static ApiException unavailable() {
        return new ApiException(FORBIDDEN, "Tài khoản không thể truy cập. Vui lòng liên hệ trung tâm.");
    }
}
