package englishcenter.modules.iam;

import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("test")
@SpringBootTest(properties = {"spring.mail.username=test@example.org", "spring.mail.password=unused"})
@AutoConfigureMockMvc
@Sql(scripts = {"/auth-refresh.sql", "/auth-phase01.sql"}, executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
class PhaseOneTests {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;
    @MockitoBean JavaMailSender mail;

    private final String name = "user-" + UUID.randomUUID();
    private final String email = name + "@example.org";
    private final String password = UUID.randomUUID().toString();

    private ResultActions send(String path, Map<String, ?> data) throws Exception {
        return mvc.perform(post("/auth/" + path).contentType("application/json").content(json.writeValueAsBytes(data)));
    }

    private ResultActions register() throws Exception {
        return send("register", Map.of("username", name, "fullName", "An Nguyen", "email", email,
                "phone", "0901234567", "password", password));
    }

    private String bearer(ResultActions response) throws Exception {
        return "Bearer " + json.readTree(response.andReturn().getResponse().getContentAsByteArray())
                .get("accessToken").asString();
    }

    @Test
    void registrationLoginPasswordAndLogout() throws Exception {
        var registration = register().andExpect(status().isCreated()).andExpect(jsonPath("$.user.role").value("STUDENT"));
        String original = bearer(registration);
        register().andExpect(status().isConflict());
        send("login", Map.of("identifier", name, "password", "incorrect")).andExpect(status().isUnauthorized());
        send("login", Map.of("identifier", name, "password", password, "portal", "STAFF"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PORTAL_MISMATCH"));
        var login = send("login", Map.of("identifier", email.toUpperCase(), "password", password, "rememberMe", true))
                .andExpect(status().isOk()).andExpect(cookie().httpOnly("ec_refresh_client", true));
        String token = bearer(login);
        mvc.perform(get("/auth/me").header("Authorization", token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(name));
        mvc.perform(get("/auth/me/profile").header("Authorization", token)).andExpect(status().isForbidden());
        mvc.perform(post("/auth/change-password").header("Authorization", token).contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("currentPassword", password, "newPassword", password + "1"))))
                .andExpect(status().isOk());
        mvc.perform(get("/auth/me").header("Authorization", original)).andExpect(status().isUnauthorized());
        send("login", Map.of("identifier", name, "password", password)).andExpect(status().isUnauthorized());
        Cookie cookie = login.andReturn().getResponse().getCookie("ec_refresh_client");
        mvc.perform(post("/auth/logout").header("X-Portal", "CLIENT").cookie(cookie))
                .andExpect(status().isOk()).andExpect(cookie().maxAge("ec_refresh_client", 0));
        mvc.perform(get("/auth/me").header("Authorization", token)).andExpect(status().isUnauthorized());
        mvc.perform(post("/auth/refresh").header("X-Portal", "CLIENT").cookie(cookie)).andExpect(status().isUnauthorized());
    }

    @Test
    void firstLoginAndVersionedStaffProfile() throws Exception {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO user_accounts(id, username, email, full_name, phone, account_type, portal_type,
                password_hash,must_change_password) VALUES (?, ?, ?, 'An Nguyen', '', 'STAFF','STAFF', ?, TRUE)
                """, id, name, email, encoder.encode(password));
        db.update("INSERT INTO user_role_assignments SELECT ?, id FROM roles WHERE code = 'TEACHER'", id);
        db.update("INSERT INTO employee_profiles(id,user_id,employee_code,scope_type) VALUES(RANDOM_UUID(),?,'GV01','OWN')", id);
        send("login", Map.of("identifier", name, "password", password)).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.mustChangePassword").value(true))
                .andExpect(jsonPath("$.accessToken").isEmpty()).andExpect(header().doesNotExist("Set-Cookie"));
        var change = Map.of("identifier", name, "temporaryPassword", password, "newPassword", password + "1");
        String token = bearer(send("first-login-password", change).andExpect(status().isOk()));
        send("first-login-password", change).andExpect(status().isUnauthorized());
        mvc.perform(get("/auth/me/profile").header("Authorization", token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.employeeCode").value("GV01")).andExpect(jsonPath("$.version").value(1));
        for (int expected : new int[]{200, 409}) {
            mvc.perform(patch("/auth/me/profile").header("Authorization", token).contentType("application/json")
                    .content(json.writeValueAsBytes(Map.of("phone", "0901234567", "version", 1))))
                    .andExpect(status().is(expected));
        }
        mvc.perform(get("/auth/me").header("Authorization", token)).andExpect(jsonPath("$.phone").value("0901234567"));
        db.update("UPDATE user_accounts SET status='LOCKED' WHERE id=?", id);
        mvc.perform(get("/auth/me").header("Authorization", token)).andExpect(status().isUnauthorized());
    }

    @Test
    void resetLinkIsSingleUseAndRevokesExistingSessions() throws Exception {
        String token = bearer(register().andExpect(status().isCreated()));
        var known = send("forgot-password", Map.of("email", email)).andExpect(status().isOk());
        var unknown = send("forgot-password", Map.of("email", "unknown@example.org")).andExpect(status().isOk());
        assertThat(unknown.andReturn().getResponse().getContentAsString())
                .isEqualTo(known.andReturn().getResponse().getContentAsString());
        var capture = org.mockito.ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail, timeout(3000)).send(capture.capture());
        var link = Pattern.compile("token=([a-zA-Z0-9_-]+)").matcher(capture.getValue().getText());
        assertThat(link.find()).isTrue();
        var reset = Map.of("token", link.group(1), "newPassword", password + "2");
        send("reset-password", reset).andExpect(status().isOk());
        send("reset-password", reset).andExpect(status().isBadRequest());
        mvc.perform(get("/auth/me").header("Authorization", token)).andExpect(status().isUnauthorized());
        send("login", Map.of("identifier", name, "password", password + "2")).andExpect(status().isOk());
    }
}
