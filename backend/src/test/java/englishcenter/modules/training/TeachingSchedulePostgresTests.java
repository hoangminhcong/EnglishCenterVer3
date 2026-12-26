package englishcenter.modules.training;

import java.sql.DriverManager;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.student.repository.StudentPortalRepository;
import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.repository.AcademicRepository;
import englishcenter.modules.training.repository.SyllabusRepository;
import englishcenter.modules.training.repository.TrainingRepository;
import englishcenter.modules.training.service.AcademicService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import static org.assertj.core.api.Assertions.*;

// Chạy trên PostgreSQL tạm đã nạp migrations 001–007. Mọi dữ liệu kiểm thử được rollback.
@EnabledIfEnvironmentVariable(named = "TRAINING_TEST_DB_URL", matches = "jdbc:postgresql:.*")
class TeachingSchedulePostgresTests {
    @Test
    void checksTheWholeCourseAndRechecksAtSubmission() throws Exception {
        inTemporaryDatabase(this::checkSchedule);
    }

    @Test
    void onlyApprovesAnExistingApplicationAndSharesLessonsAcrossClassCodes() throws Exception {
        inTemporaryDatabase(this::checkSyllabus);
    }

    private void inTemporaryDatabase(Consumer<JdbcClient> check) throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("TRAINING_TEST_DB_URL"))) {
            connection.setAutoCommit(false);
            try {
                check.accept(JdbcClient.create(new SingleConnectionDataSource(connection, true)));
            } finally {
                connection.rollback();
            }
        }
    }

    private void checkSchedule(JdbcClient db) {
        var academic = new AcademicRepository(db);
        var training = new TrainingRepository(db, Clock.systemUTC());
        var service = new AcademicService(training, academic, new SyllabusRepository(db), Clock.systemUTC());
        var userId = db.sql("""
                INSERT INTO user_accounts(username,email,password_hash,full_name,account_type,portal_type)
                VALUES ('schedule-test','schedule@example.test','','Teacher','STAFF','STAFF') RETURNING id
                """).query(UUID.class).single();
        var teacher = db.sql("INSERT INTO employee_profiles(user_id,employee_code) VALUES (?,'T1') RETURNING id")
                .param(userId).query(UUID.class).single();
        var user = new AuthUserSession(userId, null, teacher, "", "", "", "", "STAFF", "STAFF", "TEACHER",
                "OWN", null, List.of("teacher.schedule.view", "teacher.schedule.request"), "/", false);
        var course = db.sql("""
                INSERT INTO courses(code,slug,name,sessions_count,listed_tuition_vnd,status)
                VALUES ('TEST','test','Test',3,0,'ACTIVE') RETURNING id
                """).query(UUID.class).single();
        var branch = db.sql("INSERT INTO branches(code,name,short_label) VALUES ('B','B','B') RETURNING id")
                .query(UUID.class).single();
        db.sql("""
                INSERT INTO schedule_slots(id,label,study_days,start_time,end_time)
                VALUES ('246-test','Test','246','18:00','20:00'), ('357-test','Other','357','19:00','21:00')
                """).update();
        var assigned = db.sql("""
                INSERT INTO classes(class_code,course_id,branch_id,schedule_slot_id,start_date,teacher_id,approval_status)
                VALUES ('OWN',?,?,'357-test','2026-12-01',?,'APPROVED') RETURNING id
                """).params(course, branch, teacher).query(UUID.class).single();
        var target = db.sql("""
                INSERT INTO classes(class_code,course_id,branch_id,schedule_slot_id,start_date)
                VALUES ('OPEN',?,?,'246-test','2026-12-29') RETURNING id
                """).params(course, branch).query(UUID.class).single();
        var request = new TeachingRequest(target, null);
        assertThat(training.findClass(target).canApply()).isFalse();
        assertThat(service.schedule(user, ScheduleTab.OPEN, 12, 2026).classes().getFirst().canApply()).isTrue();

        // Lịch đã đổi sau khi mở trang. Ngày 01/01 là buổi thứ hai, 06/01 đã ngoài khóa.
        db.sql("""
                INSERT INTO class_sessions(class_id,session_number,session_date,session_status)
                VALUES (?,1,'2027-01-01','rescheduled'), (?,2,'2027-01-06','scheduled')
                """).params(assigned, assigned).update();
        var row = service.schedule(user, ScheduleTab.OPEN, 12, 2026).classes().getFirst();
        assertThat(row.canApply()).isFalse();
        assertThat(row.conflictClassCode()).isEqualTo("OWN");
        assertThat(row.conflictDate()).isEqualTo(LocalDate.of(2027, 1, 1));
        assertThat(training.openClasses(UUID.randomUUID(), 12, 2026, true).getFirst().canApply()).isTrue();
        assertThatThrownBy(() -> service.apply(user, request)).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
        var filter = new ClassFilter(course, null, null, null, null, null, null, null);
        assertThat(training.academicClasses(filter, true, true)).isEmpty();

        var reviewer = reviewer(db);
        assertThatThrownBy(() -> service.apply(reviewer, request)).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> service.approve(reviewer, target, new ApproveClass(1, null)))
                .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
        assertThat(training.findClass(target).approvalStatus()).isEqualTo("PENDING");
        assertThat(db.sql("SELECT count(*) FROM class_sessions WHERE class_id=?").param(target)
                .query(Integer.class).single()).isZero();
        // Lớp cũ đã mở và lập lịch trước khi chốt giảng viên vẫn có thể nhận đơn.
        assertThat(academic.generateSessions(target)).isEqualTo(3);
        db.sql("UPDATE classes SET approval_status='APPROVED' WHERE id=?").param(target).update();
        assertThat(db.sql("SELECT max(session_date) FROM class_sessions WHERE class_id=?").param(target)
                .query(LocalDate.class).single()).isEqualTo(LocalDate.of(2027, 1, 4));
        assertThat(academic.conflictingSchedule(target, teacher)).isTrue();
        db.sql("UPDATE schedule_slots SET start_time='20:00' WHERE id='357-test'").update();
        assertThat(academic.conflictingSchedule(target, teacher)).isFalse();
        db.sql("UPDATE schedule_slots SET start_time='19:00' WHERE id='357-test'").update();
        db.sql("UPDATE class_sessions SET session_status='cancelled' WHERE class_id=? AND session_number=2")
                .param(target).update();
        assertThat(training.openClasses(teacher, 12, 2026, true).getFirst().canApply()).isTrue();
        var application = service.apply(user, request);
        assertThat(application.status()).isEqualTo("PENDING");
        assertThat(training.openClasses(teacher, 12, 2026, true).getFirst().canApply()).isFalse();
        assertThat(training.academicClasses(filter, true, true)).isEmpty();
        grantTeacherRole(db, userId);
        assertThat(training.academicClasses(filter, true, true)).singleElement().satisfies(item -> {
            assertThat(item.applicationId()).isEqualTo(application.id());
            assertThat(item.teacherId()).isEqualTo(teacher);
            assertThat(item.canApprove()).isTrue();
        });
        db.sql("UPDATE user_accounts SET status='LOCKED' WHERE id=?").param(userId).update();
        assertThat(training.academicClasses(filter, true, true)).isEmpty();
        var approval = new ApproveClass(1, application.id());
        assertThatThrownBy(() -> service.approve(reviewer, target, approval))
                .isInstanceOf(ApiException.class).hasMessageContaining("Đơn nhận dạy");
        db.sql("UPDATE user_accounts SET status='ACTIVE' WHERE id=?").param(userId).update();
        db.sql("UPDATE class_sessions SET session_status='scheduled' WHERE class_id=? AND session_number=2")
                .param(target).update();
        assertThatThrownBy(() -> service.approve(reviewer, target, approval))
                .isInstanceOf(ApiException.class).hasMessageContaining("trùng lịch");
        db.sql("UPDATE class_sessions SET session_status='cancelled' WHERE class_id=? AND session_number=2")
                .param(target).update();
        assertThat(service.approve(reviewer, target, approval).teacherId()).isEqualTo(teacher);
        assertThat(training.academicClasses(filter, true, true)).isEmpty();
        assertThat(db.sql("SELECT count(*) FROM class_sessions WHERE class_id=?").param(target)
                .query(Integer.class).single()).isEqualTo(3);
    }

    private void checkSyllabus(JdbcClient db) {
        var training = new TrainingRepository(db, Clock.systemUTC());
        var academic = new AcademicRepository(db);
        var service = new AcademicService(training, academic, new SyllabusRepository(db), Clock.systemUTC());
        var student = new StudentPortalRepository(db);
        var reviewer = reviewer(db);
        var teacher = teacher(db, "T1");
        var otherTeacher = teacher(db, "T2");
        var foundation = course(db, "FD", "FOUNDATION");
        var sameName = course(db, "FD2", " Foundation ");
        var different = course(db, "FDP", "Foundation Plus");
        var branch = db.sql("INSERT INTO branches(code,name,short_label) VALUES ('HD','HD','HD') RETURNING id")
                .query(UUID.class).single();
        db.sql("""
                INSERT INTO schedule_slots(id,label,study_days,start_time,end_time)
                VALUES ('246-qa','Morning','246','08:00','10:00')
                """).update();
        var first = createClass(db, foundation, branch, "F0HD", "2026-01-05");
        var second = createClass(db, foundation, branch, "F1HD", "2026-03-02");
        var third = createClass(db, sameName, branch, "OTHER-CODE", "2026-05-04");
        var unrelated = createClass(db, different, branch, "F2HD", "2026-07-06");
        var request = service.apply(teacher, new TeachingRequest(first, null));
        var alternative = service.apply(otherTeacher, new TeachingRequest(first, null));
        var decision = new ApproveClass(1, request.id());
        assertThatThrownBy(() -> service.approve(reviewer, second, decision))
                .isInstanceOf(ApiException.class).hasMessageContaining("Đơn nhận dạy");
        assertThatThrownBy(() -> service.approve(reviewer, first, new ApproveClass(1, null)))
                .isInstanceOf(ApiException.class);
        assertThat(student.sessions(first)).isEmpty();
        assertThat(service.approve(reviewer, first, decision).teacherId()).isEqualTo(teacher.employeeId());
        assertThat(db.sql("SELECT status FROM teacher_class_applications WHERE id=?").param(alternative.id())
                .query(String.class).single()).isEqualTo("REJECTED");
        assertThatThrownBy(() -> service.approve(reviewer, first, decision)).isInstanceOf(ApiException.class);

        var initial = student.sessions(first).getFirst();
        db.sql("UPDATE classes SET status='completed', teaching_status='COMPLETED' WHERE id=?").param(first).update();
        var lesson = service.saveLesson(reviewer, foundation, null, new LessonInput(1, "Unit 1", "Listening", "class", null));
        for (var id : List.of(second, third, unrelated)) {
            var application = service.apply(teacher, new TeachingRequest(id, null));
            service.approve(reviewer, id, new ApproveClass(1, application.id()));
        }
        assertThat(service.lessons(reviewer, sameName).sessions()).containsExactly(lesson);
        assertThat(db.sql("SELECT syllabus_session_id FROM class_sessions WHERE class_id=? AND session_number=1")
                .param(third).query(UUID.class).single()).isEqualTo(lesson.id());
        var revised = service.saveLesson(reviewer, sameName, lesson.id(),
                new LessonInput(1, "Revised", "Reading", "review", lesson.version()));
        for (var id : List.of(first, second, third)) {
            assertThat(service.plans(teacher, id, null, false, "reading").items()).singleElement().satisfies(plan -> {
                assertThat(plan.topic()).isEqualTo("Revised");
                assertThat(plan.content()).isEqualTo("Reading");
            });
            assertThat(student.sessions(id)).hasSize(2).first().satisfies(session -> {
                assertThat(session.content()).isEqualTo("Reading");
                assertThat(session.activityType()).isEqualTo("review");
            });
        }
        assertThat(student.sessions(first).getFirst().sessionId()).isEqualTo(initial.sessionId());
        assertThat(student.sessions(first).getFirst().date()).isEqualTo(initial.date());
        assertThat(db.sql("SELECT content FROM class_sessions WHERE id=?").param(initial.sessionId())
                .query(String.class).single()).isEmpty();
        assertThat(student.sessions(unrelated).getFirst().content()).isEmpty();
        db.sql("UPDATE classes SET status='completed', teaching_status='COMPLETED' WHERE id=?").param(second).update();
        service.saveLesson(reviewer, foundation, revised.id(),
                new LessonInput(2, "Moved", "Reading", "review", revised.version()));
        for (var id : List.of(first, second, third)) {
            assertThat(student.sessions(id)).extracting(session -> session.content()).containsExactly("", "Reading");
        }
        assertThatThrownBy(() -> service.plans(otherTeacher, first, null, false, null))
                .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    private static UUID course(JdbcClient db, String code, String name) {
        return db.sql("""
                INSERT INTO courses(code,slug,name,sessions_count,listed_tuition_vnd,status)
                VALUES (?,lower(?),?,2,0,'ACTIVE') RETURNING id
                """).params(code, code, name).query(UUID.class).single();
    }

    private static UUID createClass(JdbcClient db, UUID course, UUID branch, String code, String date) {
        return db.sql("""
                INSERT INTO classes(class_code,course_id,branch_id,schedule_slot_id,start_date)
                VALUES (?,?,?,'246-qa',?) RETURNING id
                """).params(code, course, branch, LocalDate.parse(date)).query(UUID.class).single();
    }

    private static AuthUserSession teacher(JdbcClient db, String code) {
        var userId = db.sql("""
                INSERT INTO user_accounts(username,email,password_hash,full_name,account_type,portal_type)
                VALUES (?,?,'',?,'STAFF','STAFF') RETURNING id
                """).params(code, code + "@example.test", code).query(UUID.class).single();
        var id = db.sql("INSERT INTO employee_profiles(user_id,employee_code) VALUES (?,?) RETURNING id")
                .params(userId, code).query(UUID.class).single();
        grantTeacherRole(db, userId);
        return new AuthUserSession(userId, null, id, "", "", "", "", "STAFF", "STAFF", "TEACHER",
                "OWN", null, List.of("teacher.schedule.request", "teaching-plan.view"), "/", false);
    }

    private static void grantTeacherRole(JdbcClient db, UUID id) {
        db.sql("""
                INSERT INTO roles(code,label,short_badge,portal_type,default_scope_type,default_landing_route)
                VALUES ('TEACHER','Teacher','T','STAFF','OWN','/') ON CONFLICT (code) DO NOTHING
                """).update();
        db.sql("INSERT INTO user_role_assignments(user_id,role_id) SELECT ?,id FROM roles WHERE code='TEACHER'")
                .param(id).update();
    }

    private static AuthUserSession reviewer(JdbcClient db) {
        var id = db.sql("""
                INSERT INTO user_accounts(username,email,password_hash,full_name,account_type,portal_type)
                VALUES ('reviewer-test','reviewer@example.test','','Reviewer','STAFF','STAFF') RETURNING id
                """).query(UUID.class).single();
        return new AuthUserSession(id, null, null, "", "", "", "", "STAFF", "STAFF",
                "ACADEMIC", "ALL", null, List.of("classes.update", "course-content.view", "course-content.update"), "/", false);
    }
}
