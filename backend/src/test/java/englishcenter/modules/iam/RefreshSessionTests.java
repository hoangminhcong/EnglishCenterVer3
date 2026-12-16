package englishcenter.modules.iam;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.stream.Stream;

import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.SignedJWT;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.ObjectMapper;

import static java.nio.charset.StandardCharsets.US_ASCII;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("test")
@SpringBootTest(properties = "app.cors.allowed-origins=http://localhost:5173,http://localhost:5174")
@AutoConfigureMockMvc
@Sql(scripts = "/auth-refresh.sql", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
class RefreshSessionTests {
    private static final String URL = "/api/v1/auth/refresh";
    private static final byte[] KEY = new byte[32];
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper mapper;
    private final UUID id = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        new SecureRandom().nextBytes(KEY);
        registry.add("JWT_SECRET_BASE64", () -> Base64.getEncoder().encodeToString(KEY));
    }

    private String seed(String portal) throws Exception {
        boolean staff = portal.equals("STAFF");
        jdbc.update("""
                INSERT INTO user_accounts(id, username, email, full_name, phone, account_type, portal_type)
                VALUES (?, 'demo', 'demo@example.org', 'An', '', ?, ?)
                """, userId, staff ? "STAFF" : "STUDENT", portal);
        jdbc.update("INSERT INTO user_role_assignments SELECT ?, id FROM roles WHERE portal_type = ?", userId, portal);
        if (staff) {
            jdbc.update("INSERT INTO employee_profiles VALUES (RANDOM_UUID(), ?, RANDOM_UUID(), 'BRANCH')", userId);
        } else {
            jdbc.update("INSERT INTO student_profiles VALUES (RANDOM_UUID(), ?, NULL)", userId);
        }
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        jdbc.update("INSERT INTO auth_sessions VALUES (?, ?, ?, ?, DATEADD('DAY', 1, CURRENT_TIMESTAMP), NULL)",
                id, userId, portal, hash(token));
        return token;
    }

    private String hash(String token) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(US_ASCII)));
    }

    private MockHttpServletRequestBuilder refresh(String portal, String token) {
        return post(URL).contextPath("/api/v1").header("X-Portal", portal)
                .cookie(new Cookie(portal.equals("CLIENT") ? "ec_refresh_client" : "ec_refresh_staff", token));
    }

    @Test
    void rotatesCookieIssuesSignedJwtAndRejectsReplay() throws Exception {
        String original = seed("CLIENT");
        var result = mvc.perform(refresh("CLIENT", original).header("Origin", "http://localhost:5173"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("Set-Cookie", containsString("SameSite=Strict")))
                .andExpect(cookie().httpOnly("ec_refresh_client", true))
                .andExpect(cookie().secure("ec_refresh_client", true))
                .andExpect(cookie().path("ec_refresh_client", "/api/v1/auth"))
                .andExpect(jsonPath("$.user.role").value("STUDENT"))
                .andExpect(jsonPath("$.user.studentId").isString())
                .andExpect(jsonPath("$.user.permissions").isEmpty())
                .andExpect(jsonPath("$.expiresInSeconds").value(900)).andReturn().getResponse();
        String next = result.getCookie("ec_refresh_client").getValue();
        assertThat(next).isNotEqualTo(original);
        assertThat(result.getContentAsString()).doesNotContain(original, next, "refreshToken");
        var jwt = SignedJWT.parse(mapper.readTree(result.getContentAsByteArray()).get("accessToken").asString());
        assertThat(jwt.verify(new MACVerifier(KEY))).isTrue();
        assertThat(jwt.getJWTClaimsSet().getSubject()).isEqualTo(userId.toString());
        assertThat(jwt.getJWTClaimsSet().getStringClaim("sid")).isEqualTo(id.toString());
        assertThat(jdbc.queryForObject("SELECT refresh_token_hash FROM auth_sessions WHERE id=?", String.class, id))
                .isEqualTo(hash(next));
        mvc.perform(refresh("CLIENT", original)).andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist("Set-Cookie"));
        mvc.perform(refresh("CLIENT", next)).andExpect(status().isOk());
    }

    @Test
    void enforcesPortalAndReadsStaffScopeAndPermissions() throws Exception {
        String token = seed("STAFF");
        mvc.perform(refresh("CLIENT", token)).andExpect(status().isUnauthorized());
        jdbc.update("UPDATE auth_sessions SET expires_at = DATEADD('SECOND', 60, CURRENT_TIMESTAMP) WHERE id=?", id);
        var result = mvc.perform(refresh("STAFF", token)).andExpect(status().isOk())
                .andExpect(cookie().exists("ec_refresh_staff"))
                .andExpect(jsonPath("$.user.scopeType").value("BRANCH"))
                .andExpect(jsonPath("$.user.permissions[0]").value("grades.view"))
                .andExpect(jsonPath("$.user.employeeId").isString()).andReturn().getResponse();
        assertThat(mapper.readTree(result.getContentAsByteArray()).get("expiresInSeconds").asInt()).isBetween(1, 60);
    }

    @Test
    void refusesInvalidAccountOrSessionWithoutConsumingToken() throws Exception {
        String token = seed("CLIENT");
        for (String status : new String[]{"LOCKED", "DEACTIVATED"}) {
            jdbc.update("UPDATE user_accounts SET status = ? WHERE id = ?", status, userId);
            mvc.perform(refresh("CLIENT", token)).andExpect(status().isUnauthorized());
        }
        jdbc.update("UPDATE user_accounts SET status = 'ACTIVE', must_change_password = TRUE WHERE id = ?", userId);
        mvc.perform(refresh("CLIENT", token)).andExpect(status().isUnauthorized());
        jdbc.update("UPDATE user_accounts SET must_change_password = FALSE WHERE id = ?", userId);
        assertThat(jdbc.queryForObject("SELECT refresh_token_hash FROM auth_sessions WHERE id=?", String.class, id))
                .isEqualTo(hash(token));
        jdbc.update("UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?", id);
        mvc.perform(refresh("CLIENT", token)).andExpect(status().isUnauthorized());
        jdbc.update("UPDATE auth_sessions SET revoked_at=NULL, expires_at=CURRENT_TIMESTAMP WHERE id = ?", id);
        mvc.perform(refresh("CLIENT", token)).andExpect(status().isUnauthorized());
    }

    @Test
    void requiresPortalHeaderAndRejectsUntrustedBrowserOrigin() throws Exception {
        mvc.perform(options(URL).contextPath("/api/v1").header("Origin", "http://localhost:5174")
                .header("Access-Control-Request-Method", "POST").header("Access-Control-Request-Headers", "X-Portal"))
                .andExpect(status().isOk()).andExpect(header().string("Access-Control-Allow-Credentials", "true"));
        mvc.perform(post(URL).contextPath("/api/v1")).andExpect(status().isForbidden());
        mvc.perform(post(URL).contextPath("/api/v1").header("X-Portal", "CLIENT"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(refresh("CLIENT", "malformed")).andExpect(status().isUnauthorized());
        mvc.perform(refresh("CLIENT", seed("CLIENT")).header("Origin", "https://outside.example"))
                .andExpect(status().isForbidden());
    }

    @Test
    void onlyOneConcurrentRequestCanRotate() throws Exception {
        String token = seed("CLIENT");
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var requests = Stream.of(1, 2).map(i -> executor.submit(() ->
                    mvc.perform(refresh("CLIENT", token)).andReturn().getResponse().getStatus())).toList();
            assertThat(new int[]{requests.getFirst().get(), requests.getLast().get()}).containsExactlyInAnyOrder(200, 401);
        }
    }
}
