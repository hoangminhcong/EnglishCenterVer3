package englishcenter.modules.iam;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("test")
@SpringBootTest(properties = "spring.application.name=admin-account-tests")
@AutoConfigureMockMvc(printOnlyOnFailure = false, print = org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint.NONE)
@Sql(scripts = {"/auth-refresh.sql", "/auth-phase01.sql", "/admin-phase02.sql"}, executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
@Transactional
class AdminAccountTests {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;
    private final UUID admin = UUID.randomUUID();
    private final String password = UUID.randomUUID().toString();
    private String token;

    @BeforeEach
    void login() throws Exception {
        db.update("""
                INSERT INTO user_accounts(id, username, email, full_name, phone, account_type, portal_type, password_hash)
                VALUES (?, 'manager', 'manager@example.org', 'An Nguyen', '', 'STAFF','STAFF', ?)
                """, admin, encoder.encode(password));
        db.update("INSERT INTO user_role_assignments(user_id,role_id) SELECT ?, id FROM roles WHERE code = 'ADMIN'", admin);
        db.update("INSERT INTO employee_profiles(id,user_id,employee_code,scope_type) VALUES(RANDOM_UUID(),?,'NV01','ALL')", admin);
        token = bearer(auth("login", Map.of("identifier", "manager", "password", password)));
    }

    @Test
    void matrixAndLiveAccessChecks() throws Exception {
        mvc.perform(get("/staff/users")).andExpect(status().isUnauthorized());
        request(get("/staff/roles"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.roles.length()").value(5)).andExpect(jsonPath("$.roles[0].role").value("ADMIN"))
                .andExpect(jsonPath("$.roles[0].accountCount").value(1))
                .andExpect(jsonPath("$.roles[3].permissions[0]").value("grades.view"))
                .andExpect(jsonPath("$.roles[4].permissions[0]").value("finance.dashboard.view"));
        db.update("DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE code IN ('roles.view','accounts.grant_admin'))");
        request(get("/staff/roles"), null).andExpect(status().isForbidden());
        create("ADMIN").andExpect(status().isForbidden());
        request(get("/staff/users"), null).andExpect(status().isOk());
        db.update("UPDATE employee_profiles SET scope_type='OWN' WHERE user_id=?", admin);
        request(get("/staff/users"), null).andExpect(status().isForbidden());
        create("SALES").andExpect(status().isForbidden());
    }

    @Test
    void createsAccountantWithCenterWideScopeOnly() throws Exception {
        var account = body(create("ACCOUNTANT").andExpect(status().isCreated())
                .andExpect(jsonPath("$.account.role").value("ACCOUNTANT"))
                .andExpect(jsonPath("$.account.scopeType").value("ALL"))).get("account");
        request(patch("/staff/users/" + account.get("id").asString()), Map.of("version",1,"scopeType","OWN"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createSearchPatchAndVersion() throws Exception {
        var branch = db.queryForObject("SELECT id FROM branches", UUID.class);
        var dept = db.queryForObject("SELECT id FROM departments", UUID.class);
        var account = body(create("TEACHER").andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.account.mustChangePassword").value(true))
                .andExpect(jsonPath("$.account.scopeType").value("OWN"))).get("account");
        String id = account.get("id").asString();
        create("SALES").andExpect(status().isConflict());
        String path = "/staff/users/" + id;
        request(patch(path), Map.of("version", 1, "scopeType", "BRANCH")).andExpect(status().isBadRequest());
        request(patch(path), Map.of("version", 1, "branchId", UUID.randomUUID())).andExpect(status().isBadRequest());
        request(patch(path), Map.of("version", 1, "branchId", branch, "departmentId", dept,
                "role", "SALES", "jobTitle", "Tư vấn", "scopeType", "BRANCH")).andExpect(status().isOk())
                .andExpect(jsonPath("$.branchName").value("Central")).andExpect(jsonPath("$.version").value(2));
        request(patch(path), Map.of("version", 1, "fullName", "Stale")).andExpect(status().isConflict());
        request(patch(path), Map.of("version", 2, "fullName", "New Name")).andExpect(status().isOk())
                .andExpect(jsonPath("$.branchId").value(branch.toString())).andExpect(jsonPath("$.version").value(3));
        request(get("/staff/users").param("branchId", branch.toString()).param("status", "ACTIVE")
                .param("accountType", "STAFF").param("role", "SALES").param("q", "NEW NAME"), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.pagination.total").value(1))
                .andExpect(jsonPath("$.items[0].username").value("client_01"))
                .andExpect(jsonPath("$.items[0].passwordHash").doesNotExist())
                .andExpect(jsonPath("$.items[0].temporaryPassword").doesNotExist())
                .andExpect(jsonPath("$.counts.staff").value(2)).andExpect(jsonPath("$.departments[0].name").value("Sales"));
        request(get("/staff/users").param("q", "%"), null).andExpect(jsonPath("$.pagination.total").value(0));
        request(get("/staff/users?pageSize=1&page=2"), null).andExpect(jsonPath("$.pagination.totalPages").value(2))
                .andExpect(jsonPath("$.items.length()").value(1));
        request(get("/staff/users?pageSize=101"), null).andExpect(status().isBadRequest());
        request(get("/staff/users?role=ROOT"), null).andExpect(status().isBadRequest());
        var clear = json.createObjectNode().put("version", 3).put("scopeType", "OWN").putNull("branchId");
        request(patch(path), clear).andExpect(status().isOk()).andExpect(jsonPath("$.branchId").isEmpty())
                .andExpect(jsonPath("$.departmentId").value(dept.toString()));
    }

    @Test
    void studentLockRevokesAllSessionsAndProtectsProfile() throws Exception {
        var student = body(auth("register", Map.of("username", "student", "fullName", "An Nguyen",
                "email", "student@example.org", "phone", "0901234567", "password", password)).andExpect(status().isCreated()));
        String id = student.get("user").get("userId").asString();
        String other = bearer(auth("login", Map.of("identifier", "student", "password", password)));
        mvc.perform(get("/staff/users").header("Authorization", other)).andExpect(status().isForbidden());
        String path = "/staff/users/" + id;
        request(patch(path), Map.of("version", 1, "role", "ADMIN")).andExpect(status().isNotFound());
        request(post(path + "/password-reset"), null).andExpect(status().isNotFound());
        request(post(path + "/lock"), Map.of("version", 1, "reason", "Test")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LOCKED"));
        request(post(path + "/unlock"), Map.of("version", 1)).andExpect(status().isConflict());
        request(post(path + "/unlock"), null).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACTIVE"));
        mvc.perform(get("/auth/me").header("Authorization", other)).andExpect(status().isUnauthorized());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM auth_sessions WHERE user_id=? AND revoked_at IS NULL",
                Integer.class, UUID.fromString(id))).isZero();
        assertThat(db.queryForObject("SELECT detail FROM account_audit_logs WHERE action='LOCKED' AND actor_user_id=?",
                String.class, admin)).contains("Test");
        db.update("UPDATE user_accounts SET status='DEACTIVATED' WHERE id=?", UUID.fromString(id));
        request(post(path + "/unlock"), null).andExpect(status().isConflict());
    }

    @Test
    void passwordResetRequiresAnotherFirstLoginAndInvalidatesOldSecrets() throws Exception {
        var created = body(create("SALES").andExpect(status().isCreated()));
        String first = created.get("temporaryPassword").asString();
        String id = created.get("account").get("id").asString();
        var session = bearer(auth("first-login-password", Map.of("identifier", "client_01",
                "temporaryPassword", first, "newPassword", password)));
        mvc.perform(get("/staff/roles").header("Authorization", session)).andExpect(status().isForbidden());
        db.update("INSERT INTO password_reset_tokens(user_id,token_hash) VALUES (?,?)", UUID.fromString(id), UUID.randomUUID().toString());
        var reset = body(request(post("/staff/users/" + id + "/password-reset"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true)));
        String fresh = reset.get("temporaryPassword").asString();
        assertThat(fresh).isNotBlank().isNotEqualTo(first);
        for (String secret : new String[]{first, fresh}) {
            assertThat(secret).matches("(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[-_]).{20}");
        }
        mvc.perform(get("/auth/me").header("Authorization", session)).andExpect(status().isUnauthorized());
        auth("login", Map.of("identifier", "client_01", "password", password)).andExpect(status().isUnauthorized());
        auth("login", Map.of("identifier", "client_01", "password", fresh))
                .andExpect(jsonPath("$.user.mustChangePassword").value(true)).andExpect(jsonPath("$.accessToken").isEmpty());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM password_reset_tokens WHERE used_at IS NULL", Integer.class)).isZero();
        assertThat(db.queryForList("SELECT detail FROM account_audit_logs", String.class)).allSatisfy(
                detail -> assertThat(String.valueOf(detail)).doesNotContain(first, fresh, password));
    }

    @Test
    void changeOfRoleReplacesAssignmentAndRevokesEarlierGrants() throws Exception {
        var created = body(create("ACADEMIC").andExpect(status().isCreated()));
        String id = created.get("account").get("id").asString();
        String session = bearer(auth("first-login-password", Map.of("identifier", "client_01",
                "temporaryPassword", created.get("temporaryPassword").asString(), "newPassword", password)));
        request(patch("/staff/users/" + id), Map.of("role", "TEACHER", "version", 2))
                .andExpect(status().isOk()).andExpect(jsonPath("$.scopeType").value("OWN"));
        mvc.perform(get("/auth/me").header("Authorization", session)).andExpect(status().isUnauthorized());
        auth("login", Map.of("identifier", "client_01", "password", password))
                .andExpect(status().isOk()).andExpect(jsonPath("$.user.role").value("TEACHER"))
                .andExpect(jsonPath("$.user.permissions[0]").value("grades.view"));
        request(get("/staff/users"), null).andExpect(jsonPath("$.counts.activeTeachers").value(1))
                .andExpect(jsonPath("$.counts.activeStaff").value(2));
    }

    @Test
    void protectsCallerAndRejectsInvalidStaffFields() throws Exception {
        String path = "/staff/users/" + admin;
        request(post(path + "/lock"), null).andExpect(status().isConflict());
        request(post(path + "/password-reset"), null).andExpect(status().isConflict());
        request(patch(path), Map.of("version", 1, "role", "SALES")).andExpect(status().isConflict());
        request(patch(path), Map.of("role", "ADMIN")).andExpect(status().isBadRequest());
        create("STUDENT").andExpect(status().isBadRequest());
        request(post("/staff/users"), Map.of("role", "ADMIN", "scopeType", "CLIENT", "username", "newuser",
                "fullName", "An Nguyen", "email", "user@example.org")).andExpect(status().isBadRequest());
    }

    private ResultActions create(String role) throws Exception {
        return request(post("/staff/users"), Map.of("username", "client_01", "email", "staff@example.org",
                "fullName", "Le An", "role", role));
    }

    private ResultActions request(MockHttpServletRequestBuilder builder, Object input) throws Exception {
        if (input != null) builder.contentType("application/json").content(json.writeValueAsBytes(input));
        return mvc.perform(builder.header("Authorization", token));
    }

    private ResultActions auth(String path, Map<String, ?> data) throws Exception {
        return mvc.perform(post("/auth/" + path).contentType("application/json").content(json.writeValueAsBytes(data)));
    }

    private JsonNode body(ResultActions response) throws Exception {
        return json.readTree(response.andReturn().getResponse().getContentAsByteArray());
    }

    private String bearer(ResultActions response) throws Exception {
        return "Bearer " + body(response.andExpect(status().isOk())).get("accessToken").asString();
    }
}
