package englishcenter.modules.iam.repository;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.iam.dto.RegisterStudentRequest;
import englishcenter.modules.iam.dto.StaffProfileDto;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AccountRepository {
    private final JdbcClient jdbc;

    public AccountRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record StudentAccount(UUID studentId, String username) {}

    private static final String STUDENT_ACCOUNTS = """
            SELECT s.id AS student_id, u.username
            FROM user_accounts u JOIN student_profiles s ON s.user_id=u.id
            WHERE u.account_type='STUDENT' AND u.portal_type='CLIENT'
            """;

    public Optional<StudentAccount> linkedStudent(UUID studentId, boolean lock) {
        return jdbc.sql(STUDENT_ACCOUNTS + " AND s.id=?" + (lock ? " FOR SHARE OF u,s" : ""))
                .param(studentId).query(StudentAccount.class).optional();
    }

    public List<StudentAccount> studentCandidates(String email, boolean lock) {
        return jdbc.sql(STUDENT_ACCOUNTS + " AND u.status='ACTIVE' AND lower(trim(u.email))=lower(?)"
                        + (lock ? " FOR SHARE OF u,s" : ""))
                .param(email).query(StudentAccount.class).list();
    }

    public record Account(UUID id, String portal, String status, String hash, boolean firstLogin) {
        @Override public String toString() { return "Account[redacted]"; }
    }

    // Tìm tài khoản đăng nhập theo username hoặc email (không phân biệt hoa thường) và khóa FOR UPDATE
    // để đồng bộ với các thao tác khóa tài khoản / đổi mật khẩu đang diễn ra song song.
    public Optional<Account> login(String identifier) {
        List<Account> accounts = jdbc.sql("""
                SELECT id, portal_type, status, password_hash, must_change_password FROM user_accounts
                WHERE LOWER(username) = ? OR LOWER(email) = ? FOR UPDATE
                """).params(identifier, identifier)
                .query((rs, i) -> new Account(rs.getObject("id", UUID.class), rs.getString("portal_type"),
                        rs.getString("status"), rs.getString("password_hash"), rs.getBoolean("must_change_password")))
                .list();
        return accounts.size() == 1 ? Optional.of(accounts.getFirst()) : Optional.empty();
    }

    // Kiểm tra chéo: username hoặc email đã tồn tại ở cột username hay email của user_accounts chưa (không phân biệt hoa thường).
    public boolean identifierExists(String username, String email) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM user_accounts
                WHERE LOWER(username) IN (?, ?) OR LOWER(email) IN (?, ?))
                """).params(username, email, username, email).query(Boolean.class).single();
    }

    public UUID register(RegisterStudentRequest input, String email, String hash) {
        return registerRaw(input.username(), email, hash, input.fullName(), input.phone());
    }

    // Tạo đồng bộ 4 bảng cho tài khoản học viên mới:
    // 1. user_accounts (account_type='STUDENT', portal_type='CLIENT').
    // 2. student_profiles với mã học viên dạng "HV-<uuid>".
    // 3. user_role_assignments gắn vai trò STUDENT.
    // 4. account_audit_logs ghi sự kiện CREATED.
    public UUID registerRaw(String username, String email, String hash, String fullName, String phone) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO user_accounts(id, username, email, password_hash, full_name, phone, account_type, portal_type)
                VALUES (?, ?, ?, ?, ?, ?, 'STUDENT', 'CLIENT')
                """).params(id, username, email, hash, fullName, phone).update();
        jdbc.sql("""
                INSERT INTO student_profiles(id, user_id, student_code, full_name, phone, email, created_by_user_id)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """).params(UUID.randomUUID(), id, "HV-" + id, fullName, phone, email, id).update();
        jdbc.sql("""
                INSERT INTO user_role_assignments(user_id, role_id) SELECT ?, id FROM roles WHERE code = 'STUDENT'
                """).param(id).update();
        audit(id, "CREATED");
        return id;
    }

    public record PendingRegistration(UUID id, String username, String email, String passwordHash,
                                      String fullName, String phone) {
        @Override public String toString() { return "PendingRegistration[redacted]"; }
    }

    // Kiểm tra email có đang gắn với lead đã ghi danh (ENROLLED) mà chưa liên kết tài khoản học viên nào không.
    public boolean hasUnlinkedEnrolledLeadByEmail(String email) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1
                    FROM leads l
                    JOIN enrollments e ON e.lead_id = l.id
                    WHERE LOWER(TRIM(l.email)) = LOWER(?)
                      AND l.linked_student_id IS NULL
                      AND e.student_id IS NULL AND e.registration_status = 'ENROLLED'
                )
                """).param(email).query(Boolean.class).single();
    }

    // Lưu đăng ký tạm chờ xác thực email: vô hiệu hóa các link cũ chưa dùng của cùng email trước khi tạo bản ghi mới.
    public void createPendingRegistration(RegisterStudentRequest input, String email, String passwordHash,
                                          String tokenHash, Instant expiresAt) {
        jdbc.sql("UPDATE pending_student_registrations SET used_at = CURRENT_TIMESTAMP WHERE LOWER(email) = LOWER(?) AND used_at IS NULL")
                .param(email).update();
        jdbc.sql("""
                INSERT INTO pending_student_registrations(username, email, password_hash, full_name, phone, token_hash, expires_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """).params(input.username(), email, passwordHash, input.fullName(), input.phone(),
                        tokenHash, expiresAt.atOffset(ZoneOffset.UTC)).update();
    }

    // Tiêu thụ token xác thực đăng ký (dùng 1 lần): khóa dòng FOR UPDATE, kiểm tra chưa dùng & còn hạn rồi đánh dấu used_at.
    public Optional<PendingRegistration> consumePendingRegistration(String tokenHash, Instant now) {
        var found = jdbc.sql("""
                SELECT id, username, email, password_hash, full_name, phone
                FROM pending_student_registrations
                WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
                FOR UPDATE
                """).params(tokenHash, now.atOffset(ZoneOffset.UTC))
                .query((rs, i) -> new PendingRegistration(
                        rs.getObject("id", UUID.class),
                        rs.getString("username"),
                        rs.getString("email"),
                        rs.getString("password_hash"),
                        rs.getString("full_name"),
                        rs.getString("phone")))
                .optional();
        if (found.isEmpty()) return Optional.empty();
        int updated = jdbc.sql("""
                UPDATE pending_student_registrations SET used_at = CURRENT_TIMESTAMP
                WHERE id = ? AND used_at IS NULL
                """).param(found.get().id()).update();
        return updated == 1 ? found : Optional.empty();
    }

    // Nối toàn bộ dữ liệu học tập đã có trước khi học viên tạo tài khoản theo email khớp:
    // 1. Gắn linked_student_id cho bảng leads.
    // 2. Gắn student_id cho các bản ghi enrollments (ENROLLED) và hàng đợi xếp lớp placement_queue.
    // 3. Đồng bộ learning_status trên student_profiles theo trạng thái ghi danh mới nhất (ưu tiên STUDYING).
    public void linkExistingEnrollmentsByEmail(UUID userId, String email) {
        UUID studentId = jdbc.sql("SELECT id FROM student_profiles WHERE user_id = ?")
                .param(userId).query(UUID.class).single();
        jdbc.sql("""
                UPDATE leads SET linked_student_id = ?
                WHERE LOWER(TRIM(email)) = ? AND linked_student_id IS NULL
                  AND id IN (SELECT lead_id FROM enrollments
                             WHERE registration_status = 'ENROLLED' AND student_id IS NULL)
                """).params(studentId, email).update();
        jdbc.sql("""
                UPDATE enrollments SET student_id = ?
                WHERE student_id IS NULL AND registration_status = 'ENROLLED'
                  AND lead_id IN (SELECT id FROM leads WHERE linked_student_id = ? AND LOWER(TRIM(email)) = ?)
                """).params(studentId, studentId, email).update();
        jdbc.sql("""
                UPDATE placement_queue SET student_id = ?
                WHERE student_id IS NULL AND enrollment_id IN (SELECT id FROM enrollments WHERE student_id = ?)
                """).params(studentId, studentId).update();
        var latestStatus = jdbc.sql("""
                SELECT academic_status
                FROM enrollments
                WHERE student_id = ? AND registration_status = 'ENROLLED'
                  AND academic_status <> 'TRANSFERRED'
                ORDER BY CASE WHEN academic_status = 'STUDYING' THEN 0 ELSE 1 END,
                         registered_at DESC, created_at DESC
                LIMIT 1
                """).param(studentId).query(String.class).optional();
        latestStatus.ifPresent(status -> jdbc.sql("UPDATE student_profiles SET learning_status = ? WHERE id = ?")
                .params(status, studentId).update());
    }

    public StaffProfileDto profile(AuthUserSession user) {
        return jdbc.sql("""
                SELECT u.username, u.email, u.full_name, u.phone, u.created_at, u.last_login_at,
                       e.employee_code, e.version
                FROM user_accounts u JOIN employee_profiles e ON e.user_id = u.id
                WHERE u.id = ?
                """).param(user.userId()).query((rs, i) -> new StaffProfileDto(user.userId(), user.employeeId(),
                        rs.getString("employee_code"), rs.getString("username"), rs.getString("email"),
                        rs.getString("full_name"), rs.getString("phone"), user.role(), user.scopeType(),
                        user.permissions(), rs.getInt("version"),
                        rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("last_login_at") == null ? null
                        : rs.getTimestamp("last_login_at").toInstant(), user.defaultLandingRoute())).single();
    }

    public boolean update(UUID id, int version, String fullName, String phone) {
        // Use the same account -> profile lock order as administrative updates.
        jdbc.sql("SELECT id FROM user_accounts WHERE id = ? FOR UPDATE").param(id).query(UUID.class).single();
        int updated = jdbc.sql("UPDATE employee_profiles SET version = version + 1 WHERE user_id = ? AND version = ?")
                .params(id, version).update();
        if (updated == 0) return false;
        jdbc.sql("""
                UPDATE user_accounts SET full_name = COALESCE(?, full_name), phone = COALESCE(?, phone),
                version = version + 1 WHERE id = ?
                """).params(fullName, phone, id).update();
        audit(id, "UPDATED");
        return true;
    }

    public String currentHash(UUID id) {
        return jdbc.sql("SELECT password_hash FROM user_accounts WHERE id = ? FOR UPDATE")
                .param(id).query(String.class).single();
    }

    public void password(UUID id, String hash, boolean firstLogin) {
        jdbc.sql("""
                UPDATE user_accounts SET password_hash = ?, must_change_password = FALSE, version = version + 1
                WHERE id = ?
                """).params(hash, id).update();
        invalidateResets(id);
        audit(id, firstLogin ? "FIRST_LOGIN_PASSWORD_CHANGED" : "PASSWORD_RESET");
    }

    public record ResetAccount(UUID id, boolean eligible) {}

    public Optional<ResetAccount> resetAccount(String email) {
        return jdbc.sql("""
                SELECT id, (status = 'ACTIVE' AND NOT must_change_password) AS eligible
                FROM user_accounts WHERE LOWER(email) = ? FOR UPDATE
                """).param(email).query(ResetAccount.class).optional();
    }

    public void createReset(UUID id, String hash, Instant expiresAt) {
        invalidateResets(id);
        jdbc.sql("INSERT INTO password_reset_tokens(user_id, token_hash, expires_at) VALUES (?, ?, ?)")
                .params(id, hash, expiresAt.atOffset(ZoneOffset.UTC)).update();
    }

    public Optional<UUID> consumeReset(String hash, Instant now) {
        var id = jdbc.sql("""
                SELECT id FROM user_accounts WHERE status = 'ACTIVE' AND NOT must_change_password
                AND id = (SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL)
                FOR UPDATE
                """).param(hash).query(UUID.class).optional();
        if (id.isEmpty()) return id;
        int updated = jdbc.sql("""
                UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP
                WHERE user_id = ? AND token_hash = ? AND used_at IS NULL AND expires_at > ?
                """).params(id.get(), hash, now.atOffset(ZoneOffset.UTC)).update();
        return updated == 1 ? id : Optional.empty();
    }

    public void invalidateResets(UUID id) {
        jdbc.sql("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = ? AND used_at IS NULL")
                .param(id).update();
    }

    private void audit(UUID id, String action) {
        jdbc.sql("INSERT INTO account_audit_logs(actor_user_id, target_user_id, action) VALUES (?, ?, ?)")
                .params(id, id, action).update();
    }
}
