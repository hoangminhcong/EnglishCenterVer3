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

// [Phụ trách: Anh Đoàn] Phase 01 · Nghiệp vụ xác thực, đăng ký học viên, đổi/khôi phục mật khẩu và hồ sơ cá nhân (API #1–2, #5–10, #138).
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

    // [#1 | Anh Đoàn] Nghiệp vụ đăng nhập dùng chung cho Học viên (CLIENT) và Nhân sự (STAFF).
    // Bước 2 (Nghiệp vụ đăng nhập - dùng chung cho cả Học viên CLIENT và Nhân sự STAFF):
    @Transactional
    public Renewal login(Login input, String agent) {
        // 1. Xác thực identifier + password và kiểm tra trạng thái ACTIVE.
        //    Tham số clientLogin = true khi đăng nhập ở cổng CLIENT (bật kiểm tra trả 401 ACCOUNT_NOT_FOUND nếu email chưa có).
        var account = verify(input.identifier(), input.password(), "CLIENT".equals(input.portal()));
        // 2. Chặn đăng nhập nhầm cổng: mật khẩu đúng nhưng tài khoản STAFF đăng nhập ở CLIENT (hoặc ngược lại)
        //    -> trả 403 FORBIDDEN với mã lỗi PORTAL_MISMATCH để FE hiển thị thông báo chuyển cổng.
        if (input.portal() != null && !input.portal().equals(account.portal())) {
            throw new ApiException(FORBIDDEN, "PORTAL_MISMATCH", "STAFF".equals(account.portal())
                    ? "Vui lòng đăng nhập tại Cổng Nhân sự." : "Vui lòng đăng nhập tại Cổng Học viên.");
        }
        // 3. Nạp đầy đủ thông tin phiên từ DB:
        //    - Với Học viên (CLIENT): studentId, branchId, role="STUDENT", permissions và defaultLandingRoute.
        //    - Với Nhân sự (STAFF): employeeId, role, scopeType, permissions và defaultLandingRoute.
        var user = sessions.user(account.id(), account.portal()).orElseThrow(AccountService::unavailable);
        // 4. Tạo phiên auth_sessions, phát hành JWT access token + cookie HttpOnly (ec_refresh_client cho CLIENT).
        //    (Riêng Staff mới có mustChangePassword=true sẽ bị chặn cấp token/cookie ở bước này.)
        return refresh.start(user, Boolean.TRUE.equals(input.rememberMe()), agent);
    }

    public record RegisterResult(Renewal session, boolean verificationRequired, String message) {}

    // [#2 | Anh Đoàn] Đăng ký học viên: tạo ngay (201) hoặc gửi email xác nhận nếu trùng email đã ghi danh (202).
    // Nghiệp vụ đăng ký học viên (chạy trong 1 transaction):
    @Transactional
    public RegisterResult register(RegisterStudentRequest input, String agent) {
        // 1. Chuẩn hóa email/username (lowercase, trim) và kiểm tra trùng lặp -> trùng trả 409 CONFLICT.
        String email = identifierKey(input.email());
        if (accounts.identifierExists(identifierKey(input.username()), email)) {
            throw new ApiException(CONFLICT, "Tên đăng nhập hoặc email đã được sử dụng.");
        }
        // 2. Mã hóa mật khẩu (BCrypt <= 72 byte hoặc PBKDF2 nếu dài hơn).
        String passwordHash = encoder.encode(input.password());
        // 3. Nhánh A: Email khớp với khách hàng (lead) đã ghi danh (ENROLLED) nhưng chưa có tài khoản học viên.
        //    -> Không tạo tài khoản ngay để tránh người lạ chiếm hồ sơ học viên của người khác.
        if (accounts.hasUnlinkedEnrolledLeadByEmail(email)) {
            // Kiểm tra cấu hình Gmail SMTP trước; thiếu cấu hình thì trả 503 để người dùng thử lại sau.
            mail.requireConfigured();
            // Sinh token ngẫu nhiên, chỉ lưu bản hash SHA-256 vào pending_student_registrations (hạn 15 phút).
            String token = TokenSecrets.generate();
            accounts.createPendingRegistration(input, email, passwordHash, TokenSecrets.hash(token),
                    clock.instant().plus(LINK_LIFETIME));
            // Chỉ gửi email xác nhận sau khi transaction commit thành công (tránh gửi mail khi DB rollback).
            mail.verifyAfterCommit(email, token);
            return new RegisterResult(null, true,
                    "Vui lòng kiểm tra hộp thư và mục Thư rác.");
        }
        // 4. Nhánh B: Đăng ký mới hoàn toàn -> tạo luôn user_accounts + student_profiles + role STUDENT.
        UUID id = accounts.register(input, email, passwordHash);
        // 5. Tải phiên hoạt động và phát hành ngay JWT access token + cookie ec_refresh_client.
        var user = sessions.activeUser(id, "CLIENT").orElseThrow(() ->
                new ApiException(SERVICE_UNAVAILABLE, "Chưa cấu hình vai trò học viên."));
        return new RegisterResult(refresh.start(user, false, agent), false, "Đăng ký thành công.");
    }

    // [#138 | Anh Đoàn] Xác nhận liên kết đăng ký tạm qua email, tạo tài khoản, nối các ghi danh cũ và cấp phiên.
    // Nghiệp vụ xác nhận link đăng ký tạm (nhánh A ở trên):
    @Transactional
    public Renewal verifyRegistration(VerifyRegistration input, String agent) {
        // 1. Tra và đánh dấu đã dùng (used_at) token trong pending_student_registrations (khóa FOR UPDATE, dùng 1 lần).
        var pending = accounts.consumePendingRegistration(TokenSecrets.hash(input.token()), clock.instant())
                .orElseThrow(AccountService::invalidVerification);
        String email = identifierKey(pending.email());
        // 2. Kiểm tra lại lần nữa đề phòng username/email vừa bị người khác đăng ký trong lúc chờ xác nhận.
        if (accounts.identifierExists(identifierKey(pending.username()), email)) {
            throw new ApiException(CONFLICT, "Tên đăng nhập hoặc email đã được sử dụng. Vui lòng đăng ký lại hoặc đăng nhập.");
        }
        // 3. Đảm bảo hồ sơ ghi danh theo email vẫn còn hợp lệ và chưa được liên kết.
        if (!accounts.hasUnlinkedEnrolledLeadByEmail(email)) throw invalidVerification();
        // 4. Tạo tài khoản chính thức bằng passwordHash đã lưu sẵn ở bước đăng ký tạm.
        UUID id = accounts.registerRaw(pending.username(), email, pending.passwordHash(),
                pending.fullName(), pending.phone());
        // 5. Tự động liên kết các bản ghi leads, enrollments, placement_queue cũ cùng email vào student_id mới.
        accounts.linkExistingEnrollmentsByEmail(id, email);
        // 6. Cấp phiên đăng nhập (JWT + cookie ec_refresh_client).
        var user = sessions.activeUser(id, "CLIENT").orElseThrow(AccountService::unavailable);
        return refresh.start(user, false, agent);
    }

    private static ApiException invalidVerification() {
        return new ApiException(BAD_REQUEST, "Liên kết không hợp lệ hoặc đã hết hạn. Vui lòng đăng ký lại.");
    }
    // Hàm xác thực thông tin đăng nhập dùng chung cho login và firstPassword:
    // - Luôn gọi encoder.matches(...) kể cả khi không tìm thấy tài khoản (so với dummyHash) để tránh timing attack.
    // - Nhánh riêng cho Học viên (clientLogin = true): nếu nhập email (có ký tự '@') mà chưa có tài khoản trong user_accounts
    //   -> trả 401 ACCOUNT_NOT_FOUND (không tiết lộ email đã ghi danh hay chưa) để FE gợi ý đăng ký hoặc mở thư xác nhận.
    // - Sai mật khẩu hoặc nhập username không tồn tại: trả 401 chung chung để tránh dò tài khoản.
    // - Tài khoản bị khóa/ngừng hoạt động (status != ACTIVE): trả 403 FORBIDDEN.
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

    // [#8 | Anh Đoàn] Kích hoạt tài khoản nhân sự bằng đổi mật khẩu lần đầu và cấp JWT + cookie phiên.
    // Chặng 2 (Nghiệp vụ kích hoạt tài khoản Staff khi đăng nhập lần đầu):
    @Transactional
    public Renewal firstPassword(FirstPassword input, String agent) {
        // 1. Xác thực lại username/email + mật khẩu tạm do Admin cấp và kiểm tra tài khoản đang ACTIVE.
        var account = verify(input.identifier(), input.temporaryPassword(), false);
        // 2. Chỉ áp dụng cho tài khoản cổng STAFF đang bật cờ must_change_password = true.
        if (!account.firstLogin() || !"STAFF".equals(account.portal())) {
            throw new ApiException(BAD_REQUEST, "Tài khoản không cần đổi mật khẩu lần đầu.");
        }
        // 3. Đổi sang mật khẩu mới (khác mật khẩu tạm), tắt cờ must_change_password = false, thu hồi mọi phiên cũ.
        replacePassword(account.id(), input.newPassword(), account.hash(), true, null);
        // 4. Lúc này mới tạo phiên auth_sessions, phát hành JWT access token và cookie refresh ec_refresh_staff.
        return refresh.start(sessions.activeUser(account.id(), "STAFF").orElseThrow(AccountService::unavailable),
                false, agent);
    }

    // [#7 | Anh Đoàn] Đổi mật khẩu khi đang đăng nhập, kiểm tra mật khẩu cũ và thu hồi các phiên khác.
    @Transactional
    public void changePassword(SessionPrincipal current, ChangePassword input) {
        UUID id = current.user().userId();
        String hash = accounts.currentHash(id);
        if (!encoder.matches(input.currentPassword(), hash)) {
            throw new ApiException(BAD_REQUEST, "Mật khẩu hiện tại chưa đúng.");
        }
        replacePassword(id, input.newPassword(), hash, false, current.sessionId());
    }

    // [#9 | Anh Đoàn] Tạo token đặt lại mật khẩu (hạn 15 phút) và gửi email sau khi commit transaction.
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

    // [#10 | Anh Đoàn] Tiêu thụ token đặt lại mật khẩu một lần, cập nhật mật khẩu mới và thu hồi mọi phiên.
    @Transactional
    public void reset(ResetPassword input) {
        UUID id = accounts.consumeReset(TokenSecrets.hash(input.token()), clock.instant())
                .orElseThrow(() -> new ApiException(BAD_REQUEST, "Liên kết đặt lại mật khẩu không còn hiệu lực."));
        replacePassword(id, input.newPassword(), accounts.currentHash(id), false, null);
    }

    // [#5 | Anh Đoàn] Lấy hồ sơ cá nhân của nhân sự đang đăng nhập.
    public StaffProfileDto profile(AuthUserSession user) {
        return accounts.profile(user);
    }

    // [#6 | Anh Đoàn] Cập nhật họ tên/SĐT cá nhân của nhân sự (có kiểm tra version).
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
