package englishcenter.modules.student.repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.student.dto.PortalDtos.*;
import englishcenter.modules.training.repository.SyllabusSql;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class StudentPortalRepository {
    private final JdbcClient jdbc;

    public StudentPortalRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record AssignmentRef(UUID id, UUID classId, boolean isDemoTest, boolean isClosed) {}

    public record StudentEnrollmentRef(UUID id, UUID studentId, UUID classId, UUID courseId, UUID branchId,
            UUID comboId, String registrationStatus, String academicStatus, String commitmentStatus) {}

    public record SubmissionState(UUID id, String gradeStatus, OffsetDateTime gradedAt, int version) {}

    public Student profile(UUID id, UUID userId, Enrollment current) {
        return jdbc.sql("""
                SELECT p.*, b.name AS branch_name,
                    COALESCE(p.entry_total_score, l.entry_test_score, p.entry_lc_score+p.entry_rc_score, 0) AS entry_score,
                    COALESCE(p.goal_total_score, p.goal_lc_score+p.goal_rc_score, k.passing_score, 0) AS goal_score
                FROM student_profiles p
                LEFT JOIN branches b ON b.id=p.branch_id
                LEFT JOIN enrollments e ON e.student_id=p.id AND e.id=:enrollment
                LEFT JOIN leads l ON l.id=e.lead_id
                LEFT JOIN courses k ON k.id=e.course_id
                WHERE p.id=:id AND p.user_id=:userId
                """).param("id", id).param("userId", userId)
                .param("enrollment", current == null ? null : current.enrollmentId())
                .query((rs, row) -> new Student(id, userId, rs.getString("student_code"),
                        rs.getString("full_name"), rs.getString("email"), rs.getString("phone"),
                        rs.getObject("date_of_birth", LocalDate.class), rs.getString("school_or_work"),
                        current == null ? rs.getString("branch_name") : current.branchName(),
                        current == null ? rs.getString("learning_status") : current.academicStatus(),
                        new Score(rs.getInt("entry_lc_score"), rs.getInt("entry_rc_score"), rs.getInt("entry_score")),
                        new Score(rs.getInt("goal_lc_score"), rs.getInt("goal_rc_score"), rs.getInt("goal_score")))).single();
    }

    public List<Enrollment> enrollments(UUID studentId) {
        return jdbc.sql("""
                SELECT e.id AS enrollment_id, e.enrollment_code, e.class_id, c.class_code, e.course_id,
                       k.name AS course_name, e.branch_id, b.name AS branch_name, e.academic_status,
                       e.commitment_status AS commitment, e.registered_at, e.agreed_tuition_vnd,
                       (%s) AS studying
                FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN courses k ON k.id=e.course_id
                JOIN branches b ON b.id=e.branch_id
                WHERE e.student_id=? AND e.registration_status='ENROLLED'
                ORDER BY e.registered_at DESC, e.created_at DESC, e.id
                """.formatted(EnrollmentSql.STUDYING)).param(studentId).query(Enrollment.class).list();
    }

    public ClassInfo classInfo(UUID id) {
        return jdbc.sql("""
                SELECT c.id, c.class_code, c.course_id, k.name AS course_name, b.name AS branch_name,
                       u.full_name AS teacher_name, s.label AS schedule_label, s.study_days AS schedule_days,
                       to_char(s.start_time,'HH24:MI') || '–' || to_char(s.end_time,'HH24:MI') AS time_slot,
                       c.room_label, c.start_date, c.end_date, k.sessions_count AS total_sessions
                FROM classes c JOIN courses k ON k.id=c.course_id JOIN branches b ON b.id=c.branch_id
                JOIN schedule_slots s ON s.id=c.schedule_slot_id
                LEFT JOIN employee_profiles t ON t.id=c.teacher_id LEFT JOIN user_accounts u ON u.id=t.user_id
                WHERE c.id=?
                """).param(id).query(ClassInfo.class).single();
    }

    public List<Lesson> sessions(UUID classId) {
        return jdbc.sql("""
                SELECT x.id AS session_id, x.session_number, x.session_date AS date, plan.topic,
                       plan.content, plan.activity_type, x.session_status
                FROM class_sessions x JOIN classes c ON c.id=x.class_id JOIN courses k ON k.id=c.course_id
                """ + SyllabusSql.FOR_SESSION + """
                WHERE x.class_id=? ORDER BY x.session_number
                """).param(classId).query(Lesson.class).list();
    }

    public List<Attendance> attendance(Enrollment current) {
        return jdbc.sql("""
                SELECT s.id AS session_id, s.session_number, s.session_date AS date,
                       COALESCE(a.status,'') AS status, COALESCE(a.note,'') AS note
                FROM class_sessions s LEFT JOIN attendance_records a ON a.session_id=s.id AND a.enrollment_id=?
                WHERE s.class_id=? ORDER BY s.session_number
                """).params(current.enrollmentId(), current.classId()).query(Attendance.class).list();
    }

    public List<Assignment> assignments(Enrollment current) {
        return jdbc.sql("""
                SELECT a.id AS assignment_id, a.assignment_number, a.rich_content, a.is_demo_test, a.due_at, a.is_closed,
                       COALESCE(r.has_submission, FALSE) AS has_submission, r.submission_url,
                       COALESCE(r.student_note, '') AS student_note, r.lc_correct, r.rc_correct,
                       r.demo_lc_score, r.demo_rc_score, COALESCE(r.grade_status, '') AS grade_status,
                       COALESCE(r.teacher_comment, '') AS teacher_comment, r.submitted_at, r.graded_at,
                       COALESCE(r.version, 1) AS version
                FROM class_assignments a
                LEFT JOIN assignment_submissions r ON r.assignment_id=a.id AND r.enrollment_id=?
                WHERE a.class_id=?
                ORDER BY a.assignment_number
                """).params(current.enrollmentId(), current.classId()).query((rs, row) -> {
                    UUID id = rs.getObject("assignment_id", UUID.class);
                    int number = rs.getInt("assignment_number");
                    var submission = new Submission(id, rs.getBoolean("has_submission"), rs.getString("submission_url"),
                            rs.getString("student_note"), rs.getObject("lc_correct", Integer.class),
                            rs.getObject("rc_correct", Integer.class), rs.getObject("demo_lc_score", Integer.class),
                            rs.getObject("demo_rc_score", Integer.class), rs.getString("grade_status"),
                            rs.getString("teacher_comment"), rs.getObject("submitted_at", OffsetDateTime.class),
                            rs.getObject("graded_at", OffsetDateTime.class), rs.getInt("version"));
                    return new Assignment(id, number, "BTVN%02d".formatted(number), rs.getString("rich_content"),
                            rs.getBoolean("is_demo_test"), rs.getObject("due_at", OffsetDateTime.class),
                            rs.getBoolean("is_closed"), submission);
                }).list();
    }

    // Đọc các trường tùy chọn của migration 011 cả trên DB đang ở phiên bản 010.
    public List<Grade> grades(Enrollment current) {
        return jdbc.sql("""
                SELECT g.*, CAST(to_jsonb(g)->>'exam_date' AS date) AS exam_day FROM official_exam_grades g
                WHERE g.class_id=? AND g.enrollment_id=? ORDER BY g.category
                """).params(current.classId(), current.enrollmentId()).query((rs, row) -> new Grade(
                        rs.getObject("id", UUID.class), rs.getString("category"), rs.getObject("exam_day", LocalDate.class),
                        new Parts(rs.getInt("p1"), rs.getInt("p2"), rs.getInt("p3"), rs.getInt("p4"),
                                rs.getInt("p5"), rs.getInt("p6"), rs.getInt("p7s"), rs.getInt("p7d")),
                        rs.getInt("listening_correct"), rs.getInt("reading_correct"), rs.getInt("listening_score"),
                        rs.getInt("reading_score"), rs.getInt("total_score"))).list();
    }

    public List<AcademicRequest> requests(UUID studentId) {
        return jdbc.sql("""
                SELECT id, request_code, enrollment_id, request_type, to_jsonb(r)->>'resume_mode' AS resume_mode,
                       desired_branch_id, desired_shift, desired_schedule_days, reason, detail_note, status,
                       version, created_at FROM student_academic_requests r WHERE student_id=? ORDER BY created_at DESC
                """).param(studentId).query(AcademicRequest.class).list();
    }

    public Optional<AssignmentRef> findAssignment(UUID assignmentId) {
        return jdbc.sql("""
                SELECT id, class_id, is_demo_test, is_closed FROM class_assignments WHERE id=?
                """).param(assignmentId).query(AssignmentRef.class).optional();
    }

    public Optional<StudentEnrollmentRef> findEligibleEnrollmentForClass(UUID studentId, UUID classId) {
        return jdbc.sql("""
                SELECT id, student_id, class_id, course_id, branch_id, combo_id,
                       registration_status, academic_status, commitment_status
                FROM enrollments
                WHERE student_id=? AND class_id=? AND registration_status='ENROLLED'
                  AND academic_status NOT IN ('TRANSFERRED', 'STOPPED')
                ORDER BY CASE WHEN academic_status='STUDYING' THEN 0 ELSE 1 END,
                         registered_at DESC, created_at DESC
                LIMIT 1 FOR SHARE
                """).params(studentId, classId).query(StudentEnrollmentRef.class).optional();
    }

    public Optional<SubmissionState> lockSubmission(UUID assignmentId, UUID enrollmentId) {
        return jdbc.sql("""
                SELECT id, grade_status, graded_at, version FROM assignment_submissions
                WHERE assignment_id=? AND enrollment_id=? FOR UPDATE
                """).params(assignmentId, enrollmentId).query(SubmissionState.class).optional();
    }

    public void insertSubmission(UUID assignmentId, UUID enrollmentId, UUID studentId, String submissionUrl,
            String studentNote, Integer lcCorrect, Integer rcCorrect, Integer demoLcScore, Integer demoRcScore) {
        jdbc.sql("""
                INSERT INTO assignment_submissions(assignment_id, enrollment_id, student_id, submission_url,
                    student_note, lc_correct, rc_correct, demo_lc_score, demo_rc_score, has_submission, submitted_at)
                VALUES (?,?,?,?,?,?,?,?,?,TRUE,NOW())
                """).params(assignmentId, enrollmentId, studentId, submissionUrl, studentNote, lcCorrect, rcCorrect,
                demoLcScore, demoRcScore).update();
    }

    public int updateSubmission(UUID id, String submissionUrl, String studentNote, Integer lcCorrect, Integer rcCorrect,
            Integer demoLcScore, Integer demoRcScore, boolean resetMissingGrade, int expectedVersion) {
        return jdbc.sql("""
                UPDATE assignment_submissions
                SET submission_url=?, student_note=?, lc_correct=?, rc_correct=?,
                    demo_lc_score=?, demo_rc_score=?, has_submission=TRUE, submitted_at=NOW(),
                    grade_status=CASE WHEN ? THEN '' ELSE grade_status END,
                    version=version+1
                WHERE id=? AND version=?
                """).params(submissionUrl, studentNote, lcCorrect, rcCorrect, demoLcScore, demoRcScore,
                resetMissingGrade, id, expectedVersion).update();
    }

    public Optional<Submission> findSubmission(UUID assignmentId, UUID enrollmentId) {
        return jdbc.sql("""
                SELECT assignment_id, has_submission, submission_url, student_note, lc_correct, rc_correct,
                       demo_lc_score, demo_rc_score, grade_status, teacher_comment, submitted_at, graded_at, version
                FROM assignment_submissions
                WHERE assignment_id=? AND enrollment_id=?
                """).params(assignmentId, enrollmentId).query(Submission.class).optional();
    }

    public Optional<StudentEnrollmentRef> lockStudentEnrollment(UUID enrollmentId, UUID studentId) {
        return jdbc.sql("""
                SELECT id, student_id, class_id, course_id, branch_id, combo_id,
                       registration_status, academic_status, commitment_status
                FROM enrollments
                WHERE id=? AND student_id=? FOR UPDATE
                """).params(enrollmentId, studentId).query(StudentEnrollmentRef.class).optional();
    }

    public boolean hasFinalGrade(UUID enrollmentId, UUID classId) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM official_exam_grades
                    WHERE enrollment_id=? AND class_id=? AND category='FINAL' AND total_score IS NOT NULL)
                """).params(enrollmentId, classId).query(Boolean.class).single();
    }

    public boolean isActiveBranch(UUID branchId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM branches WHERE id=? AND is_active=TRUE)")
                .param(branchId).query(Boolean.class).single();
    }

    public boolean hasPendingRequest(UUID enrollmentId, String requestType) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM student_academic_requests
                    WHERE enrollment_id=? AND request_type=? AND status='PENDING'
                )
                """).params(enrollmentId, requestType).query(Boolean.class).single();
    }

    public Optional<UUID> findAutoWaitingQueue(UUID enrollmentId, String queueType) {
        return jdbc.sql("""
                SELECT id FROM placement_queue
                WHERE enrollment_id=? AND queue_type=? AND status='WAITING' AND source_request_id IS NULL
                ORDER BY created_at DESC LIMIT 1 FOR UPDATE
                """).params(enrollmentId, queueType).query(UUID.class).optional();
    }

    public Optional<UUID> nextComboCourse(UUID comboId, UUID currentCourseId) {
        return jdbc.sql("""
                SELECT nxt.course_id
                FROM course_combo_items cur
                JOIN course_combo_items nxt ON nxt.combo_id=cur.combo_id AND nxt.step_order=cur.step_order+1
                WHERE cur.combo_id=? AND cur.course_id=?
                """).params(comboId, currentCourseId).query(UUID.class).optional();
    }

    public Optional<UUID> nextOrderedCourse(UUID currentCourseId) {
        return jdbc.sql("""
                SELECT c.id FROM courses c
                JOIN courses cur ON cur.id=?
                WHERE c.status='ACTIVE' AND c.id<>cur.id
                  AND (c.display_order > cur.display_order
                       OR (c.display_order = cur.display_order AND c.id > cur.id))
                ORDER BY c.display_order ASC, c.id ASC LIMIT 1
                """).param(currentCourseId).query(UUID.class).optional();
    }

    public boolean hasResumeModeColumn() {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema=current_schema()
                      AND table_name='student_academic_requests'
                      AND column_name='resume_mode'
                )
                """).query(Boolean.class).single();
    }

    public UUID insertAcademicRequest(String requestCode, UUID studentId, UUID enrollmentId, UUID currentClassId,
            UUID currentCourseId, String requestType, String resumeMode, UUID desiredBranchId, String desiredShift,
            String desiredScheduleDays, String reason, String detailNote, boolean withResumeMode) {
        if (withResumeMode) {
            return jdbc.sql("""
                    INSERT INTO student_academic_requests(request_code, student_id, enrollment_id, current_class_id,
                        current_course_id, request_type, resume_mode, desired_branch_id, desired_shift,
                        desired_schedule_days, reason, detail_note, status)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'PENDING') RETURNING id
                    """).params(requestCode, studentId, enrollmentId, currentClassId, currentCourseId, requestType,
                    resumeMode, desiredBranchId, desiredShift, desiredScheduleDays, reason, detailNote)
                    .query(UUID.class).single();
        }
        return jdbc.sql("""
                INSERT INTO student_academic_requests(request_code, student_id, enrollment_id, current_class_id,
                    current_course_id, request_type, desired_branch_id, desired_shift,
                    desired_schedule_days, reason, detail_note, status)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,'PENDING') RETURNING id
                """).params(requestCode, studentId, enrollmentId, currentClassId, currentCourseId, requestType,
                desiredBranchId, desiredShift, desiredScheduleDays, reason, detailNote)
                .query(UUID.class).single();
    }

    public Optional<AcademicRequest> findAcademicRequest(UUID requestId) {
        return jdbc.sql("""
                SELECT id, request_code, enrollment_id, request_type, to_jsonb(r)->>'resume_mode' AS resume_mode,
                       desired_branch_id, desired_shift, desired_schedule_days, reason, detail_note, status,
                       version, created_at
                FROM student_academic_requests r WHERE id=?
                """).param(requestId).query(AcademicRequest.class).optional();
    }

    public void attachRequestToWaitingQueue(UUID queueId, UUID requestId, UUID targetCourseId, UUID desiredBranchId) {
        jdbc.sql("""
                UPDATE placement_queue
                SET source_request_id=?, target_course_id=?, desired_branch_id=?, version=version+1
                WHERE id=? AND status='WAITING'
                """).params(requestId, targetCourseId, desiredBranchId, queueId).update();
    }

    public void insertPlacementQueue(UUID enrollmentId, UUID studentId, UUID sourceRequestId, String queueType,
            UUID targetCourseId, UUID desiredBranchId, String commitment) {
        jdbc.sql("""
                INSERT INTO placement_queue(enrollment_id, student_id, source_request_id, queue_type,
                    target_course_id, desired_branch_id, commitment_status, status)
                VALUES (?,?,?,?,?,?,?,'WAITING')
                """).params(enrollmentId, studentId, sourceRequestId, queueType, targetCourseId, desiredBranchId,
                commitment).update();
    }
}
