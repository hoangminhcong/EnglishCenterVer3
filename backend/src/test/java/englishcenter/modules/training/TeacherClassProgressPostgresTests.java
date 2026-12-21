package englishcenter.modules.training;

import java.sql.DriverManager;
import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.training.dto.TeacherDtos.ClassProgressStudent;
import englishcenter.modules.training.dto.TeacherDtos.ClassProgressSummary;
import englishcenter.modules.training.dto.TeacherDtos.ProgressCommitment;
import englishcenter.modules.training.repository.TeacherRepository;
import englishcenter.modules.training.service.TeacherService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@EnabledIfEnvironmentVariable(named = "TRAINING_TEST_DB_URL", matches = "jdbc:postgresql:.*")
class TeacherClassProgressPostgresTests {
    private static final List<String> READ_PERMISSIONS = List.of(
            "teacher.classes.view", "attendance.view", "assignments.view", "grades.view");

    @Test
    void summarizesOnlyTheAssignedClassAndKeepsCommitmentWarningsReadOnly() throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("TRAINING_TEST_DB_URL"))) {
            connection.setAutoCommit(false);
            try {
                verifyProgress(JdbcClient.create(new SingleConnectionDataSource(connection, true)));
            } finally {
                connection.rollback();
            }
        }
    }

    private void verifyProgress(JdbcClient db) {
        UUID userId = db.sql("""
                INSERT INTO user_accounts(username,email,password_hash,full_name,account_type,portal_type)
                VALUES ('progress-teacher','progress-teacher@example.test','','Teacher','STAFF','STAFF') RETURNING id
                """).query(UUID.class).single();
        UUID teacherId = db.sql("INSERT INTO employee_profiles(user_id,employee_code) VALUES (?,'PROG-T') RETURNING id")
                .param(userId).query(UUID.class).single();
        UUID branch = db.sql("INSERT INTO branches(code,name,short_label) VALUES ('PROG-B','Progress','Progress') RETURNING id")
                .query(UUID.class).single();
        UUID course = db.sql("""
                INSERT INTO courses(code,slug,name,sessions_count,listed_tuition_vnd,status,passing_score)
                VALUES ('PROG','progress-test','Progress',6,0,'ACTIVE',650) RETURNING id
                """).query(UUID.class).single();
        db.sql("INSERT INTO schedule_slots(id,label,study_days,start_time,end_time) VALUES ('prog','Progress','Thứ 2','18:00','20:00')")
                .update();
        UUID classroom = db.sql("""
                INSERT INTO classes(class_code,course_id,branch_id,schedule_slot_id,start_date,teacher_id,approval_status)
                VALUES ('PROG-OWN',?,?,'prog','2026-12-01',?,'APPROVED') RETURNING id
                """).params(course, branch, teacherId).query(UUID.class).single();
        UUID otherClass = db.sql("""
                INSERT INTO classes(class_code,course_id,branch_id,schedule_slot_id,start_date,approval_status)
                VALUES ('PROG-OTHER',?,?,'prog','2026-12-01','APPROVED') RETURNING id
                """).params(course, branch).query(UUID.class).single();
        UUID absent = enroll(db, classroom, course, branch, "An", "VALID", "STUDYING");
        UUID attending = enroll(db, classroom, course, branch, "Binh", "VALID", "STUDYING");
        UUID missing = enroll(db, classroom, course, branch, "Chi", "VALID", "STUDYING");
        UUID lost = enroll(db, classroom, course, branch, "Dung", "LOST", "STUDYING");
        UUID unknown = enroll(db, classroom, course, branch, "Em", "UNDETERMINED", "STUDYING");
        UUID transferred = enroll(db, classroom, course, branch, "Giang", "VALID", "TRANSFERRED");
        db.sql("""
                INSERT INTO class_sessions(class_id,session_number,session_date,session_status)
                VALUES (?,1,'2026-12-01','completed'), (?,2,'2026-12-03','scheduled'),
                       (?,3,'2026-12-05','cancelled'), (?,4,'2026-12-07','scheduled')
                """).params(classroom, classroom, classroom, classroom).update();
        db.sql("""
                INSERT INTO attendance_records(class_id,session_id,enrollment_id,status)
                SELECT class_id,id,?, CASE session_number WHEN 1 THEN 'Late' WHEN 2 THEN 'Excused' ELSE 'Unexcused' END
                FROM class_sessions WHERE class_id=? AND session_number<4
                """).params(absent, classroom).update();
        db.sql("""
                INSERT INTO attendance_records(class_id,session_id,enrollment_id,status)
                SELECT class_id,id,?,'Present' FROM class_sessions WHERE class_id=? AND session_number=1
                """).params(attending, classroom).update();
        db.sql("""
                INSERT INTO class_assignments(class_id,assignment_number,rich_content) VALUES (?,1,'A'), (?,2,'B'), (?,3,'C')
                """).params(classroom, classroom, classroom).update();
        db.sql("""
                INSERT INTO assignment_submissions(assignment_id,enrollment_id,grade_status,has_submission)
                SELECT id,?, CASE assignment_number WHEN 1 THEN 'PASS' WHEN 2 THEN 'MISSING' ELSE 'COMPLETED' END, FALSE
                FROM class_assignments WHERE class_id=?
                """).params(absent, classroom).update();
        db.sql("""
                INSERT INTO assignment_submissions(assignment_id,enrollment_id,grade_status,has_submission)
                SELECT id,?, CASE assignment_number WHEN 1 THEN 'PASS' ELSE '' END, TRUE
                FROM class_assignments WHERE class_id=? AND assignment_number<3
                """).params(attending, classroom).update();
        db.sql("""
                INSERT INTO official_exam_grades(class_id,enrollment_id,category,exam_date,listening_score,reading_score)
                VALUES (?,?,'MID','2026-12-04',350,300), (?,?,'FINAL','2026-12-06',320,320)
                """).params(classroom, absent, classroom, attending).update();

        var service = new TeacherService(new TeacherRepository(db, JsonMapper.builder().build()));
        var user = viewer(userId, teacherId, READ_PERMISSIONS);
        var result = service.classProgress(user, classroom);
        assertThat(result.summary()).isEqualTo(new ClassProgressSummary(classroom, "Thứ 2", "18:00–20:00", 2, 3, 3, 650));
        assertThat(result.studentsToWatch()).isEqualTo(3);
        assertThat(result.students()).contains(
                new ClassProgressStudent(absent, "An", "an@example.test", ProgressCommitment.AT_RISK, 1, 1, 1, 1, 650, null),
                new ClassProgressStudent(attending, "Binh", "binh@example.test", ProgressCommitment.VALID, 1, 1, 1, 0, null, 640),
                new ClassProgressStudent(missing, "Chi", "chi@example.test", ProgressCommitment.AT_RISK, 0, 3, 0, 0, null, null));
        assertThat(result.students()).extracting(ClassProgressStudent::commitmentStatus)
                .contains(ProgressCommitment.LOST, ProgressCommitment.UNDETERMINED);
        assertThat(result.students()).extracting(ClassProgressStudent::enrollmentId)
                .containsExactlyInAnyOrder(absent, attending, missing, lost, unknown).doesNotContain(transferred);
        assertThat(db.sql("SELECT commitment_status FROM enrollments WHERE id=?").param(absent).query(String.class).single())
                .isEqualTo("VALID");
        assertThatThrownBy(() -> service.classProgress(user, otherClass)).isInstanceOfSatisfying(ApiException.class,
                failure -> assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> service.classProgress(viewer(userId, teacherId, READ_PERMISSIONS.subList(0, 3)), classroom))
                .isInstanceOfSatisfying(ApiException.class,
                        failure -> assertThat(failure.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    private static UUID enroll(JdbcClient db, UUID classroom, UUID course, UUID branch,
            String name, String commitment, String academicStatus) {
        UUID student = db.sql("INSERT INTO student_profiles(student_code,full_name,email) VALUES (?,?,?) RETURNING id")
                .params("PROG-" + name, name, name.toLowerCase(java.util.Locale.ROOT) + "@example.test").query(UUID.class).single();
        return db.sql("""
                INSERT INTO enrollments(enrollment_code,student_id,class_id,course_id,branch_id,commitment_status,academic_status)
                VALUES (?,?,?,?,?,?,?) RETURNING id
                """).params("PROG-" + name, student, classroom, course, branch, commitment, academicStatus)
                .query(UUID.class).single();
    }

    private static AuthUserSession viewer(UUID userId, UUID teacherId, List<String> permissions) {
        return new AuthUserSession(userId, null, teacherId, "", "", "", "", "STAFF", "STAFF", "TEACHER",
                "OWN", null, permissions, "/", false);
    }
}
