package englishcenter.modules.iam;

import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.regex.Pattern;

import englishcenter.modules.iam.service.StudentLinkService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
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
    @Autowired StudentLinkService studentLinks;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;
    @MockitoBean JavaMailSender mail;

    private final String name = "user-" + UUID.randomUUID();
    private final String email = name + "@example.org";
    private final String password = UUID.randomUUID().toString();

    @BeforeEach
    void prepareMail() {
        when(mail.createMimeMessage()).thenAnswer(invocation -> new MimeMessage(Session.getInstance(new Properties())));
    }

    private String mailToken(String page) throws Exception {
        var capture = org.mockito.ArgumentCaptor.forClass(MimeMessage.class);
        verify(mail).send(capture.capture());
        MimeMessage message = capture.getValue();
        message.saveChanges();
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo(email);
        assertThat(message.getSubject()).contains("English Center");
        var link = Pattern.compile("/" + page + "[?]token=([a-zA-Z0-9_.-]+)").matcher((String) message.getContent());
        assertThat(link.find()).isTrue();
        clearInvocations(mail);
        return link.group(1);
    }

    private UUID enrollWithoutAccount() {
        UUID lead = UUID.randomUUID();
        UUID enrollment = UUID.randomUUID();
        db.update("INSERT INTO leads(id, email) VALUES (?, ?)", lead, " " + email.toUpperCase() + " ");
        db.update("INSERT INTO enrollments(id, lead_id, registration_status, academic_status) VALUES (?, ?, 'ENROLLED', 'STUDYING')", enrollment, lead);
        db.update("INSERT INTO placement_queue(enrollment_id) VALUES (?)", enrollment);
        return enrollment;
    }

    private void assertLinked(UUID enrollment) {
        assertThat(db.queryForObject("""
                SELECT COUNT(*) FROM user_accounts u JOIN student_profiles s ON s.user_id=u.id
                JOIN leads l ON l.linked_student_id=s.id JOIN enrollments e ON e.lead_id=l.id AND e.student_id=s.id
                JOIN placement_queue q ON q.enrollment_id=e.id AND q.student_id=s.id
                WHERE e.id=? AND u.email=? AND s.learning_status='STUDYING'
                """, Integer.class, enrollment, email)).isEqualTo(1);
    }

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
        send("forgot-password", Map.of("email", " " + email.toUpperCase() + " "))
                .andExpect(status().isOk()).andExpect(jsonPath("$.message").value("Đã gửi liên kết đặt lại mật khẩu."));
        var reset = Map.of("token", mailToken("reset-password"), "newPassword", password + "2");
        send("reset-password", reset).andExpect(status().isOk());
        send("reset-password", reset).andExpect(status().isBadRequest());
        mvc.perform(get("/auth/me").header("Authorization", token)).andExpect(status().isUnauthorized());
        send("login", Map.of("identifier", name, "password", password + "2")).andExpect(status().isOk());
    }

    @Test
    void salesUsesOnlyTheStudentEmailAndPreservesExistingLinks() throws Exception {
        register().andExpect(status().isCreated());
        UUID id = db.queryForObject("SELECT s.id FROM student_profiles s JOIN user_accounts u ON u.id=s.user_id WHERE u.email=?",
                UUID.class, email);
        var match = studentLinks.resolve(null, " " + email.toUpperCase() + " ", false);
        assertThat(match.clientStudentId()).isEqualTo(id);
        var other = studentLinks.resolve(null, "other-" + email, false);
        assertThat(other.studentId()).isNull();
        assertThat(studentLinks.resolve(id, "other-" + email, false).studentId()).isEqualTo(id);
        send("login", Map.of("identifier", email, "password", "wrong", "portal", "CLIENT"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        verifyNoInteractions(mail);
    }

    @Test
    void enrolledLeadConfirmsEmailBeforeLinkingTheClass() throws Exception {
        UUID enrollment = enrollWithoutAccount();
        var login = Map.of("identifier", email, "password", password, "portal", "CLIENT");
        send("login", login).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("ACCOUNT_NOT_FOUND"));
        register().andExpect(status().isAccepted()).andExpect(jsonPath("$.verificationRequired").value(true))
                .andExpect(header().doesNotExist("Set-Cookie")).andExpect(jsonPath("$.accessToken").doesNotExist());
        String token = mailToken("verify-email");
        send("login", login).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("ACCOUNT_NOT_FOUND"));
        send("reset-password", Map.of("token", token, "newPassword", password + "2")).andExpect(status().isBadRequest());
        send("verify-registration", Map.of("token", token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.role").value("STUDENT")).andExpect(cookie().httpOnly("ec_refresh_client", true));
        assertLinked(enrollment);
        send("login", login).andExpect(status().isOk());
        send("verify-registration", Map.of("token", token)).andExpect(status().isBadRequest());
    }

    @Test
    void missingAccountNeverTriggersResetOrChangesPendingVerification() throws Exception {
        var input = Map.of("email", email);
        send("forgot-password", input).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACCOUNT_NOT_FOUND"))
                .andExpect(jsonPath("$.message").value("Tài khoản chưa tồn tại."));
        UUID enrollment = enrollWithoutAccount();
        send("forgot-password", input).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACCOUNT_NOT_FOUND"));
        verifyNoInteractions(mail);

        register().andExpect(status().isAccepted());
        String activation = mailToken("verify-email");
        send("forgot-password", input).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ACCOUNT_NOT_FOUND"));
        verifyNoInteractions(mail);
        send("verify-registration", Map.of("token", activation)).andExpect(status().isOk());
        assertLinked(enrollment);
        send("forgot-password", input).andExpect(status().isOk());
        mailToken("reset-password");
    }

    @Test
    void expiredRegistrationRequiresRegisteringAgain() throws Exception {
        enrollWithoutAccount();
        register().andExpect(status().isAccepted());
        String token = mailToken("verify-email");
        db.update("UPDATE pending_student_registrations SET expires_at=TIMESTAMP '2000-01-01 00:00:00' WHERE email=?", email);
        send("forgot-password", Map.of("email", email)).andExpect(status().isNotFound());
        verifyNoInteractions(mail);
        send("verify-registration", Map.of("token", token)).andExpect(status().isBadRequest());
        register().andExpect(status().isAccepted());
        assertThat(mailToken("verify-email")).isNotEqualTo(token);
    }

    @Test
    void revokedEnrollmentCannotBeClaimedWithAnActivationLink() throws Exception {
        UUID enrollment = enrollWithoutAccount();
        register().andExpect(status().isAccepted());
        String token = mailToken("verify-email");
        db.update("UPDATE enrollments SET registration_status='CANCELLED' WHERE id=?", enrollment);
        send("verify-registration", Map.of("token", token)).andExpect(status().isBadRequest());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM user_accounts WHERE email=?", Integer.class, email)).isZero();
    }

    @Test
    void smtpFailureIsReportedForRegistrationAndReset() throws Exception {
        enrollWithoutAccount();
        doThrow(new MailSendException("test")).when(mail).send(any(MimeMessage.class));
        register().andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("MAIL_UNAVAILABLE"));
        doNothing().when(mail).send(any(MimeMessage.class));
        clearInvocations(mail);
        register().andExpect(status().isAccepted());
        send("verify-registration", Map.of("token", mailToken("verify-email"))).andExpect(status().isOk());
        doThrow(new MailSendException("test")).when(mail).send(any(MimeMessage.class));
        send("forgot-password", Map.of("email", email)).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("MAIL_UNAVAILABLE"));
    }

    @Test
    void lockedAndFirstLoginAccountsCannotResetByEmail() throws Exception {
        register().andExpect(status().isCreated());
        db.update("UPDATE user_accounts SET status='LOCKED' WHERE email=?", email);
        send("forgot-password", Map.of("email", email)).andExpect(status().isForbidden());
        db.update("UPDATE user_accounts SET status='ACTIVE', must_change_password=TRUE WHERE email=?", email);
        send("forgot-password", Map.of("email", email)).andExpect(status().isForbidden());
        verifyNoInteractions(mail);
    }

    @Test
    void onlyTheLatestResetLinkWorksAndExpiredTokensAreRejected() throws Exception {
        register().andExpect(status().isCreated());
        send("forgot-password", Map.of("email", email)).andExpect(status().isOk());
        String old = mailToken("reset-password");
        send("forgot-password", Map.of("email", email)).andExpect(status().isOk());
        String current = mailToken("reset-password");
        assertThat(current).isNotEqualTo(old);
        send("reset-password", Map.of("token", old, "newPassword", password + "2")).andExpect(status().isBadRequest());
        db.update("""
                UPDATE password_reset_tokens SET expires_at=TIMESTAMP '2000-01-01 00:00:00'
                WHERE user_id=(SELECT id FROM user_accounts WHERE email=?)
                """, email);
        send("reset-password", Map.of("token", current, "newPassword", password + "2")).andExpect(status().isBadRequest());
        send("login", Map.of("identifier", name, "password", password)).andExpect(status().isOk());
    }
}
