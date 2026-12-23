package englishcenter.modules.training;

import java.sql.DriverManager;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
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
        try (var connection = DriverManager.getConnection(System.getenv("TRAINING_TEST_DB_URL"))) {
            connection.setAutoCommit(false);
            try {
                checkSchedule(JdbcClient.create(new SingleConnectionDataSource(connection, true)));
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
        assertThat(academic.hasPending(target)).isFalse();

        var reviewer = new AuthUserSession(UUID.randomUUID(), null, null, "", "", "", "", "STAFF", "STAFF",
                "ACADEMIC", "ALL", null, List.of("classes.update"), "/", false);
        assertThatThrownBy(() -> service.apply(reviewer, request)).isInstanceOfSatisfying(ApiException.class,
                ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        var opened = service.approve(reviewer, target, new ApproveClass(1, null));
        assertThat(opened.endDate()).isEqualTo(LocalDate.of(2027, 1, 4));
        assertThat(academic.conflictingSchedule(target, teacher)).isTrue();
        db.sql("UPDATE schedule_slots SET start_time='20:00' WHERE id='357-test'").update();
        assertThat(academic.conflictingSchedule(target, teacher)).isFalse();
        db.sql("UPDATE schedule_slots SET start_time='19:00' WHERE id='357-test'").update();
        db.sql("UPDATE class_sessions SET session_status='cancelled' WHERE class_id=? AND session_number=2")
                .param(target).update();
        assertThat(training.openClasses(teacher, 12, 2026, true).getFirst().canApply()).isTrue();
        assertThat(service.apply(user, request).status()).isEqualTo("PENDING");
        assertThat(training.openClasses(teacher, 12, 2026, true).getFirst().canApply()).isFalse();
    }
}
