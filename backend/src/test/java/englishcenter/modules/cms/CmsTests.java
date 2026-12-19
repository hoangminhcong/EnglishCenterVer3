package englishcenter.modules.cms;

import java.util.Base64;
import java.util.List;
import englishcenter.infrastructure.storage.SupabaseStorage;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.mockito.Mockito.*;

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
@SpringBootTest(properties = "spring.application.name=cms-tests")
@AutoConfigureMockMvc(printOnlyOnFailure = false, print = org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint.NONE)
@Sql(scripts = {"/auth-refresh.sql", "/auth-phase01.sql", "/admin-phase02.sql", "/cms-phase03.sql"}, executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
@Transactional
class CmsTests {
    @MockitoBean SupabaseStorage storage;
    private static final String CMS = "/staff/cms/";
    private static final String UPLOAD = "/staff/media/upload";
    private static final byte[] PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=");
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
    void createUpdateBranchesAndDuplicateCode() throws Exception {
        var input = json.createObjectNode().put("code", "HN01").put("name", "Hà Nội").put("shortLabel", "HN")
                .put("studyMode", "Offline").put("address", "Thanh Xuân");
        var saved = body(request(post(CMS + "branches"), input).andExpect(status().isCreated())
                .andExpect(jsonPath("$.isActive").value(true)).andExpect(jsonPath("$.displayOrder").value(1)));
        request(post(CMS + "branches"), input).andExpect(status().isConflict());
        input.put("isActive", false).put("displayOrder", 0).put("lat", 91);
        String path = CMS + "branches/" + saved.get("id").asString();
        request(put(path), input).andExpect(status().isBadRequest());
        request(put(path), input.put("lat", 20.5)).andExpect(status().isOk());
        request(get(CMS + "branches"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("HN01")).andExpect(jsonPath("$[0].isActive").value(false))
                .andExpect(jsonPath("$[0].lat").value(20.5));
        request(put(CMS + "branches/" + UUID.randomUUID()), input).andExpect(status().isNotFound());
    }

    @Test
    void centerSingletonAndNestedInputs() throws Exception {
        var input = json.createObjectNode().put("name", "English Center").put("intro", "TOEIC")
                .put("address", "HN").put("slogan", "EC").put("hotline", "0901234567")
                .put("email", "ec@example.org").put("copyrightText", "EC");
        input.putArray("workingHours").addObject().put("id", "wh1").put("label", "Thứ Hai").put("time", "08:00");
        var links = input.putObject("socialLinks").put("facebook", "https://example.org");
        String path = CMS + "center-info";
        request(put(path), input).andExpect(status().isOk());
        request(put(path), input.put("name", "Updated")).andExpect(status().isOk());
        links.put("zalo", "javascript:bad");
        request(put(path), input).andExpect(status().isBadRequest());
        request(get(path), null).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Updated"))
                .andExpect(jsonPath("$.workingHours[0].label").value("Thứ Hai"))
                .andExpect(jsonPath("$.socialLinks.facebook").value("https://example.org"))
                .andExpect(jsonPath("$.updatedBy").value("An Nguyen"));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM center_info", Integer.class)).isEqualTo(1);
    }

    @Test
    void newsBlocksAndPublishing() throws Exception {
        String path = CMS + "news";
        var draft = json.createObjectNode().put("title", "Đào tạo").put("status", "draft");
        var blocks = draft.putArray("blocks");
        blocks.addObject().put("id", "a").put("type", "paragraph").put("text", "Tin mới");
        blocks.addObject().put("id", "b").put("type", "list").putArray("items").add("Thứ hai");
        var news = body(request(post(path), draft).andExpect(status().isCreated()));
        assertThat(news.get("slug").asString()).startsWith("dao-tao-");
        String target = path + "/" + news.get("id").asString();
        request(put(target), draft.put("status", "published")).andExpect(status().isOk());
        request(get(path), null).andExpect(status().isOk()).andExpect(jsonPath("$[0].blocks[1].items[0]").value("Thứ hai"))
                .andExpect(jsonPath("$[0].status").value("published"));
        request(put(target), draft.put("status", "archived")).andExpect(status().isOk());
        request(post(path), draft.put("slug", news.get("slug").asString())).andExpect(status().isConflict());
        blocks.addObject().put("type", "link").put("id", "c").put("href", "javascript:bad").put("label", "Link");
        request(put(target), draft).andExpect(status().isBadRequest());
        blocks.remove(2);
        draft.put("updatedAt", "2020-01-01T00:00:00Z");
        request(put(target), draft).andExpect(status().isConflict());
    }

    @Test
    void consentAndDatabaseCalculatedScore() throws Exception {
        String path = CMS + "achievements";
        var input = json.createObjectNode().put("studentFullName", "An").put("examYear", 2026)
                .put("listeningScore", 465).put("readingScore", 405).put("totalScore", 10)
                .put("publicConsentGranted", false).put("status", "published");
        request(post(path), input).andExpect(status().isBadRequest());
        var saved = body(request(post(path), input.put("status", "draft")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.totalScore").value(870)));
        String target = path + "/" + saved.get("id").asString();
        for (double score : new double[]{0, 4, 81, 400.2, 500}) {
            request(put(target), input.put("readingScore", score)).andExpect(status().isBadRequest());
        }
        input.put("readingScore", 495).put("examYear", 2014);
        request(put(target), input).andExpect(status().isBadRequest());
        input.put("examYear", 2026).put("courseId", UUID.randomUUID().toString());
        request(put(target), input).andExpect(status().isBadRequest());
        input.putNull("courseId").put("status", "published").put("publicConsentGranted", true);
        request(put(target), input).andExpect(status().isOk());
        request(get(path), null).andExpect(status().isOk()).andExpect(jsonPath("$[0].totalScore").value(960));
        request(put(target), input.put("status", "hidden").put("publicConsentGranted", false))
                .andExpect(status().isOk()).andExpect(jsonPath("$.publicConsentGranted").value(false));
    }

    @Test
    void scopePermissionAndPortalAreRechecked() throws Exception {
        mvc.perform(get(CMS + "branches")).andExpect(status().isUnauthorized());
        var student = bearerFromRegistration();
        mvc.perform(get(CMS + "news").header("Authorization", student)).andExpect(status().isForbidden());
        db.update("DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE code IN ('news.publish','news.create','news.update'))");
        request(get(CMS + "news"), null).andExpect(status().isOk());
        request(post(CMS + "news"), Map.of("title", "Test", "status", "draft", "blocks",
                List.of(Map.of("id", "a", "type", "paragraph", "text", "news")))).andExpect(status().isForbidden());
        upload("NEWS", PNG).andExpect(status().isForbidden());
        db.update("UPDATE employee_profiles SET scope_type='BRANCH' WHERE user_id=?", admin);
        request(get(CMS + "center-info"), null).andExpect(status().isForbidden());
        upload("TEST_IMAGE", PNG).andExpect(status().isForbidden());
        verifyNoInteractions(storage);
    }

    @Test
    void validImagePersistsMetadataAndSpoofedFilesAreRejected() throws Exception {
        upload("NEWS", "<svg>invalid</svg>".getBytes()).andExpect(status().isBadRequest());
        upload("TEST_AUDIO", PNG).andExpect(status().isBadRequest());
        upload("OTHER", PNG).andExpect(status().isBadRequest());
        verifyNoInteractions(storage);
        upload("NEWS", PNG).andExpect(status().isCreated()).andExpect(jsonPath("$.mimeType").value("image/png"))
                .andExpect(jsonPath("$.publicUrl").value("/api/v1/public/media/" +
                        db.queryForObject("SELECT id FROM media_assets", UUID.class)));
        verifyNoInteractions(storage);
        assertThat(db.queryForObject("SELECT content_bytes FROM media_assets", byte[].class)).isEqualTo(PNG);
        assertThat(db.queryForObject("SELECT content_sha256 FROM media_assets", String.class))
                .isEqualTo(java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(PNG)));
        assertThat(db.queryForObject("SELECT uploaded_by_user_id FROM media_assets", UUID.class)).isEqualTo(admin);
    }

    private ResultActions upload(String category, byte[] bytes) throws Exception {
        return mvc.perform(multipart(UPLOAD).file(new MockMultipartFile("file", "photo.png", "image/png", bytes))
                .param("category", category).header("Authorization", token));
    }

    private String bearerFromRegistration() throws Exception {
        return "Bearer " + body(auth("register", Map.of("username", "student", "fullName", "Le An",
                "email", "student@example.org", "phone", "0901234567", "password", password))
                .andExpect(status().isCreated())).get("accessToken").asString();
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
