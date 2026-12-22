package englishcenter.modules.accounting;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// DB tạm đã migrate và seed core. Tự hoàn tác cả phiên đăng nhập và chứng từ.
@EnabledIfEnvironmentVariable(named = "ACCOUNTING_TEST_DB_URL", matches = "jdbc:postgresql:.*_test(\\?.*)?")
@ActiveProfiles("test")
@SpringBootTest(properties = {
        "spring.datasource.url=${ACCOUNTING_TEST_DB_URL}", "spring.datasource.embedded-database-connection=none",
        "spring.jpa.hibernate.ddl-auto=validate", "spring.datasource.generate-unique-name=false"
})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Transactional
class AccountingPostgresTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;
    @Autowired Clock clock;

    private static final String ROOT = "/staff/accounting/";
    private final String password = UUID.randomUUID().toString();
    private String token, month, payroll;
    private UUID branch, course, teacher, sale, classroom;

    private UUID employee(String role) {
        UUID id = UUID.randomUUID();
        db.update("""
                INSERT INTO user_accounts(id,username,email,full_name,account_type,portal_type,password_hash)
                VALUES (?,?,?,?,'STAFF','STAFF',?)
                """, id, "test_" + role, id + "@example.org", role, encoder.encode(password));
        db.update("INSERT INTO user_role_assignments(user_id,role_id) SELECT ?,id FROM roles WHERE code=?", id, role);
        db.update("""
                INSERT INTO employee_profiles(id,user_id,employee_code,scope_type,branch_id)
                SELECT ?,?,?,default_scope_type,? FROM roles WHERE code=?
                """, id, id, id.toString(), branch, role);
        return id;
    }

    private void login(String role) throws Exception {
        var response = mvc.perform(post("/auth/login").contentType("application/json").content(json.writeValueAsBytes(
                Map.of("identifier","test_" + role, "password",password, "portal","STAFF")))).andExpect(status().isOk());
        token = "Bearer " + body(response).get("accessToken").asString();
    }

    private JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsByteArray());
    }

    private ResultActions send(MockHttpServletRequestBuilder request, Object content) throws Exception {
        if (content != null) request.contentType("application/json").content(json.writeValueAsBytes(content));
        return mvc.perform(request.header("Authorization", token));
    }

    @BeforeEach
    void setup() throws Exception {
        month = YearMonth.now(clock).toString();
        payroll = ROOT + "payroll/" + month;
        branch = db.queryForObject("SELECT id FROM branches WHERE is_active LIMIT 1", UUID.class);
        course = db.queryForObject("SELECT id FROM courses WHERE status='ACTIVE' AND listed_tuition_vnd>0 LIMIT 1", UUID.class);
        teacher = employee("TEACHER");
        sale = employee("SALES");
        var academic = employee("ACADEMIC");
        employee("ACCOUNTANT");
        classroom = UUID.randomUUID();
        db.update("""
                INSERT INTO classes(id,class_code,course_id,branch_id,schedule_slot_id,teacher_id,start_date,
                        approval_status,recruitment_status,created_by_user_id)
                VALUES (?,?,?,?, '246-18',?,current_date,'APPROVED','OPEN',?)
                """, classroom, classroom.toString(), course, branch, teacher, academic);
        login("ACCOUNTANT");
    }

    @Test
    void registrationApprovalRefundAndExpenseShareOneLedger() throws Exception {
        login("SALES");
        UUID lead = UUID.randomUUID();
        db.update("""
                INSERT INTO leads(id,full_name,email,bucket,owner_user_id,entry_test_score)
                VALUES (?,'Test','student@example.org','MINE',?,650)
                """, lead, sale);
        String salesPath = "/staff/sales/registrations";
        var registration = body(send(post(salesPath), Map.of("leadId",lead,"classId",classroom,"kind","SINGLE",
                "courseId",course,"paymentMethod","BANK","offerVersion",
                db.queryForObject("SELECT version FROM courses WHERE id=?", Integer.class, course)))
                .andExpect(status().isCreated()));
        String id = registration.get("id").asString();
        long tuition = registration.get("tuitionVnd").asLong();
        login("ACCOUNTANT");
        String path = ROOT + "payments?month=" + month;
        send(get(path), null).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.items[0].method").value("BANK"));
        String approve = ROOT + "payments/" + id + "/approve";
        var approval = Map.of("version",1,"method","BANK","reference",id);
        send(post(approve), approval).andExpect(status().isNoContent());
        send(post(approve), approval).andExpect(status().isConflict());
        send(post(ROOT + "refunds"), Map.of("id",UUID.randomUUID(),"enrollmentId",id,"method","CASH",
                "amountVnd",1000,"reason","Test")).andExpect(status().isNoContent());
        send(post(ROOT + "refunds"), Map.of("id",UUID.randomUUID(),"enrollmentId",id,"method","BANK",
                "amountVnd",tuition,"reason","Test")).andExpect(status().isConflict());
        send(get(path), null).andExpect(jsonPath("$.items.length()").value(2));
        var expense = Map.of("id",UUID.randomUUID(),"category","RENT","method","BANK",
                "amountVnd",2000,"description","Test");
        send(post(ROOT + "expenses"), expense).andExpect(status().isNoContent());
        send(post(ROOT + "expenses"), expense).andExpect(status().isConflict());
        send(get(ROOT + "expenses?month=" + month), null).andExpect(jsonPath("$.bank").value(tuition - 2000))
                .andExpect(jsonPath("$.cash").value(-1000));
        send(get(ROOT + "overview?month=" + month), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.products[0].income").value(tuition));
        send(get(payroll), null).andExpect(jsonPath("$.lines[?(@.role=='SALES')].revenue").value(contains((int) tuition)));
        login("SALES");
        send(get(salesPath + "/" + id), null).andExpect(jsonPath("$.paymentApproved").value(true));
        send(post(salesPath + "/" + id + "/status"), Map.of("version",2,"toStatus","CANCELLED"))
                .andExpect(status().isConflict());
    }

    @Test
    void discountedRegistrationUsesNetTuitionForReceiptAndSalesRevenue() throws Exception {
        employee("ADMIN");
        login("ADMIN");
        var now = OffsetDateTime.now(clock);
        var terms = Map.ofEntries(
                Map.entry("name", "Ưu đãi học phí"), Map.entry("applyMode", "AUTO"),
                Map.entry("discountType", "FIXED_AMOUNT"), Map.entry("discountValue", 100000),
                Map.entry("priority", 0), Map.entry("minOrderAmount", 0), Map.entry("stackable", false),
                Map.entry("targetAudience", "ALL"), Map.entry("minGroupSize", 2), Map.entry("earlyDays", 1),
                Map.entry("scope", "COURSE"), Map.entry("status", "ACTIVE"), Map.entry("perStudentLimit", 1),
                Map.entry("startAt", now.minusDays(1)), Map.entry("endAt", now.plusDays(1)),
                Map.entry("courseIds", List.of(course)), Map.entry("comboIds", List.of()));
        String promo = body(send(post("/staff/promotions"), terms)
                .andExpect(status().isCreated()))
                .get("id").asString();
        int original = db.queryForObject("SELECT listed_tuition_vnd FROM courses WHERE id=?", Integer.class, course);
        int net = original - 100000;
        mvc.perform(get("/public/course-prices")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].quote.finalPrice").value(net));

        login("SALES");
        UUID lead = UUID.randomUUID();
        db.update("""
                INSERT INTO leads(id,full_name,email,bucket,owner_user_id,entry_test_score)
                VALUES (?,'Test','promo@example.org','MINE',?,650)
                """, lead, sale);
        String sales = "/staff/sales/registrations";
        var input = new HashMap<String,Object>(Map.of("leadId", lead, "classId", classroom, "kind", "SINGLE",
                "courseId", course, "paymentMethod", "CASH", "selectedPromotionId", promo));
        var preview = body(send(post(sales + "/preview"), input).andExpect(status().isOk())
                .andExpect(jsonPath("$.pricing.promotionId").value(promo))
                .andExpect(jsonPath("$.tuitionVnd").value(net)));
        input.put("offerVersion", preview.get("offerVersion").asInt());
        input.put("expectedPromotionId", promo);
        input.put("expectedPromotionVersion", preview.get("pricing").get("promotionVersion").asInt());
        input.put("expectedFinalPrice", net);
        String id = body(send(post(sales), input).andExpect(status().isCreated())
                .andExpect(jsonPath("$.tuitionVnd").value(net))).get("id").asString();
        input.remove("selectedPromotionId");
        input.put("version", 1);
        input.put("paymentMethod", "BANK");
        send(put(sales + "/" + id), input).andExpect(status().isOk())
                .andExpect(jsonPath("$.tuitionVnd").value(net));
        login("ADMIN");
        send(get("/staff/promotions/" + promo + "/usages"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        login("ACCOUNTANT");
        String payments = ROOT + "payments?month=" + month;
        send(get(payments), null).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].method").value("BANK"))
                .andExpect(jsonPath("$.items[0].originalVnd").value(original))
                .andExpect(jsonPath("$.items[0].amountVnd").value(net));
        send(post(ROOT + "payments/" + id + "/approve"), Map.of("version", 2, "method", "BANK", "reference", id))
                .andExpect(status().isNoContent());
        send(get(payments), null).andExpect(jsonPath("$.items[0].originalVnd").value(original))
                .andExpect(jsonPath("$.items[0].amountVnd").value(net));
        send(get(payroll), null).andExpect(jsonPath("$.lines[?(@.role=='SALES')].revenue").value(contains(net)));
    }

    private Map<String,Integer> revision(int version, int settings) {
        return Map.of("version",version,"settingsVersion",settings);
    }

    @Test
    void pricesByCourseAreFrozenWhenPaidOrLocked() throws Exception {
        UUID second = db.queryForObject("SELECT id FROM courses WHERE id<>? LIMIT 1", UUID.class, course);
        db.update("""
                INSERT INTO classes(class_code,course_id,branch_id,schedule_slot_id,teacher_id,start_date,approval_status)
                VALUES ('second',?,?, '246-20',?,current_date,'APPROVED')
                """, second, branch, teacher);
        db.update("""
                INSERT INTO class_sessions(class_id,session_number,session_date,session_status)
                SELECT id,1,current_date,'completed' FROM classes WHERE teacher_id=?
                """, teacher);
        var input = Map.of("teacher",Map.of(course,400000,second,450000),"academicBase",1000,
                "perClass",500,"salesBase",6000,"percent",5);
        send(put(payroll + "/rates"), Map.of("revision",revision(0,1),"apply",true,"rates",input))
                .andExpect(status().isNoContent());
        send(get(payroll), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.lines[?(@.role=='TEACHER')].total").value(contains(850000)))
                .andExpect(jsonPath("$.lines[?(@.role=='ACADEMIC')].total").value(contains(1500)));
        String employee = payroll + "/employees/" + teacher;
        send(put(employee), Map.of("revision",revision(1,2),"base",20000,"percent",0,"perClass",0,
                "teacher",Map.of(course,400000,second,450000))).andExpect(status().isNoContent());
        send(post(employee + "/pay"), Map.of("revision",revision(2,2),"expectedTotal",850000)).andExpect(status().isConflict());
        send(post(employee + "/pay"), Map.of("revision",revision(2,2),"expectedTotal",870000)).andExpect(status().isNoContent());
        send(post(employee + "/pay"), Map.of("revision",revision(3,2),"expectedTotal",870000)).andExpect(status().isConflict());
        send(put(payroll + "/rates"), Map.of("revision",revision(3,2),"apply",true,"rates",input))
                .andExpect(status().isNoContent());
        send(put(payroll + "/lock"), Map.of("revision",revision(4,3),"locked",true)).andExpect(status().isNoContent());
        send(put(payroll + "/rates"), Map.of("revision",revision(5,3),"apply",true,"rates",input))
                .andExpect(status().isConflict());
        send(get(payroll), null).andExpect(jsonPath("$.locked").value(true))
                .andExpect(jsonPath("$.lines[?(@.role=='TEACHER')].total").value(contains(870000)));
        send(get(ROOT + "expenses?month=" + month), null).andExpect(jsonPath("$.bank").value(-870000));
        send(put(payroll + "/lock"), Map.of("revision",revision(5,3),"locked",false)).andExpect(status().isNoContent());
    }

    @Test
    void requiresTheRoleScopeAndLivePermission() throws Exception {
        mvc.perform(get(payroll)).andExpect(status().isUnauthorized());
        send(get(ROOT + "overview?month=2026-13"), null).andExpect(status().isBadRequest());
        send(post(ROOT + "expenses"), Map.of("amountVnd",-1)).andExpect(status().isBadRequest());
        db.update("UPDATE employee_profiles SET scope_type='OWN' WHERE user_id IN (SELECT id FROM user_accounts WHERE username='test_ACCOUNTANT')");
        send(get(payroll), null).andExpect(status().isForbidden());
        db.update("UPDATE employee_profiles SET scope_type='ALL' WHERE user_id IN (SELECT id FROM user_accounts WHERE username='test_ACCOUNTANT')");
        db.update("DELETE FROM role_permissions WHERE permission_id=(SELECT id FROM permissions WHERE code='finance.payroll.view')");
        send(get(payroll), null).andExpect(status().isForbidden());
        employee("ADMIN");
        login("ADMIN");
        send(get("/staff/roles"), null).andExpect(jsonPath("$.roles.length()").value(5));
        send(get(ROOT + "payments?month=" + month), null).andExpect(status().isForbidden());
    }
}
