package englishcenter.modules.iam.repository;

import java.util.Map;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

import static org.springframework.http.HttpStatus.*;

@Repository
public class AdminAccountRepository {
    public record Role(UUID id, String defaultScopeType) {}
    public record Profile(String fullName, String phone, UUID branchId, UUID departmentId, String scope, String jobTitle) {}

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public AdminAccountRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    // Serialize reciprocal admin changes in a stable order, then recheck the caller's live session.
    public void lock(UUID actor, UUID target) {
        jdbc.sql("SELECT id FROM user_accounts WHERE id IN (?, ?) ORDER BY id FOR UPDATE")
                .params(actor, target).query(UUID.class).list();
    }

    public Role role(String code) {
        return jdbc.sql("SELECT id, default_scope_type FROM roles WHERE code = ? AND portal_type = 'STAFF'")
                .param(code).query(Role.class).optional()
                .orElseThrow(() -> new ApiException(BAD_REQUEST, "Vai trò nhân sự không hợp lệ."));
    }

    public boolean activeBranch(UUID id) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM branches WHERE id = ? AND is_active)")
                .param(id).query(Boolean.class).single();
    }

    public boolean activeDepartment(UUID id) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM departments WHERE id = ? AND is_active)")
                .param(id).query(Boolean.class).single();
    }

    public void create(UUID actor, UUID id, String username, String email, String hash, UUID roleId, Profile profile) {
        jdbc.sql("""
                INSERT INTO user_accounts(id, username, email, password_hash, full_name, phone, account_type,
                                          portal_type, must_change_password)
                VALUES (?, ?, ?, ?, ?, ?, 'STAFF', 'STAFF', TRUE)
                """).params(id, username, email, hash, profile.fullName(), profile.phone()).update();
        jdbc.sql("""
                INSERT INTO employee_profiles(id, user_id, employee_code, branch_id, department_id, scope_type, job_title)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """).params(UUID.randomUUID(), id, "NV-" + id, profile.branchId(), profile.departmentId(),
                        profile.scope(), profile.jobTitle()).update();
        jdbc.sql("INSERT INTO user_role_assignments(user_id, role_id, assigned_by_user_id) VALUES (?, ?, ?)")
                .params(id, roleId, actor).update();
    }

    public void update(UUID actor, UUID id, UUID newRoleId, Profile profile) {
        jdbc.sql("UPDATE user_accounts SET full_name = ?, phone = ?, version = version + 1 WHERE id = ?")
                .params(profile.fullName(), profile.phone(), id).update();
        int rows = jdbc.sql("""
                UPDATE employee_profiles SET branch_id = ?, department_id = ?, scope_type = ?, job_title = ?,
                       version = version + 1 WHERE user_id = ?
                """).params(profile.branchId(), profile.departmentId(), profile.scope(), profile.jobTitle(), id).update();
        if (rows != 1) throw new ApiException(CONFLICT, "Thiếu hồ sơ nhân sự.");
        if (newRoleId != null) {
            int assigned = jdbc.sql("""
                    UPDATE user_role_assignments SET role_id = ?, assigned_by_user_id = ?, assigned_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                    """).params(newRoleId, actor, id).update();
            if (assigned != 1) throw new ApiException(CONFLICT, "Phân quyền tài khoản không hợp lệ.");
        }
    }

    public void status(UUID id, String status) {
        jdbc.sql("UPDATE user_accounts SET status = ?, version = version + 1 WHERE id = ?")
                .params(status, id).update();
    }

    public void reset(UUID id, String hash) {
        jdbc.sql("""
                UPDATE user_accounts SET password_hash = ?, must_change_password = TRUE, version = version + 1
                WHERE id = ?
                """).params(hash, id).update();
    }

    public void audit(UUID actor, UUID id, String action, Map<String, ?> detail) {
        jdbc.sql("""
                INSERT INTO account_audit_logs(actor_user_id, target_user_id, action, detail)
                VALUES (?, ?, ?, CAST(? AS JSONB))
                """).params(actor, id, action, json.writeValueAsString(detail)).update();
    }
}
