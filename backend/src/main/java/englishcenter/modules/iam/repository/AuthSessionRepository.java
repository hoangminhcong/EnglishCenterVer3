package englishcenter.modules.iam.repository;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.iam.dto.AuthUserSession;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AuthSessionRepository {
    private final JdbcClient jdbc;

    public AuthSessionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record Session(UUID id, UUID userId, Instant expiresAt) {}

    public void create(UUID id, UUID userId, String portal, String hash, Instant expiry, String userAgent) {
        jdbc.sql("""
                INSERT INTO auth_sessions(id, user_id, portal_type, refresh_token_hash, expires_at, user_agent)
                VALUES (?, ?, ?, ?, ?, ?)
                """).params(id, userId, portal, hash, expiry.atOffset(ZoneOffset.UTC), userAgent).update();
        jdbc.sql("UPDATE user_accounts SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?").param(userId).update();
    }

    public Optional<AuthUserSession> authenticated(UUID sessionId, UUID userId, String portal, Instant now) {
        boolean live = jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM auth_sessions WHERE id = ? AND user_id = ? AND portal_type = ?
                    AND revoked_at IS NULL AND expires_at > ?)
                """).params(sessionId, userId, portal, now.atOffset(ZoneOffset.UTC)).query(Boolean.class).single();
        return live ? activeUser(userId, portal) : Optional.empty();
    }

    public void revoke(String portal, String hash) {
        jdbc.sql("""
                UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP
                WHERE portal_type = ? AND refresh_token_hash = ? AND revoked_at IS NULL
                """).params(portal, hash).update();
    }

    public void revokeOthers(UUID userId, UUID keep) {
        jdbc.sql("UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL"
                + (keep == null ? "" : " AND id <> ?"))
                .params(keep == null ? List.of(userId) : List.of(userId, keep)).update();
    }

    // Only one concurrent request can replace a given hash. A failure later rolls back the update.
    public Optional<Session> rotate(String portal, String previousHash, String nextHash, Instant now) {
        int updated = jdbc.sql("""
                UPDATE auth_sessions SET refresh_token_hash = ?
                WHERE refresh_token_hash = ? AND portal_type = ? AND revoked_at IS NULL AND expires_at > ?
                """).params(nextHash, previousHash, portal, now.atOffset(ZoneOffset.UTC)).update();
        if (updated == 0) return Optional.empty();

        return jdbc.sql("SELECT id, user_id, expires_at FROM auth_sessions WHERE refresh_token_hash = ?")
                .param(nextHash)
                .query((rs, i) -> new Session(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class),
                        rs.getObject("expires_at", OffsetDateTime.class).toInstant()))
                .optional();
    }

    public Optional<AuthUserSession> activeUser(UUID userId, String portal) {
        return user(userId, portal).filter(user -> !user.mustChangePassword());
    }

    public Optional<AuthUserSession> user(UUID userId, String portal) {
        var roles = jdbc.sql("""
                SELECT u.id, u.username, u.email, u.full_name, u.phone, u.account_type, u.must_change_password,
                       r.id AS role_id, r.code, r.default_landing_route, s.id AS student_id, e.id AS employee_id,
                       COALESCE(e.scope_type, r.default_scope_type) AS scope_type,
                       COALESCE(e.branch_id, s.branch_id) AS branch_id
                FROM user_accounts u
                JOIN user_role_assignments a ON a.user_id = u.id
                JOIN roles r ON r.id = a.role_id AND r.portal_type = u.portal_type
                LEFT JOIN employee_profiles e ON e.user_id = u.id AND u.account_type = 'STAFF'
                LEFT JOIN student_profiles s ON s.user_id = u.id AND u.account_type = 'STUDENT'
                WHERE u.id = ? AND u.portal_type = ? AND u.status = 'ACTIVE'
                  AND ((e.id IS NOT NULL AND r.code <> 'STUDENT') OR (s.id IS NOT NULL AND r.code = 'STUDENT'))
                """).params(userId, portal)
                .query((rs, i) -> new AuthUserSession(userId, rs.getObject("student_id", UUID.class),
                        rs.getObject("employee_id", UUID.class), rs.getString("username"), rs.getString("email"),
                        rs.getString("full_name"), rs.getString("phone"), rs.getString("account_type"), portal,
                        rs.getString("code"), rs.getString("scope_type"), rs.getObject("branch_id", UUID.class),
                        permissions(rs.getObject("role_id", UUID.class)), rs.getString("default_landing_route"),
                        rs.getBoolean("must_change_password")))
                .list();
        // The contract represents exactly one role. Never implicitly merge staff grants.
        return roles.size() == 1 ? Optional.of(roles.getFirst()) : Optional.empty();
    }

    private List<String> permissions(UUID roleId) {
        return jdbc.sql("""
                SELECT p.code FROM permissions p JOIN role_permissions rp ON rp.permission_id = p.id
                WHERE rp.role_id = ? ORDER BY p.code
                """).param(roleId).query(String.class).list();
    }
}
