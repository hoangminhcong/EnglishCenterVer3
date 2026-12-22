package englishcenter.modules.iam.service;

import java.time.Clock;
import java.util.Map;
import java.util.Objects;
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

    @Transactional(readOnly = true)
    public Matrix roles(AuthUserSession user) {
        require(user, "roles.view");
        return directory.matrix();
    }

    @Transactional(readOnly = true)
    private static void checkScope(String role, Profile profile) {
        if ("ACCOUNTANT".equals(role) && !"ALL".equals(profile.scope())) {
            throw new ApiException(BAD_REQUEST, "Kế toán cần phạm vi toàn trung tâm.");
        }
    }

    public Accounts list(AuthUserSession user, Filter filter, PageQuery page) {
        require(user, "accounts.view");
        return directory.list(filter, page);
    }

    @Transactional
    public Created create(SessionPrincipal caller, Create input) {
        UUID id = UUID.randomUUID();
        var actor = authorizeWrite(caller, id, "accounts.create");
        if ("ADMIN".equals(input.role())) require(actor, "accounts.grant_admin");
        var role = admin.role(input.role());
        var profile = new Profile(input.fullName(), value(input.phone(), ""), input.branchId(), input.departmentId(),
                value(input.scopeType(), role.defaultScopeType()), value(input.jobTitle(), ""));
        checkScope(input.role(), profile);
        validate(profile, null);
        String email = identifierKey(input.email());
        if (accounts.identifierExists(identifierKey(input.username()), email)) {
            throw new ApiException(CONFLICT, "Tên đăng nhập hoặc email đã được sử dụng.");
        }
        String temporary = temporaryPassword();
        admin.create(actor.userId(), id, input.username(), email, encoder.encode(temporary), role.id(), profile);
        admin.audit(actor.userId(), id, "CREATED", Map.of("role", input.role(), "scopeType", profile.scope()));
        return new Created(directory.get(id), temporary);
    }

    @Transactional
    public ManagedUserAccountDto update(SessionPrincipal caller, UUID id, Update input) {
        var actor = authorizeWrite(caller, id, "accounts.update");
        var before = staff(id);
        checkVersion(before, input.version());
        String role = value(input.role(), before.role());
        boolean changedRole = !role.equals(before.role());
        if (changedRole && "ADMIN".equals(role)) require(actor, "accounts.grant_admin");
        var next = changedRole ? admin.role(role) : null;
        String scope = value(input.scopeType(), next == null ? before.scopeType() : next.defaultScopeType());
        if (actor.userId().equals(id) && (changedRole || !"ALL".equals(scope))) {
            throw new ApiException(CONFLICT, "Không thể tự thay đổi vai trò hoặc phạm vi quản trị.");
        }
        var profile = new Profile(value(input.fullName(), before.fullName()), value(input.phone(), before.phone()),
                input.branchId() == null ? before.branchId() : input.branchId().id(),
                input.departmentId() == null ? before.departmentId() : input.departmentId().id(),
                scope, value(input.jobTitle(), before.jobTitle()));
        checkScope(role, profile);
        validate(profile, before);
        admin.update(actor.userId(), id, next == null ? null : next.id(), profile);
        if (changedRole || !scope.equals(before.scopeType()) || !Objects.equals(profile.branchId(), before.branchId())) {
            sessions.revokeOthers(id, caller.sessionId());
        }
        admin.audit(actor.userId(), id, "UPDATED", Map.of("previousRole", before.role(), "role", role,
                "previousScope", before.scopeType(), "scopeType", scope));
        return directory.get(id);
    }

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

    private AuthUserSession authorizeWrite(SessionPrincipal caller, UUID id, String permission) {
        require(caller.user(), permission);
        UUID actor = caller.user().userId();
        admin.lock(actor, id);
        var live = sessions.authenticated(caller.sessionId(), actor, "STAFF", clock.instant())
                .orElseThrow(() -> new ApiException(UNAUTHORIZED, "Phiên đăng nhập đã hết hạn."));
        require(live, permission);
        return live;
    }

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

    private void validate(Profile profile, ManagedUserAccountDto before) {
        if ("BRANCH".equals(profile.scope()) && profile.branchId() == null) {
            throw new ApiException(BAD_REQUEST, "Vui lòng chọn cơ sở cho phạm vi theo cơ sở.");
        }
        if (profile.branchId() != null && (before == null || !profile.branchId().equals(before.branchId()))
                && !admin.activeBranch(profile.branchId())) {
            throw new ApiException(BAD_REQUEST, "Cơ sở không tồn tại hoặc đã ngừng hoạt động.");
        }
        if (profile.departmentId() != null && (before == null || !profile.departmentId().equals(before.departmentId()))
                && !admin.activeDepartment(profile.departmentId())) {
            throw new ApiException(BAD_REQUEST, "Phòng ban không tồn tại hoặc đã ngừng hoạt động.");
        }
    }

    private static void checkVersion(ManagedUserAccountDto before, Integer version) {
        if (version != null && version != before.version()) {
            throw new ApiException(CONFLICT, "Tài khoản đã thay đổi. Vui lòng tải lại dữ liệu.");
        }
    }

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
