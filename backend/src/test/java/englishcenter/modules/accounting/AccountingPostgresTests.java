package englishcenter.modules.accounting;

import java.time.Clock;
import java.time.LocalDate;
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
import static org.hamcrest.Matchers.matchesPattern;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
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
        db.update("INSERT INTO employee_profiles(id,user_id,employee_code) VALUES (?,?,?)", id, id, id.toString());
        return id;
    }

    private void login(String role) throws Exception {
        var response = mvc.perform(post("/auth/login").contentType("application/json").content(json.writeValueAsBytes(
                Map.of("identifier","test_" + role, "password",password, "portal","STUDENT".equals(role) ? "CLIENT" : "STAFF")))).andExpect(status().isOk());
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

    private void setStart(int daysFromToday) {
        db.update("UPDATE classes SET start_date=? WHERE id=?", LocalDate.now(clock).plusDays(daysFromToday), classroom);
    }

    private void assertRoster(String id, boolean active) throws Exception {
        login("STUDENT");
        send(get("/students/me/portal-overview"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.hasEnrollment").value(active))
                .andExpect(jsonPath("$.enrollments.length()").value(active ? 1 : 0));
        login("TEACHER");
        send(get("/staff/teacher/class-progress").param("classId", classroom.toString()), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.students.length()").value(active ? 1 : 0));
        send(get("/staff/teacher/assignments").param("classId", classroom.toString()), null)
                .andExpect(status().isOk()).andExpect(jsonPath("$.studentCount").value(active ? 1 : 0))
                .andExpect(jsonPath("$.assignments[0].assignedCount").value(active ? 1 : 0));
        login("SALES");
        send(get("/staff/sales/registrations"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(active ? 1 : 0));
        var detail = send(get("/staff/sales/registrations/" + id), null);
        if (active) detail.andExpect(status().isOk()).andExpect(jsonPath("$.paymentApproved").value(true));
        else detail.andExpect(status().isNotFound());
    }

    private UUID createStudent() {
        var student = UUID.randomUUID();
        db.update("""
                INSERT INTO user_accounts(id,username,email,full_name,account_type,portal_type,password_hash)
                VALUES (?,'test_STUDENT','student@example.org','Test','STUDENT','CLIENT',?)
                """, student, encoder.encode(password));
        db.update("INSERT INTO user_role_assignments(user_id,role_id) SELECT ?,id FROM roles WHERE code='STUDENT'", student);
        db.update("""
                INSERT INTO student_profiles(id,user_id,student_code,full_name,email)
                VALUES (?,?,'REFUND-TEST','Test','student@example.org')
                """, student, student);
        return student;
    }

    private void assertRequests(UUID enrollment, int expected) throws Exception {
        login("STUDENT");
        for (String type : List.of("REPEAT", "HOLD", "RETURN", "CONTINUE")) {
            var result = send(post("/support-requests"), Map.of("enrollmentId", enrollment, "requestType", type,
                    "desiredBranchId", branch, "desiredShift", "18h", "desiredScheduleDays", "2-4-6",
                    "resumeMode", "CONTINUE")).andExpect(status().is(expected));
            if (expected == 201) result.andExpect(jsonPath("$.requestCode").value(matchesPattern("YC[0-9]{4,}")));
        }
    }

    @Test
    void studentAndClaimedLeadShareOneSeriesAndLinkingUsesTheProfileCode() {
        var student = createStudent();
        var lead = UUID.randomUUID();
        db.update("INSERT INTO leads(id, full_name) VALUES (?, 'Test')", lead);
        String code = db.queryForObject("SELECT student_code FROM student_profiles WHERE id=?", String.class, student);
        assertEquals("HV10000", db.queryForObject("SELECT business_code('HV',10000)", String.class));
        assertEquals(1, db.update("""
                UPDATE leads SET bucket='MINE',owner_user_id=?,student_code='HV-' || id
                WHERE id=? AND student_code IS NULL
                """, sale, lead));
        assertTrue(db.queryForObject("""
                SELECT student_code ~ '^HV[0-9]{4,}$' AND substring(student_code,3)::bigint > ?
                FROM leads WHERE id=?
                """, Boolean.class, Long.parseLong(code.substring(2)), lead));
        db.update("UPDATE leads SET linked_student_id=? WHERE id=?", student, lead);
        assertEquals(code, db.queryForObject("SELECT student_code FROM leads WHERE id=?", String.class, lead));
    }

    @Test
    void onlyOfficialFinalOfCurrentEnrollmentUnlocksAllFourRequests() throws Exception {
        var student = createStudent();
        var id = UUID.randomUUID();
        db.update("""
                INSERT INTO enrollments(id,enrollment_code,student_id,class_id,course_id,branch_id)
                VALUES (?,?,?,?,?,?)
                """, id, id.toString(), student, classroom, course, branch);
        assertRequests(id, 409);
        for (String category : List.of("MID", "FINAL")) {
            login("TEACHER");
            var entry = Map.of("enrollmentId", id, "partBreakdown",
                    Map.of("p1",1,"p2",1,"p3",1,"p4",1,"p5",1,"p6",1,"p7s",1,"p7d",1));
            send(post("/staff/teacher/grades"), Map.of("classId", classroom, "category", category,
                    "entries", List.of(entry))).andExpect(status().isCreated());
            assertRequests(id, category.equals("MID") ? 409 : 201);
        }
        assertEquals(4, db.queryForObject("SELECT count(*) FROM student_academic_requests WHERE enrollment_id=?",
                Integer.class, id));

        db.update("UPDATE enrollments SET academic_status='COMPLETED' WHERE id=?", id);
        var nextClass = UUID.randomUUID();
        db.update("""
                INSERT INTO classes(id,class_code,course_id,branch_id,schedule_slot_id,start_date,approval_status)
                VALUES (?,?,?,?,'246-20',current_date+1,'APPROVED')
                """, nextClass, nextClass.toString(), course, branch);
        var next = UUID.randomUUID();
        db.update("""
                INSERT INTO enrollments(id,enrollment_code,student_id,class_id,course_id,branch_id)
                VALUES (?,?,?,?,?,?)
                """, next, next.toString(), student, nextClass, course, branch);
        assertRequests(next, 409);
        send(get("/students/me/portal-overview"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.enrollmentId").value(next.toString()))
                .andExpect(jsonPath("$.grades.length()").value(0));
        send(post("/support-requests"), Map.of("enrollmentId", id, "requestType", "HOLD"))
                .andExpect(status().isConflict());
    }

    @Test
    void websiteChecksActiveEnrollmentForSignedInStudentsAndGuestContacts() throws Exception {
        var student = createStudent();
        var id = UUID.randomUUID();
        db.update("UPDATE student_profiles SET phone='+84 912.345.678' WHERE id=?", student);
        db.update("""
                INSERT INTO enrollments(id,enrollment_code,student_id,class_id,course_id,branch_id)
                VALUES (?,?,?,?,?,?)
                """, id, id.toString(), student, classroom, course, branch);
        login("STUDENT");
        String path = "/public/consultations";
        var other = Map.of("fullName","Test student","phone","0900000001");
        var guest = Map.of("fullName","Guest","phone","0912345678");
        send(get("/students/me/portal-overview"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.enrollments[0].studying").value(true));
        send(post(path), other).andExpect(status().isBadRequest());
        mvc.perform(post(path).contentType("application/json").content(json.writeValueAsBytes(guest)))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path).contentType("application/json").content(json.writeValueAsBytes(
                Map.of("fullName","Guest","phone","0900000002","email"," STUDENT@EXAMPLE.ORG "))))
                .andExpect(status().isBadRequest());
        assertEquals(0, db.queryForObject("SELECT count(*) FROM leads WHERE full_name IN ('Guest','Test student')", Integer.class));
        mvc.perform(post(path).contentType("application/json").content(json.writeValueAsBytes(other)))
                .andExpect(status().isCreated());

        for (String state : List.of("ON_HOLD", "STOPPED", "COMPLETED")) {
            db.update("UPDATE enrollments SET academic_status=? WHERE id=?", state, id);
            send(post(path), guest).andExpect(status().isCreated());
        }
        send(get("/students/me/portal-overview"), null).andExpect(jsonPath("$.hasEnrollment").value(true))
                .andExpect(jsonPath("$.enrollments[0].studying").value(false));
        db.update("UPDATE enrollments SET registration_status='CANCELLED', academic_status='STUDYING' WHERE id=?", id);
        send(post(path), guest).andExpect(status().isCreated());
        var lead = db.queryForObject("SELECT id FROM leads WHERE phone='0900000001'", UUID.class);
        db.update("UPDATE enrollments SET registration_status='ENROLLED', student_id=NULL, lead_id=? WHERE id=?", lead, id);
        mvc.perform(post(path).contentType("application/json").content(json.writeValueAsBytes(other)))
                .andExpect(status().isBadRequest());
        db.update("UPDATE classes SET status='completed', teaching_status='COMPLETED' WHERE id=?", classroom);
        send(post(path), other).andExpect(status().isCreated());
    }

    @Test
    void salesCannotBookAnotherCourseEvenBeforePaymentOrWithAnotherLead() throws Exception {
        var student = createStudent();
        var lead = UUID.randomUUID();
        var alias = UUID.randomUUID();
        db.update("""
                INSERT INTO leads(id,full_name,email,bucket,owner_user_id,entry_test_score,linked_student_id)
                VALUES (?,'Test','student@example.org','MINE',?,650,NULL),
                       (?,'Alias','alias@example.org','MINE',?,650,?)
                """, lead, sale, alias, sale, student);
        var nextCourse = db.queryForObject("SELECT id FROM courses WHERE status='ACTIVE' AND listed_tuition_vnd>0 AND id<>? LIMIT 1",
                UUID.class, course);
        var nextClass = UUID.randomUUID();
        db.update("""
                INSERT INTO classes(id,class_code,course_id,branch_id,schedule_slot_id,start_date,approval_status,recruitment_status)
                VALUES (?,?,?,?,'246-20',current_date+2,'APPROVED','OPEN')
                """, nextClass, nextClass.toString(), nextCourse, branch);
        login("SALES");
        setStart(1);
        String path = "/staff/sales/registrations";
        String options = "/registration-options?kind=SINGLE&leadId=" + lead;
        var first = Map.of("leadId",lead,"classId",classroom,"kind","SINGLE","courseId",course,
                "clientStudentId",student,"paymentMethod","BANK","offerVersion",
                db.queryForObject("SELECT version FROM courses WHERE id=?", Integer.class, course));
        db.update("UPDATE branches SET show_in_schedule=true WHERE id=?", branch);
        db.update("UPDATE classes SET is_published_on_web=true WHERE id=?", classroom);
        String available = "/staff/training/center-classes?availableOnly=true&courseId=" + course;
        String schedules = "/public/schedules?courseId=" + course;
        send(get(available), null).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(classroom.toString()));
        setStart(0);
        send(get(available), null).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        send(get(schedules), null).andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("ongoing"));
        send(post(path + "/preview"), first).andExpect(status().isConflict());
        send(post(path), first).andExpect(status().isConflict());
        setStart(1);
        var id = body(send(post(path), first).andExpect(status().isCreated())).get("id").asString();
        String candidates = "/staff/sales/leads?bucket=MINE";
        send(get(candidates), null).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2));
        send(get(candidates + "&availableOnly=true"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
        send(get(candidates + "&availableOnly=true&registrationId=" + id), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].leadId").value(lead.toString()));
        send(get(options), null).andExpect(status().isConflict());
        send(get(options + "&registrationId=" + id), null).andExpect(status().isOk());
        setStart(0);
        send(get("/registration-options?kind=COMBO&leadId=" + alias), null).andExpect(status().isConflict());
        var another = new HashMap<String,Object>(Map.of("leadId",lead,"classId",nextClass,"kind","SINGLE",
                "courseId",nextCourse,"clientStudentId",student,"paymentMethod","BANK","offerVersion",
                db.queryForObject("SELECT version FROM courses WHERE id=?", Integer.class, nextCourse)));
        send(post(path + "/preview"), another).andExpect(status().isConflict());
        another.put("registrationId", id);
        send(post(path), another).andExpect(status().isConflict());
        another.remove("registrationId");
        another.put("leadId", alias);
        send(post(path), another).andExpect(status().isConflict());
        assertEquals(1, db.queryForObject("SELECT count(*) FROM enrollments WHERE student_id=?", Integer.class, student));
        db.update("UPDATE classes SET teaching_status='COMPLETED' WHERE id=?", classroom);
        send(get(options), null).andExpect(status().isOk());
        send(post(path), another).andExpect(status().isCreated());
    }

    @Test
    void refundablePaymentsIncludePreviousMonthsButExcludeStartedComboSteps() throws Exception {
        var student = createStudent();
        setStart(2);
        var combo = UUID.randomUUID();
        var id = UUID.randomUUID();
        var next = UUID.randomUUID();
        var nextClass = UUID.randomUUID();
        db.update("INSERT INTO course_combos(id,code,name,price_vnd) VALUES (?,?,'Combo',2000)", combo, combo.toString());
        db.update("""
                INSERT INTO classes(id,class_code,course_id,branch_id,schedule_slot_id,start_date,approval_status)
                VALUES (?,?,?,?,'246-20',?,'APPROVED')
                """, nextClass, nextClass.toString(), course, branch, LocalDate.now(clock).plusDays(4));
        db.update("""
                INSERT INTO enrollments(id,enrollment_code,student_id,class_id,course_id,branch_id,kind,combo_id)
                VALUES (?,?,?,?,?,?,'COMBO',?)
                """, id, id.toString(), student, classroom, course, branch, combo);
        db.update("""
                INSERT INTO tuition_receipts(enrollment_id,student_name,phone,product,branch_id,sale_id,
                    original_vnd,amount_vnd,method,reference,booked_on,created_by)
                VALUES (?,'Test','','Combo',?,?,2000,2000,'BANK','',?,?)
                """, id, branch, sale, YearMonth.now(clock).minusMonths(1).atDay(1), sale);
        String path = ROOT + "refundable-payments";
        send(get(ROOT + "payments?month=" + month), null).andExpect(jsonPath("$.items.length()").value(0));
        send(get(path), null).andExpect(status().isOk()).andExpect(jsonPath("$[0].enrollmentId").value(id.toString()));
        db.update("""
                INSERT INTO enrollments(id,enrollment_code,student_id,class_id,course_id,branch_id,kind,combo_id,previous_enrollment_id)
                VALUES (?,?,?,?,?,?,'COMBO',?,?)
                """, next, next.toString(), student, nextClass, course, branch, combo, id);
        send(get(path), null).andExpect(jsonPath("$.length()").value(1));
        db.update("UPDATE classes SET start_date=? WHERE id=?", LocalDate.now(clock), nextClass);
        send(get(path), null).andExpect(jsonPath("$.length()").value(0));
        send(post(ROOT + "refunds"), Map.of("id", UUID.randomUUID(), "enrollmentId", id,
                "method", "CASH", "amountVnd", 2000, "reason", "Test")).andExpect(status().isConflict());
        login("SALES");
        send(get(path), null).andExpect(status().isForbidden());
    }

    @Test
    void registrationApprovalRefundAndExpenseShareOneLedger() throws Exception {
        setStart(1);
        var student = createStudent();
        login("SALES");
        UUID lead = UUID.randomUUID();
        db.update("""
                INSERT INTO leads(id,full_name,email,bucket,owner_user_id,entry_test_score)
                VALUES (?,'Test','student@example.org','MINE',?,650)
                """, lead, sale);
        String salesPath = "/staff/sales/registrations";
        var registration = body(send(post(salesPath), Map.of("leadId",lead,"classId",classroom,"kind","SINGLE",
                "courseId",course,"clientStudentId",student,"paymentMethod","BANK","offerVersion",
                db.queryForObject("SELECT version FROM courses WHERE id=?", Integer.class, course)))
                .andExpect(status().isCreated()));
        String id = registration.get("id").asString();
        long tuition = registration.get("tuitionVnd").asLong();
        login("ACCOUNTANT");
        String path = ROOT + "payments?month=" + month;
        send(get(path), null).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].status").value("PENDING"))
                .andExpect(jsonPath("$.items[0].method").value("BANK"));
        send(get(ROOT + "refundable-payments"), null).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        String approve = ROOT + "payments/" + id + "/approve";
        var approval = Map.of("version",1,"method","BANK","reference",id);
        send(post(approve), approval).andExpect(status().isNoContent());
        send(post(approve), approval).andExpect(status().isConflict());
        db.update("""
                INSERT INTO class_assignments(class_id,assignment_number,rich_content,created_by_teacher_id)
                VALUES (?,1,'Test',?)
                """, classroom, teacher);
        db.update("""
                INSERT INTO assignment_submissions(assignment_id,enrollment_id,student_id)
                SELECT id,?,? FROM class_assignments WHERE class_id=?
                """, UUID.fromString(id), student, classroom);
        assertRoster(id, true);
        send(post(salesPath + "/" + id + "/status"), Map.of("version",2,"toStatus","CANCELLED"))
                .andExpect(status().isConflict());
        login("ACCOUNTANT");
        var refund = Map.of("id",UUID.randomUUID(),"enrollmentId",id,"method","CASH",
                "amountVnd",1000,"reason","Test");
        send(get(path), null).andExpect(jsonPath("$.items[0].refundableVnd").value((int) tuition))
                .andExpect(jsonPath("$.items[0].classCode").value(classroom.toString()))
                .andExpect(jsonPath("$.items[0].startDate").value(LocalDate.now(clock).plusDays(1).toString()));
        for (int day : List.of(0, -1)) {
            setStart(day);
            send(get(ROOT + "refundable-payments"), null).andExpect(jsonPath("$.length()").value(0));
            send(get(path), null).andExpect(jsonPath("$.items[0].refundableVnd").value(0));
            send(post(ROOT + "refunds"), refund).andExpect(status().isConflict());
        }
        setStart(1);
        db.update("UPDATE classes SET teaching_status='TEACHING' WHERE id=?", classroom);
        send(post(ROOT + "refunds"), refund).andExpect(status().isConflict());
        db.update("UPDATE classes SET teaching_status='UPCOMING' WHERE id=?", classroom);
        assertEquals(0, db.queryForObject("SELECT count(*) FROM tuition_refunds", Integer.class));
        assertRoster(id, true);
        login("ACCOUNTANT");
        db.update("""
                INSERT INTO placement_queue(enrollment_id,student_id,queue_type,target_course_id)
                VALUES (?,?,'NEW',?)
                """, UUID.fromString(id), student, course);
        send(post(ROOT + "refunds"), refund).andExpect(status().isNoContent());
        send(post(ROOT + "refunds"), refund).andExpect(status().isConflict());
        assertEquals("CANCELLED", db.queryForObject("SELECT status FROM placement_queue WHERE enrollment_id=?",
                String.class, UUID.fromString(id)));
        send(post(ROOT + "refunds"), Map.of("id",UUID.randomUUID(),"enrollmentId",id,"method","BANK",
                "amountVnd",tuition,"reason","Test")).andExpect(status().isConflict());
        send(get(path), null).andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[?(@.status=='REFUND')].code").value(contains(matchesPattern("HT[0-9]{4,}"))));
        var expense = Map.of("id",UUID.randomUUID(),"category","RENT","method","BANK",
                "amountVnd",2000,"description","Test");
        send(post(ROOT + "expenses"), expense).andExpect(status().isNoContent());
        send(post(ROOT + "expenses"), expense).andExpect(status().isConflict());
        send(get(ROOT + "expenses?month=" + month), null).andExpect(jsonPath("$.bank").value(tuition - 2000))
                .andExpect(jsonPath("$.items[0].code").value(matchesPattern("PC[0-9]{4,}")))
                .andExpect(jsonPath("$.cash").value(-1000));
        send(get(ROOT + "overview?month=" + month), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.products[0].income").value(tuition));
        send(get(payroll), null).andExpect(jsonPath("$.lines[?(@.role=='SALES')].revenue").value(contains((int) tuition)));
        assertRoster(id, false);
        send(get("/registration-options?kind=SINGLE&leadId=" + lead), null).andExpect(status().isOk());
        login("ACCOUNTANT");
        send(post(ROOT + "refunds"), Map.of("id", UUID.randomUUID(), "enrollmentId", id, "method", "BANK",
                "amountVnd", tuition - 1000, "reason", "Remainder")).andExpect(status().isNoContent());
        send(get(path), null).andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.items[?(@.status=='APPROVED')].refundableVnd").value(contains(0)));
        assertEquals(3, db.queryForObject("SELECT version FROM enrollments WHERE id=?", Integer.class, UUID.fromString(id)));
    }

    @Test
    void inactiveBranchesAndCoursesCannotBeSelectedOrSubmitted() throws Exception {
        db.update("UPDATE branches SET is_active=false WHERE id=?", branch);
        db.update("UPDATE courses SET status='PAUSED' WHERE id=?", course);
        send(get(ROOT + "overview?month=" + month), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.branches[?(@.branchId=='" + branch + "')]").isEmpty());
        for (String page : List.of("payments", "expenses")) {
            send(get(ROOT + page + "?month=" + month), null).andExpect(status().isOk())
                    .andExpect(jsonPath("$.branches[?(@.id=='" + branch + "')]").isEmpty());
        }
        send(post(ROOT + "expenses"), Map.of("id", UUID.randomUUID(), "category", "OTHER", "branchId", branch,
                "method", "CASH", "amountVnd", 1000, "description", "Test")).andExpect(status().isConflict());
        send(get(payroll), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.courses[?(@.id=='" + course + "')]").isEmpty());
        var input = Map.of("teacher", Map.of(course, 400000), "academicBase", 0, "perClass", 0,
                "salesBase", 0, "percent", 0);
        send(put(payroll + "/rates"), Map.of("revision", revision(0,1), "apply", true, "rates", input))
                .andExpect(status().isBadRequest());
    }

    @Test
    void discountedRegistrationUsesNetTuitionForReceiptAndSalesRevenue() throws Exception {
        setStart(1);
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
                .andExpect(jsonPath("$.items[0].code").value(matchesPattern("GD[0-9]{4,}")))
                .andExpect(jsonPath("$.items[0].originalVnd").value(original))
                .andExpect(jsonPath("$.items[0].amountVnd").value(net));
        send(post(ROOT + "payments/" + id + "/approve"), Map.of("version", 2, "method", "BANK", "reference", id))
                .andExpect(status().isNoContent());
        send(get(payments), null).andExpect(jsonPath("$.items[0].originalVnd").value(original))
                .andExpect(jsonPath("$.items[0].code").value(matchesPattern("PT[0-9]{4,}")))
                .andExpect(jsonPath("$.items[0].amountVnd").value(net));
        send(get(payroll), null).andExpect(jsonPath("$.lines[?(@.role=='SALES')].revenue").value(contains(net)));
        send(post(ROOT + "refunds"), Map.of("id", UUID.randomUUID(), "enrollmentId", id, "method", "BANK",
                "amountVnd", net, "reason", "Test")).andExpect(status().isNoContent());
        assertEquals(0, db.queryForObject("SELECT used_count FROM promotions WHERE id=?", Integer.class, UUID.fromString(promo)));
        db.update("UPDATE branches SET is_active=false WHERE id=?", branch);
        db.update("UPDATE courses SET status='ARCHIVED' WHERE id=?", course);
        send(get(ROOT + "overview?month=" + month), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.products[0].product").value("Khoản thu khác"))
                .andExpect(jsonPath("$.branches[?(@.income>0)].income").value(contains(net)))
                .andExpect(jsonPath("$.branches[?(@.income>0)].refunds").value(contains(net)));
        send(get(payments), null).andExpect(jsonPath("$.items.length()").value(2));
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
    void payrollRejectsEveryOtherStaffRole() throws Exception {
        send(get(payroll), null).andExpect(status().isOk());
        employee("ADMIN");
        for (var role : List.of("SALES", "TEACHER", "ACADEMIC", "ADMIN")) {
            login(role);
            send(get(payroll), null).andExpect(status().isForbidden());
        }
    }

    @Test
    void requiresTheRoleScopeAndLivePermission() throws Exception {
        mvc.perform(get(payroll)).andExpect(status().isUnauthorized());
        send(get(ROOT + "overview?month=2026-13"), null).andExpect(status().isBadRequest());
        send(post(ROOT + "expenses"), Map.of("amountVnd",-1)).andExpect(status().isBadRequest());
        db.update("UPDATE roles SET default_scope_type='OWN' WHERE code='ACCOUNTANT'");
        send(get(payroll), null).andExpect(status().isForbidden());
        db.update("UPDATE roles SET default_scope_type='ALL' WHERE code='ACCOUNTANT'");
        db.update("DELETE FROM role_permissions WHERE permission_id=(SELECT id FROM permissions WHERE code='finance.payroll.view')");
        send(get(payroll), null).andExpect(status().isForbidden());
        employee("ADMIN");
        login("ADMIN");
        send(get("/staff/roles"), null).andExpect(jsonPath("$.roles.length()").value(5));
        send(get(ROOT + "payments?month=" + month), null).andExpect(status().isForbidden());
    }
}
