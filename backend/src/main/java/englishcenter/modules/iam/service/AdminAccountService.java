package englishcenter.modules.iam.service;

import java.time.Clock;
import java.util.Map;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.iam.dto.AdminRequests.*;
import englishcenter.modules.iam.dto.AdminResponses.*;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.iam.dto.ManagedUserAccountDto;
import englishcenter.modules.iam.repository.AccountRepository;
import englishcenter.modules.iam.repository.AdminAccountRepository;
import englishcenter.modules.iam.repository.AdminAccountRepository.Profile;
import englishcenter.modules.iam.repository.AdminDirectory;
import englishcenter.modules.iam.repository.AuthSessionRepository;
import englishcenter.security.authentication.SessionPrincipal;
import englishcenter.security.authentication.TokenSecrets;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static englishcenter.common.normalization.ContactNormalizer.identifierKey;
import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Anh Đoàn] Phase 02 · Nghiệp vụ Admin quản trị tài khoản nhân sự/học viên, khóa/mở khóa và cấp mật khẩu tạm (API #50–56).
@Service
public class AdminAccountService {
    private final AdminDirectory directory;
    private final AdminAccountRepository admin;
    private final AccountRepository accounts;
    private final AuthSessionRepository sessions;
    private final PasswordEncoder encoder;
    private final Clock clock;

    public AdminAccountService(AdminDirectory directory, AdminAccountRepository admin, AccountRepository accounts,
                               AuthSessionRepository sessions, PasswordEncoder encoder, Clock clock) {
        this.directory = directory;
        this.admin = admin;
        this.accounts = accounts;
        this.sessions = sessions;
        this.encoder = encoder;
        this.clock = clock;
    }

    // [#50 | Anh Đoàn] Xem ma trận 5 vai trò nhân sự cố định và danh sách quyền đi kèm.
    @Transactional(readOnly = true)
    public Matrix roles(AuthUserSession user) {
        require(user, "roles.view");
        return directory.matrix();
    }

    // [#51 | Anh Đoàn] Tra cứu danh sách tài khoản Nhân sự / Học viên theo bộ lọc và phân trang.
    @Transactional(readOnly = true)
    public Accounts list(AuthUserSession user, Filter filter, PageQuery page) {
        require(user, "accounts.view");
        return directory.list(filter, page);
    }

    // [#52 | Anh Đoàn] Tạo tài khoản nhân sự mới, cấp mật khẩu tạm 20 ký tự và ghi audit log.
    // Bước 2 (Chặng 1 - Nghiệp vụ tạo tài khoản nhân sự):
    // Chạy toàn bộ trong 1 transaction; lỗi ở bất kỳ bước nào sẽ rollback cả 4 bảng.
    @Transactional
    public Created create(SessionPrincipal caller, Create input) {
        UUID id = UUID.randomUUID();
        // 1. Kiểm tra quyền Admin + khóa dòng user_accounts + xác minh lại phiên live trong DB.
        var actor = authorizeWrite(caller, id, "accounts.create");
        // 2. Nếu tạo vai trò ADMIN thì bắt buộc phải có thêm quyền đặc biệt "accounts.grant_admin".
        if ("ADMIN".equals(input.role())) require(actor, "accounts.grant_admin");
        // 3. Tra vai trò hợp lệ thuộc cổng STAFF (ADMIN/SALES/ACADEMIC/TEACHER/ACCOUNTANT) và lấy scope mặc định.
        var role = admin.role(input.role());
        var profile = new Profile(input.fullName(), value(input.phone(), ""));
        // 4. Chuẩn hóa email/username (lowercase, trim) và kiểm tra trùng lặp -> trùng trả 409 CONFLICT.
        String email = identifierKey(input.email());
        if (accounts.identifierExists(identifierKey(input.username()), email)) {
            throw new ApiException(CONFLICT, "Tên đăng nhập hoặc email đã được sử dụng.");
        }
        // 5. Sinh mật khẩu tạm ngẫu nhiên 20 ký tự (chỉ trả ra 1 lần trong response để Admin bàn giao).
        String temporary = temporaryPassword();
        // 6. Ghi 3 bảng: user_accounts (must_change_password = TRUE), employee_profiles, user_role_assignments.
        admin.create(actor.userId(), id, input.username(), email, encoder.encode(temporary), role.id(), profile);
        // 7. Ghi nhật ký kiểm toán (audit log) ai đã tạo tài khoản nào, với vai trò và phạm vi gì.
        admin.audit(actor.userId(), id, "CREATED", Map.of("role", input.role(), "scopeType", role.defaultScopeType()));
        return new Created(directory.get(id), temporary);
    }

    // [#53 | Anh Đoàn] Cập nhật thông tin/vai trò nhân sự (kiểm tra version, thu hồi phiên nếu đổi vai trò, ghi audit log).
    @Transactional
    public ManagedUserAccountDto update(SessionPrincipal caller, UUID id, Update input) {
        var actor = authorizeWrite(caller, id, "accounts.update");
        var before = staff(id);
        checkVersion(before, input.version());
        String role = value(input.role(), before.role());
        boolean changedRole = !role.equals(before.role());
        if (changedRole && "ADMIN".equals(role)) require(actor, "accounts.grant_admin");
        var next = changedRole ? admin.role(role) : null;
        String scope = next == null ? before.scopeType() : next.defaultScopeType();
        if (actor.userId().equals(id) && changedRole) {
            throw new ApiException(CONFLICT, "Không thể tự thay đổi vai trò quản trị.");
        }
        var profile = new Profile(value(input.fullName(), before.fullName()), value(input.phone(), before.phone()));
        admin.update(actor.userId(), id, next == null ? null : next.id(), profile);
        if (changedRole) {
            sessions.revokeOthers(id, caller.sessionId());
        }
        admin.audit(actor.userId(), id, "UPDATED", Map.of("previousRole", before.role(), "role", role,
                "previousScope", before.scopeType(), "scopeType", scope));
        return directory.get(id);
    }

    // [#54 (lock=true), #55 (lock=false) | Anh Đoàn] Khóa hoặc mở khóa tài khoản nhân sự/học viên (thu hồi phiên khi khóa, ghi audit log).
    @Transactional
    public ManagedUserAccountDto changeStatus(SessionPrincipal caller, UUID id, boolean lock, StatusChange input) {
        var actor = authorizeWrite(caller, id, "accounts.lock");
        var before = directory.get(id);
        if (input != null) checkVersion(before, input.version());
        if (actor.userId().equals(id)) throw new ApiException(CONFLICT, "Không thể tự khóa tài khoản đang dùng.");
        if (!(lock ? "ACTIVE" : "LOCKED").equals(before.status())) {
            throw new ApiException(CONFLICT, "Trạng thái hiện tại không cho phép thao tác này.");
        }
        admin.status(id, lock ? "LOCKED" : "ACTIVE");
        if (lock) {
            sessions.revokeOthers(id, null);
            accounts.invalidateResets(id);
        }
        String reason = input == null ? "" : value(input.reason(), "");
        admin.audit(actor.userId(), id, lock ? "LOCKED" : "UNLOCKED",
                reason.isEmpty() ? Map.of() : Map.of("reason", reason));
        return directory.get(id);
    }

    // [#56 | Anh Đoàn] Cấp lại mật khẩu tạm mới cho nhân sự, bật mustChangePassword và thu hồi mọi phiên cũ.
    @Transactional
    public PasswordReset reset(SessionPrincipal caller, UUID id) {
        var actor = authorizeWrite(caller, id, "accounts.reset_password");
        var before = staff(id);
        if (actor.userId().equals(id)) throw new ApiException(CONFLICT, "Hãy đổi mật khẩu trong hồ sơ cá nhân.");
        if ("DEACTIVATED".equals(before.status())) throw new ApiException(CONFLICT, "Tài khoản đã ngừng hoạt động.");
        String temporary = temporaryPassword();
        admin.reset(id, encoder.encode(temporary));
        accounts.invalidateResets(id);
        sessions.revokeOthers(id, null);
        admin.audit(actor.userId(), id, "PASSWORD_RESET", Map.of("mustChangePassword", true));
        return new PasswordReset(id, temporary, true);
    }

    // Xác thực ghi an toàn chống race condition:
    // 1. Kiểm tra quyền sơ bộ từ phiên trong SecurityContext.
    // 2. Khóa (FOR UPDATE) bản ghi người thao tác & mục tiêu theo thứ tự UUID cố định để tránh deadlock.
    // 3. Truy vấn lại phiên live từ DB và kiểm tra quyền lần 2 (chặn trường hợp Admin vừa bị khóa/hạ quyền).
    private AuthUserSession authorizeWrite(SessionPrincipal caller, UUID id, String permission) {
        require(caller.user(), permission);
        UUID actor = caller.user().userId();
        admin.lock(actor, id);
        var live = sessions.authenticated(caller.sessionId(), actor, "STAFF", clock.instant())
                .orElseThrow(() -> new ApiException(UNAUTHORIZED, "Phiên đăng nhập đã hết hạn."));
        require(live, permission);
        return live;
    }

    // Chỉ cho phép nhân sự cổng STAFF, vai trò ADMIN, phạm vi ALL và có đúng mã quyền yêu cầu.
    private static void require(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())
                || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác này.");
        }
    }

    private ManagedUserAccountDto staff(UUID id) {
        var user = directory.get(id);
        if (!"STAFF".equals(user.accountType())) throw new ApiException(NOT_FOUND, "Không tìm thấy tài khoản nhân sự.");
        return user;
    }

    private static void checkVersion(ManagedUserAccountDto before, Integer version) {
        if (version != null && version != before.version()) {
            throw new ApiException(CONFLICT, "Tài khoản đã thay đổi. Vui lòng tải lại dữ liệu.");
        }
    }

    // Sinh mật khẩu tạm 20 ký tự ngẫu nhiên, đảm bảo có đủ 4 nhóm: chữ hoa, chữ thường, số và ký tự đặc biệt.
    private static String temporaryPassword() {
        // Keep the full password random while satisfying the staff portal's four character classes.
        String candidate;
        do {
            candidate = TokenSecrets.generate().substring(0, 20);
        } while (!candidate.chars().anyMatch(Character::isUpperCase)
                || !candidate.chars().anyMatch(Character::isLowerCase)
                || !candidate.chars().anyMatch(Character::isDigit)
                || candidate.chars().allMatch(Character::isLetterOrDigit));
        return candidate;
    }

    private static String value(String input, String fallback) {
        return input == null ? fallback : input.strip();
    }
}
