package englishcenter.modules.courses;

import java.util.HashMap;
import java.util.List;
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
@SpringBootTest(properties = "spring.application.name=courses-tests")
@AutoConfigureMockMvc(printOnlyOnFailure = false, print = org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint.NONE)
@Sql(scripts = {"/auth-refresh.sql", "/auth-phase01.sql", "/admin-phase02.sql", "/courses-phase04.sql"}, executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
@Transactional
class CourseTests {
    private static final String COURSES = "/staff/courses";
    private static final String COMBOS = "/staff/course-combos";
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
    void coursesRoundTripAndFilter() throws Exception {
        var input = course("one");
        input.put("isFeatured", true);
        input.put("highlights", List.of("Nghe", "Đọc"));
        input.put("listedTuitionVnd", 3_000_000_000L);
        input.put("thumbnailUrl", "/images/test.webp");
        var created = body(request(post(COURSES), input).andExpect(status().isCreated()));
        assertThat(created.get("code").asString()).isEqualTo("ONE");
        assertThat(created.get("displayOrder").asInt()).isEqualTo(1);
        assertThat(created.get("minEntryScore").isNull()).isTrue();
        assertThat(created.get("highlights").get(1).asString()).isEqualTo("Đọc");
        assertThat(created.get("listedTuitionVnd").asLong()).isEqualTo(3_000_000_000L);
        assertThat(created.get("isFeatured").asBoolean()).isTrue();
        var path = COURSES + "/" + created.get("id").asString();
        input.put("version", 1);
        input.put("status", "ARCHIVED");
        input.put("minEntryScore", 0);
        input.put("passingScore", 990);
        request(put(path), input).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2));
        request(put(path), input).andExpect(status().isConflict());
        request(put(COURSES + "/" + UUID.randomUUID()), input).andExpect(status().isNotFound());
        createCourse("two");
        request(get(COURSES).param("context", "CURRICULUM"), null).andExpect(jsonPath("$.length()").value(2));
        request(get(COURSES).param("context", "CLASS_CREATE"), null).andExpect(jsonPath("$[0].code").value("TWO"))
                .andExpect(jsonPath("$.length()").value(1));
        request(get(COURSES).param("context", "CLASS_CREATE").param("status", "ARCHIVED"), null)
                .andExpect(jsonPath("$.length()").value(0));
        request(get(COURSES).param("status", "ARCHIVED"), null).andExpect(jsonPath("$[0].passingScore").value(990));
    }

    @Test
    void detailsAreVersionedAndOnlyPublishedOnActiveCoursePages() throws Exception {
        var input = course("detail");
        var details = Map.of(
                "introduction", Map.of("paragraphs", List.of("Giới thiệu"), "images", List.of(Map.of("src", "/intro.jpg"))),
                "benefits", Map.of("items", List.of(Map.of("id", "b", "title", "Nghe", "description", "Luyện nghe"))),
                "expectedOutcomes", Map.of("items", List.of("Hiểu bài"), "media", Map.of("videoUrl", "/lesson.mp4")),
                "faqs", List.of(Map.of("id", "f", "question", "Khi nào?", "answer", "Thứ tư")));
        input.put("details", details);
        var created = body(request(post(COURSES), input).andExpect(status().isCreated()));
        var path = COURSES + "/" + created.get("id").asString();
        var page = "/public/courses/detail";
        request(get(COURSES), null).andExpect(jsonPath("$[0].details.faqs[0].answer").value("Thứ tư"));
        mvc.perform(get("/public/courses")).andExpect(jsonPath("$[0].details").doesNotExist());
        mvc.perform(get(page)).andExpect(status().isOk())
                .andExpect(jsonPath("$.details.introduction.paragraphs[0]").value("Giới thiệu"));
        request(put(path), input).andExpect(status().isBadRequest());
        input.put("version", 1);
        input.remove("details");
        request(put(path), input).andExpect(jsonPath("$.details.benefits.items[0].title").value("Nghe"));
        input.put("details", Map.of());
        request(put(path), input).andExpect(status().isConflict());
        input.put("version", 2);
        request(put(path), input).andExpect(status().isOk());
        mvc.perform(get(page)).andExpect(jsonPath("$.details").isEmpty());
        input.put("version", 3);
        input.put("status", "DRAFT");
        input.put("details", details);
        request(put(path), input).andExpect(status().isOk());
        mvc.perform(get(page)).andExpect(status().isNotFound());
        db.update("DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'courses.update')");
        input.put("version", 4);
        request(put(path), input).andExpect(status().isForbidden());
    }

    @Test
    void rejectsIncompleteSectionsAndUnsafeMedia() throws Exception {
        var input = course("invalid");
        for (var details : List.of(Map.of("benefits", Map.of("heading", "Thiếu danh sách")),
                Map.of("gallery", List.of(Map.of("src", "javascript:alert(1)"))),
                Map.of("faqs", List.of(Map.of("id", "f", "question", "?", "answer", " "))),
                Map.of("expectedOutcomes", Map.of("items", List.of("OK"),
                        "media", Map.of("videoUrl", "https://example.org/embed/abc"))))) {
            input.put("details", details);
            request(post(COURSES), input).andExpect(status().isBadRequest());
        }
    }

    @Test
    void rejectsInvalidValuesAndConflicts() throws Exception {
        for (var field : Map.of("name", " ", "slug", "ABC", "listedTuitionVnd", -1, "sessionsCount", 0,
                "status", "INVALID", "minEntryScore", 991, "passingScore", 9, "displayOrder", -2,
                "thumbnailUrl", "javascript:void(0)", "version", 0).entrySet()) {
            var invalid = course("draft");
            invalid.put(field.getKey(), field.getValue());
            request(post(COURSES), invalid).andExpect(status().isBadRequest());
        }
        var input = course("one");
        input.put("minEntryScore", 600);
        input.put("passingScore", 450);
        request(post(COURSES), input).andExpect(status().isBadRequest());
        request(get(COURSES).param("context", "INVALID"), null).andExpect(status().isBadRequest());
        request(get(COURSES).param("status", "INVALID"), null).andExpect(status().isBadRequest());
        createCourse("one");
        var duplicate = course("two");
        duplicate.put("code", " One ");
        request(post(COURSES), duplicate).andExpect(status().isConflict());
        duplicate.put("code", "two");
        duplicate.put("slug", "one");
        request(post(COURSES), duplicate).andExpect(status().isConflict());
    }

    @Test
    void combosKeepRouteAndVersionOnFailedEdits() throws Exception {
        var a = createCourse("one");
        var b = createCourse("two");
        var c = createCourse("three");
        var input = new HashMap<String, Object>(Map.of("courseIds", List.of(a, b, c), "priceVnd", 0,
                "status", "DRAFT", "name", "Lộ trình"));
        var created = body(request(post(COMBOS), input).andExpect(status().isCreated()));
        String code = created.get("code").asString();
        assertThat(code).isNotBlank();
        assertThat(created.get("firstCourseId").asString()).isEqualTo(a);
        String path = COMBOS + "/" + created.get("id").asString();
        input.put("version", 1);
        input.put("courseIds", List.of(c, a, b));
        input.put("status", "PAUSED");
        request(put(path), input).andExpect(status().isOk()).andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.firstCourseId").value(c)).andExpect(jsonPath("$.version").value(2));
        input.put("courseIds", List.of(a, b));
        request(put(path), input).andExpect(status().isConflict());
        request(put(COMBOS + "/" + UUID.randomUUID()), input).andExpect(status().isNotFound());
        input.put("code", code);
        request(post(COMBOS), input).andExpect(status().isConflict());
        input.put("version", 2);
        for (var invalid : List.of(List.of(a), List.of(a, a), List.of(a, UUID.randomUUID().toString()))) {
            input.put("courseIds", invalid);
            request(put(path), input).andExpect(status().isBadRequest());
        }
        var rows = body(request(get(COMBOS), null).andExpect(status().isOk()));
        assertThat(rows.size()).isEqualTo(1);
        assertThat(rows.get(0).get("courseIds")).isEqualTo(json.valueToTree(List.of(c, a, b)));
        assertThat(rows.get(0).get("firstCourseId").asString()).isEqualTo(c);
        assertThat(rows.get(0).get("version").asInt()).isEqualTo(2);
    }

    @Test
    void checksSessionPermissionsScopeAndRole() throws Exception {
        mvc.perform(get(COURSES)).andExpect(status().isUnauthorized());
        db.update("DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE code = 'courses.create')");
        request(post(COURSES), course("one")).andExpect(status().isForbidden());
        db.update("UPDATE employee_profiles SET scope_type='BRANCH' WHERE user_id=?", admin);
        request(get(COURSES), null).andExpect(status().isForbidden());
        db.update("UPDATE employee_profiles SET scope_type='ALL' WHERE user_id=?", admin);
        db.update("UPDATE user_role_assignments SET role_id=(SELECT id FROM roles WHERE code='ACADEMIC') WHERE user_id=?", admin);
        token = bearer(auth("login", Map.of("identifier", "manager", "password", password)));
        request(get(COURSES).param("context", "CLASS_CREATE"), null).andExpect(status().isOk());
        request(get(COMBOS), null).andExpect(status().isForbidden());
        request(post(COURSES), course("one")).andExpect(status().isForbidden());
        db.update("UPDATE user_role_assignments SET role_id=(SELECT id FROM roles WHERE code='SALES') WHERE user_id=?", admin);
        token = bearer(auth("login", Map.of("identifier", "manager", "password", password)));
        request(get(COURSES), null).andExpect(status().isForbidden());
    }

    private Map<String, Object> course(String slug) {
        return new HashMap<>(Map.of("code", slug, "slug", slug, "name", "Khóa " + slug,
                "sessionsCount", 24, "listedTuitionVnd", 0, "status", "ACTIVE"));
    }

    private String createCourse(String slug) throws Exception {
        return body(request(post(COURSES), course(slug)).andExpect(status().isCreated())).get("id").asString();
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
