package englishcenter.modules.iam.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.common.pagination.PageQuery;
import englishcenter.common.pagination.PaginationMeta;
import englishcenter.modules.iam.dto.AdminRequests.Filter;
import englishcenter.modules.iam.dto.AdminResponses.*;
import englishcenter.modules.iam.dto.ManagedUserAccountDto;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import static org.springframework.http.HttpStatus.*;

@Repository
public class AdminDirectory {
    private static final String COLUMNS = """
            SELECT u.id, u.username, u.email, u.full_name, u.phone, u.account_type, u.portal_type,
                   r.code AS role_code, COALESCE(e.scope_type, r.default_scope_type) AS scope_type,
                   e.employee_code, s.student_code, b.id AS branch_id, b.name AS branch_name,
                   e.department_id, e.job_title, u.status, u.must_change_password, u.last_login_at, u.version
            """;
    private static final String FROM = """
            FROM user_accounts u
            JOIN user_role_assignments a ON a.user_id = u.id
            JOIN roles r ON r.id = a.role_id AND r.portal_type = u.portal_type
            LEFT JOIN employee_profiles e ON e.user_id = u.id AND u.account_type = 'STAFF'
            LEFT JOIN student_profiles s ON s.user_id = u.id AND u.account_type = 'STUDENT'
            LEFT JOIN branches b ON b.id = COALESCE(e.branch_id, s.branch_id)
            """;

    private final JdbcClient jdbc;

    public AdminDirectory(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Matrix matrix() {
        var permissions = jdbc.sql("SELECT code, module_group, label FROM permissions ORDER BY module_group, code")
                .query(Permission.class).list();
        Map<String, List<String>> grants = new HashMap<>();
        jdbc.sql("""
                SELECT r.code AS role_code, p.code FROM roles r
                JOIN role_permissions rp ON rp.role_id = r.id JOIN permissions p ON p.id = rp.permission_id
                WHERE r.portal_type = 'STAFF' ORDER BY p.code
                """).query((rs, i) -> Map.entry(rs.getString("role_code"), rs.getString("code")))
                .list().forEach(pair -> grants.computeIfAbsent(pair.getKey(), k -> new ArrayList<>()).add(pair.getValue()));
        var roles = jdbc.sql("""
                SELECT r.code, r.label, r.short_badge, r.default_scope_type, r.default_landing_route, r.description,
                       (SELECT COUNT(*) FROM user_role_assignments a WHERE a.role_id = r.id) AS account_count
                FROM roles r WHERE r.portal_type = 'STAFF'
                ORDER BY CASE r.code WHEN 'ADMIN' THEN 1 WHEN 'SALES' THEN 2 WHEN 'ACADEMIC' THEN 3 WHEN 'TEACHER' THEN 4 ELSE 5 END
                """).query((rs, i) -> new FixedRole(rs.getString("code"), rs.getString("label"),
                        rs.getString("short_badge"), rs.getString("default_scope_type"),
                        rs.getString("default_landing_route"), rs.getString("description"),
                        grants.getOrDefault(rs.getString("code"), List.of()), rs.getLong("account_count"))).list();
        return new Matrix(roles, permissions);
    }

    public Accounts list(Filter filter, PageQuery page) {
        StringBuilder sql = new StringBuilder(FROM).append(" WHERE 1 = 1");
        Map<String, Object> args = new HashMap<>();
        if (filter.accountType() != null) {
            sql.append(" AND u.account_type = :type");
            args.put("type", filter.accountType());
        }
        if (filter.role() != null) {
            sql.append(" AND r.code = :role");
            args.put("role", filter.role());
        }
        if (filter.branchId() != null) {
            sql.append(" AND b.id = :branch");
            args.put("branch", filter.branchId());
        }
        if (filter.status() != null) {
            sql.append(" AND u.status = :status");
            args.put("status", filter.status());
        }
        if (filter.q() != null && !filter.q().isBlank()) {
            sql.append("""
                     AND LOWER(CONCAT_WS(' ', u.full_name, u.username, u.email, u.phone, e.employee_code, s.student_code))
                         LIKE LOWER(:keyword) ESCAPE '!'
                    """);
            args.put("keyword", "%" + filter.q().strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%");
        }
        long total = jdbc.sql("SELECT COUNT(*) " + sql).params(args).query(Long.class).single();
        var request = page.toPageRequest(Sort.by(Sort.Order.desc("created_at"), Sort.Order.asc("id")));
        var items = jdbc.sql(COLUMNS + sql + " ORDER BY u.created_at DESC, u.id LIMIT :size OFFSET :offset")
                .params(args).param("size", request.getPageSize()).param("offset", request.getOffset())
                .query(AdminDirectory::map).list();
        var pagination = PaginationMeta.from(new PageImpl<>(items, request, total));
        var counts = jdbc.sql("""
                SELECT COUNT(CASE WHEN u.account_type = 'STAFF' THEN 1 END) AS staff,
                       COUNT(CASE WHEN u.account_type = 'STUDENT' THEN 1 END) AS student,
                       COUNT(CASE WHEN r.code = 'TEACHER' THEN 1 END) AS teachers,
                       COUNT(CASE WHEN r.code = 'TEACHER' AND u.status = 'ACTIVE' THEN 1 END) AS active_teachers,
                       COUNT(CASE WHEN u.account_type = 'STAFF' AND u.status = 'ACTIVE' THEN 1 END) AS active_staff
                FROM user_accounts u JOIN user_role_assignments a ON a.user_id = u.id
                JOIN roles r ON r.id = a.role_id AND r.portal_type = u.portal_type
                """).query(Counts.class).single();
        var branches = jdbc.sql("SELECT id, name FROM branches WHERE is_active ORDER BY display_order, name")
                .query(Option.class).list();
        var departments = jdbc.sql("SELECT id, name FROM departments WHERE is_active ORDER BY name")
                .query(Option.class).list();
        return new Accounts(items, pagination, counts, branches, departments);
    }

    public ManagedUserAccountDto get(UUID id) {
        var rows = jdbc.sql(COLUMNS + FROM + " WHERE u.id = ?").param(id).query(AdminDirectory::map).list();
        if (rows.isEmpty()) throw new ApiException(NOT_FOUND, "Không tìm thấy tài khoản.");
        if (rows.size() != 1) throw new ApiException(CONFLICT, "Tài khoản có nhiều vai trò. Vui lòng kiểm tra phân quyền.");
        return rows.getFirst();
    }

    private static ManagedUserAccountDto map(ResultSet rs, int index) throws SQLException {
        var last = rs.getTimestamp("last_login_at");
        return new ManagedUserAccountDto(rs.getObject("id", UUID.class), rs.getString("username"),
                rs.getString("email"), rs.getString("full_name"), rs.getString("phone"), rs.getString("account_type"),
                rs.getString("portal_type"), rs.getString("role_code"), rs.getString("scope_type"),
                rs.getString("employee_code"), rs.getString("student_code"), rs.getObject("branch_id", UUID.class),
                rs.getString("branch_name"), rs.getObject("department_id", UUID.class), rs.getString("job_title"),
                rs.getString("status"), rs.getBoolean("must_change_password"), last == null ? null : last.toInstant(),
                rs.getInt("version"));
    }
}
