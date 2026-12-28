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

    // Lưu phiên đăng nhập mới vào auth_sessions (chỉ lưu hash refresh token) và cập nhật thời điểm last_login_at.
    public void create(UUID id, UUID userId, String portal, String hash, Instant expiry, String userAgent) {
        jdbc.sql("""
                INSERT INTO auth_sessions(id, user_id, portal_type, refresh_token_hash, expires_at, user_agent)
                VALUES (?, ?, ?, ?, ?, ?)
                """).params(id, userId, portal, hash, expiry.atOffset(ZoneOffset.UTC), userAgent).update();
        jdbc.sql("UPDATE user_accounts SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?").param(userId).update();
    }

    // Xác thực lại mỗi request mang Bearer JWT: kiểm tra phiên sid chưa bị thu hồi, chưa hết hạn rồi tải lại user từ DB.
    public Optional<AuthUserSession> authenticated(UUID sessionId, UUID userId, String portal, Instant now) {
        boolean live = jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM auth_sessions WHERE id = ? AND user_id = ? AND portal_type = ?
                    AND revoked_at IS NULL AND expires_at > ?)
                """).params(sessionId, userId, portal, now.atOffset(ZoneOffset.UTC)).query(Boolean.class).single();
        return live ? activeUser(userId, portal) : Optional.empty();
    }

    // Thu hồi (đăng xuất) 1 phiên theo portal và hash refresh token.
    public void revoke(String portal, String hash) {
        jdbc.sql("""
                UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP
                WHERE portal_type = ? AND refresh_token_hash = ? AND revoked_at IS NULL
                """).params(portal, hash).update();
    }

    // Thu hồi toàn bộ các phiên khác của user (trừ phiên keep nếu có truyền vào).
    // Dùng khi đổi mật khẩu, khóa tài khoản hoặc đổi vai trò.
    public void revokeOthers(UUID userId, UUID keep) {
        jdbc.sql("UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL"
                + (keep == null ? "" : " AND id <> ?"))
                .params(keep == null ? List.of(userId) : List.of(userId, keep)).update();
    }

    // Xoay vòng refresh token nguyên tử: chỉ 1 request đồng thời được phép đổi previousHash -> nextHash.
    // Nếu giao dịch sau đó lỗi, UPDATE này sẽ tự rollback.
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

    // Chỉ trả về người dùng đang hoạt động và ĐÃ qua bước đổi mật khẩu lần đầu (dùng cho mọi API cần phiên live).
    public Optional<AuthUserSession> activeUser(UUID userId, String portal) {
        return user(userId, portal).filter(user -> !user.mustChangePassword());
    }

    // Nạp thông tin phiên đầy đủ từ PostgreSQL:
    // - Tài khoản phải đang ACTIVE và khớp portal_type ("CLIENT" hoặc "STAFF").
    // - Bảng user_role_assignments có ràng buộc UNIQUE (user_id) nên mỗi user chỉ có tối đa 1 vai trò.
    // - Phải có đúng loại hồ sơ tương ứng:
    //   + Học viên (CLIENT): có student_profiles (lấy student_id, branch_id) và role = 'STUDENT'.
    //   + Nhân sự (STAFF): có employee_profiles (lấy employee_id) và role <> 'STUDENT'.
    // - Nạp danh sách mã quyền (permissions) mới nhất từ role_permissions để phân quyền tức thời.
    public Optional<AuthUserSession> user(UUID userId, String portal) {
        return jdbc.sql("""
                SELECT u.id, u.username, u.email, u.full_name, u.phone, u.account_type, u.must_change_password,
                       r.id AS role_id, r.code, r.default_landing_route, s.id AS student_id, e.id AS employee_id,
                       r.default_scope_type AS scope_type,
                       s.branch_id AS branch_id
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
                        // ==> Nạp danh sách mã quyền (VD: accounts.view, sales.leads.update...) theo role_id từ DB.
                        permissions(rs.getObject("role_id", UUID.class)), rs.getString("default_landing_route"),
                        rs.getBoolean("must_change_password")))
                .optional();
    }

    // Truy vấn danh sách mã quyền (p.code) thuộc về 1 vai trò (roleId) từ bảng permissions JOIN role_permissions.
    private List<String> permissions(UUID roleId) {
        return jdbc.sql("""
                SELECT p.code FROM permissions p JOIN role_permissions rp ON rp.permission_id = p.id
                WHERE rp.role_id = ? ORDER BY p.code
                """).param(roleId).query(String.class).list();
    }
}
