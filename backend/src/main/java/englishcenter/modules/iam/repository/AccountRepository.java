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

    public record StudentAccount(UUID studentId, String username, String phone) {}

    private static final String STUDENT_ACCOUNTS = """
            SELECT s.id AS student_id, u.username, u.phone
            FROM user_accounts u JOIN student_profiles s ON s.user_id=u.id
            WHERE u.account_type='STUDENT' AND u.portal_type='CLIENT'
            """;

    public Optional<StudentAccount> linkedStudent(UUID studentId, boolean lock) {
        return jdbc.sql(STUDENT_ACCOUNTS + " AND s.id=?" + (lock ? " FOR SHARE OF u,s" : ""))
                .param(studentId).query(StudentAccount.class).optional();
    }

    public List<StudentAccount> studentCandidates(String email, String fullName, boolean lock) {
        String filter = email.isBlank()
                ? " AND lower(regexp_replace(trim(u.full_name),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(?),'[[:space:]]+',' ','g'))"
                : " AND lower(u.email)=lower(?)";
        return jdbc.sql(STUDENT_ACCOUNTS + " AND u.status='ACTIVE'" + filter + (lock ? " FOR SHARE OF u,s" : ""))
                .param(email.isBlank() ? fullName : email).query(StudentAccount.class).list();
    }

    public record Account(UUID id, String portal, String status, String hash, boolean firstLogin) {
        @Override public String toString() { return "Account[redacted]"; }
    }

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

    public boolean identifierExists(String username, String email) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM user_accounts
                WHERE LOWER(username) IN (?, ?) OR LOWER(email) IN (?, ?))
                """).params(username, email, username, email).query(Boolean.class).single();
    }

    public UUID register(RegisterStudentRequest input, String email, String hash) {
        return registerRaw(input.username(), email, hash, input.fullName(), input.phone());
    }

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

    public boolean hasUnlinkedEnrolledLeadByEmail(String email) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1
                    FROM leads l
                    JOIN enrollments e ON e.lead_id = l.id
                    WHERE LOWER(l.email) = LOWER(?)
                      AND l.linked_student_id IS NULL
                      AND e.registration_status = 'ENROLLED'
                )
                """).param(email).query(Boolean.class).single();
    }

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

    public void linkExistingEnrollmentsByEmail(UUID userId, String email) {
        UUID studentId = jdbc.sql("SELECT id FROM student_profiles WHERE user_id = ?")
                .param(userId).query(UUID.class).single();
        jdbc.sql("""
                UPDATE leads
                SET linked_student_id = ?
                WHERE LOWER(email) = LOWER(?) AND linked_student_id IS NULL
                """).params(studentId, email).update();
        jdbc.sql("""
                UPDATE enrollments e
                SET student_id = ?
                FROM leads l
                WHERE e.lead_id = l.id
                  AND LOWER(l.email) = LOWER(?)
                  AND e.student_id IS NULL
                """).params(studentId, email).update();
        jdbc.sql("""
                UPDATE placement_queue pq
                SET student_id = ?
                FROM enrollments e
                WHERE pq.enrollment_id = e.id
                  AND e.student_id = ?
                  AND pq.student_id IS NULL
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
                       e.employee_code, e.job_title, e.department_id, e.version,
                       b.name AS branch_name, d.name AS department_name
                FROM user_accounts u JOIN employee_profiles e ON e.user_id = u.id
                LEFT JOIN branches b ON b.id = e.branch_id
                LEFT JOIN departments d ON d.id = e.department_id
                WHERE u.id = ?
                """).param(user.userId()).query((rs, i) -> new StaffProfileDto(user.userId(), user.employeeId(),
                        rs.getString("employee_code"), rs.getString("username"), rs.getString("email"),
                        rs.getString("full_name"), rs.getString("phone"), user.role(), user.scopeType(), user.branchId(),
                        rs.getString("branch_name"), rs.getObject("department_id", UUID.class),
                        rs.getString("department_name"), rs.getString("job_title"), user.permissions(), rs.getInt("version"),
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

    public Optional<UUID> resetAccount(String email) {
        return jdbc.sql("""
                SELECT id FROM user_accounts WHERE LOWER(email) = ? AND status = 'ACTIVE'
                    AND NOT must_change_password FOR UPDATE
                """).param(email).query(UUID.class).optional();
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
