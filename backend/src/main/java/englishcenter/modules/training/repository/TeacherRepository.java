package englishcenter.modules.training.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.training.dto.TeacherDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
public class TeacherRepository {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public TeacherRepository(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public record SessionOwner(UUID sessionId, UUID classId, UUID teacherId) {}
    public record AttendanceRecordState(UUID id, String status, String note, int version) {}
    public record AssignmentOwner(UUID assignmentId, UUID classId, UUID teacherId, int version) {}
    public record SubmissionState(UUID id, int version) {}
    public record EnrollmentRef(UUID enrollmentId, UUID studentId, UUID classId, UUID courseId, UUID branchId,
            UUID comboId, String commitment) {}
    public record GradeState(UUID gradeId, UUID classId, UUID teacherId, UUID enrollmentId, String category,
            int p1, int p2, int p3, int p4, int p5, int p6, int p7s, int p7d, int totalScore, int version) {
        public PartBreakdown parts() {
            return new PartBreakdown(p1, p2, p3, p4, p5, p6, p7s, p7d);
        }
    }

    public boolean ownsClass(UUID teacherId, UUID classId) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM classes WHERE id=? AND teacher_id=?
                               AND approval_status='APPROVED' AND status<>'cancelled')
                """).params(classId, teacherId).query(Boolean.class).single();
    }

    public boolean classExists(UUID classId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM classes WHERE id=?)").param(classId).query(Boolean.class).single();
    }

    public ClassProgressSummary classProgressSummary(UUID classId) {
        return jdbc.sql("""
                SELECT c.id AS class_id, slot.study_days AS schedule_days,
                       TO_CHAR(slot.start_time, 'HH24:MI') || '–' || TO_CHAR(slot.end_time, 'HH24:MI') AS time_slot,
                       sessions.completed_sessions,
                       CASE WHEN sessions.has_schedule THEN sessions.total_sessions
                            ELSE course.sessions_count END AS total_sessions,
                       (SELECT COUNT(*)::int FROM class_assignments WHERE class_id=c.id) AS assignment_count,
                       course.passing_score
                FROM classes c
                JOIN courses course ON course.id=c.course_id
                JOIN schedule_slots slot ON slot.id=c.schedule_slot_id
                CROSS JOIN LATERAL (
                    SELECT COUNT(*) > 0 AS has_schedule,
                           COUNT(*) FILTER (WHERE s.session_status<>'cancelled')::int AS total_sessions,
                           COUNT(*) FILTER (WHERE s.session_status<>'cancelled' AND (
                               s.session_status='completed' OR EXISTS (
                                   SELECT 1 FROM attendance_records a WHERE a.session_id=s.id AND a.class_id=c.id
                               )
                           ))::int AS completed_sessions
                    FROM class_sessions s WHERE s.class_id=c.id
                ) sessions
                WHERE c.id=?
                """).param(classId).query(ClassProgressSummary.class).single();
    }

    public List<ClassProgressStudent> classProgressStudents(UUID classId) {
        return jdbc.sql("""
                SELECT e.id AS enrollment_id, COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       COALESCE(NULLIF(u.email,''), NULLIF(sp.email,''), NULLIF(l.email,''), '') AS email,
                       CASE WHEN e.commitment_status='VALID' AND (homework.missing_assignments >= 2
                            OR attendance.absent_sessions * 100 > (attendance.attended_sessions + attendance.absent_sessions) * 15)
                            THEN 'AT_RISK' ELSE e.commitment_status END AS commitment_status,
                       homework.passed_assignments, homework.missing_assignments,
                       attendance.attended_sessions, attendance.absent_sessions,
                       mid.total_score AS mid_score, fin.total_score AS final_score
                FROM enrollments e
                LEFT JOIN student_profiles sp ON sp.id=e.student_id
                LEFT JOIN user_accounts u ON u.id=sp.user_id
                LEFT JOIN leads l ON l.id=e.lead_id
                CROSS JOIN LATERAL (
                    SELECT COUNT(*) FILTER (WHERE sub.grade_status='PASS')::int AS passed_assignments,
                           COUNT(*) FILTER (WHERE sub.grade_status='MISSING'
                               OR (COALESCE(sub.grade_status,'')='' AND NOT COALESCE(sub.has_submission,FALSE)))::int AS missing_assignments
                    FROM class_assignments a
                    LEFT JOIN assignment_submissions sub ON sub.assignment_id=a.id AND sub.enrollment_id=e.id
                    WHERE a.class_id=e.class_id
                ) homework
                CROSS JOIN LATERAL (
                    SELECT COUNT(*) FILTER (WHERE ar.status IN ('Present','Late'))::int AS attended_sessions,
                           COUNT(*) FILTER (WHERE ar.status IN ('Excused','Unexcused'))::int AS absent_sessions
                    FROM attendance_records ar
                    JOIN class_sessions s ON s.id=ar.session_id AND s.class_id=e.class_id
                    WHERE ar.class_id=e.class_id AND ar.enrollment_id=e.id AND s.session_status<>'cancelled'
                ) attendance
                LEFT JOIN official_exam_grades mid ON mid.class_id=e.class_id AND mid.enrollment_id=e.id AND mid.category='MID'
                LEFT JOIN official_exam_grades fin ON fin.class_id=e.class_id AND fin.enrollment_id=e.id AND fin.category='FINAL'
                WHERE e.class_id=? AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED'
                ORDER BY full_name, e.id
                """).param(classId).query(ClassProgressStudent.class).list();
    }

    public Optional<SessionOwner> findSessionOwner(UUID sessionId) {
        return jdbc.sql("""
                SELECT s.id AS session_id, s.class_id, c.teacher_id
                FROM class_sessions s JOIN classes c ON c.id=s.class_id
                WHERE s.id=? AND c.approval_status='APPROVED' AND c.status<>'cancelled'
                """).param(sessionId).query(SessionOwner.class).optional();
    }

    public List<AttendanceEntry> attendanceEntries(UUID classId, UUID sessionId) {
        return jdbc.sql("""
                SELECT e.id AS enrollment_id, e.student_id,
                       COALESCE(NULLIF(sp.student_code,''), NULLIF(l.student_code,''), '') AS student_code,
                       COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       COALESCE(ar.status,'') AS status, COALESCE(ar.note,'') AS note, ar.version
                FROM enrollments e
                LEFT JOIN student_profiles sp ON sp.id=e.student_id
                LEFT JOIN leads l ON l.id=e.lead_id
                LEFT JOIN attendance_records ar ON ar.session_id=:sessionId AND ar.enrollment_id=e.id
                WHERE e.class_id=:classId AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED'
                ORDER BY COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), ''), e.id
                """).param("classId", classId).param("sessionId", sessionId).query(AttendanceEntry.class).list();
    }

    public Optional<EnrollmentRef> findClassEnrollment(UUID classId, UUID enrollmentId) {
        return jdbc.sql("""
                SELECT e.id AS enrollment_id, e.student_id, e.class_id, e.course_id, e.branch_id,
                       e.combo_id, e.commitment_status AS commitment
                FROM enrollments e
                WHERE e.id=? AND e.class_id=? AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED'
                FOR SHARE OF e
                """).params(enrollmentId, classId).query(EnrollmentRef.class).optional();
    }

    public Optional<AttendanceRecordState> lockAttendance(UUID sessionId, UUID enrollmentId) {
        return jdbc.sql("""
                SELECT id, status, note, version FROM attendance_records
                WHERE session_id=? AND enrollment_id=? FOR UPDATE
                """).params(sessionId, enrollmentId).query(AttendanceRecordState.class).optional();
    }

    public UUID insertAttendance(UUID classId, UUID sessionId, UUID enrollmentId, UUID studentId, String status,
            String note, UUID teacherId) {
        return jdbc.sql("""
                INSERT INTO attendance_records(class_id, session_id, enrollment_id, student_id, status, note, recorded_by_teacher_id)
                VALUES (?,?,?,?,?,?,?) RETURNING id
                """).params(classId, sessionId, enrollmentId, studentId, status, note, teacherId)
                .query(UUID.class).single();
    }

    public void updateAttendance(UUID id, String status, String note, UUID teacherId) {
        jdbc.sql("""
                UPDATE attendance_records SET status=?, note=?, recorded_by_teacher_id=?, version=version+1
                WHERE id=?
                """).params(status, note, teacherId, id).update();
    }

    public void logAttendanceChange(UUID attendanceId, UUID sessionId, UUID enrollmentId, String oldStatus,
            String newStatus, String oldNote, String newNote, UUID actorUserId) {
        jdbc.sql("""
                INSERT INTO attendance_audit_logs(attendance_id, session_id, enrollment_id, old_status, new_status,
                    old_note, new_note, changed_by_user_id)
                VALUES (?,?,?,?,?,?,?,?)
                """).params(attendanceId, sessionId, enrollmentId, oldStatus, newStatus, oldNote, newNote, actorUserId)
                .update();
    }

    public List<ClassAssignment> assignments(UUID classId) {
        return jdbc.sql("""
                SELECT a.id AS assignment_id, a.class_id, a.assignment_number, a.rich_content,
                       (SELECT count(*)::int FROM assignment_submissions s JOIN enrollments e ON e.id=s.enrollment_id
                        WHERE s.assignment_id=a.id AND e.class_id=a.class_id
                          AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED') AS assigned_count,
                       a.version
                FROM class_assignments a
                WHERE a.class_id=?
                ORDER BY a.assignment_number DESC, a.created_at DESC
                """).param(classId).query(ClassAssignment.class).list();
    }

    public int enrolledCount(UUID classId) {
        return jdbc.sql("""
                SELECT count(*)::int FROM enrollments
                WHERE class_id=? AND registration_status='ENROLLED' AND academic_status<>'TRANSFERRED'
                """).param(classId).query(Integer.class).single();
    }

    public boolean assignmentInClass(UUID classId, UUID assignmentId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM class_assignments WHERE id=? AND class_id=?)")
                .params(assignmentId, classId).query(Boolean.class).single();
    }

    public List<SubmissionRosterItem> submissionRoster(UUID classId, UUID assignmentId) {
        return jdbc.sql("""
                SELECT e.id AS enrollment_id, e.student_id,
                       COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       COALESCE(sub.has_submission, FALSE) AS has_submission,
                       sub.submission_url, COALESCE(sub.grade_status,'') AS grade_status,
                       COALESCE(sub.teacher_comment,'') AS comment, COALESCE(sub.version, 1) AS version
                FROM enrollments e
                LEFT JOIN student_profiles sp ON sp.id=e.student_id
                LEFT JOIN leads l ON l.id=e.lead_id
                LEFT JOIN assignment_submissions sub ON sub.assignment_id=:assignmentId AND sub.enrollment_id=e.id
                WHERE e.class_id=:classId AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED'
                ORDER BY COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), ''), e.id
                """).param("classId", classId).param("assignmentId", assignmentId)
                .query(SubmissionRosterItem.class).list();
    }

    public Optional<SubmissionRosterItem> findSubmissionItem(UUID assignmentId, UUID enrollmentId) {
        return jdbc.sql("""
                SELECT e.id AS enrollment_id, e.student_id,
                       COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       COALESCE(sub.has_submission, FALSE) AS has_submission,
                       sub.submission_url, COALESCE(sub.grade_status,'') AS grade_status,
                       COALESCE(sub.teacher_comment,'') AS comment, COALESCE(sub.version, 1) AS version
                FROM enrollments e
                LEFT JOIN student_profiles sp ON sp.id=e.student_id
                LEFT JOIN leads l ON l.id=e.lead_id
                LEFT JOIN assignment_submissions sub ON sub.assignment_id=:assignmentId AND sub.enrollment_id=e.id
                WHERE e.id=:enrollmentId
                """).param("assignmentId", assignmentId).param("enrollmentId", enrollmentId)
                .query(SubmissionRosterItem.class).optional();
    }

    public UUID insertAssignment(UUID classId, int assignmentNumber, String richContent, UUID teacherId) {
        return jdbc.sql("""
                INSERT INTO class_assignments(class_id, assignment_number, rich_content, created_by_teacher_id)
                VALUES (?,?,?,?) RETURNING id
                """).params(classId, assignmentNumber, richContent, teacherId).query(UUID.class).single();
    }

    public int seedSubmissionsForClass(UUID assignmentId, UUID classId) {
        return jdbc.sql("""
                INSERT INTO assignment_submissions(assignment_id, enrollment_id, student_id, has_submission,
                    grade_status, teacher_comment)
                SELECT :assignmentId, e.id, e.student_id, FALSE, '', ''
                FROM enrollments e
                WHERE e.class_id=:classId AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED'
                ON CONFLICT (assignment_id, enrollment_id) DO NOTHING
                """).param("assignmentId", assignmentId).param("classId", classId).update();
    }

    public Optional<AssignmentOwner> lockAssignment(UUID assignmentId) {
        return jdbc.sql("""
                SELECT a.id AS assignment_id, a.class_id, c.teacher_id, a.version
                FROM class_assignments a JOIN classes c ON c.id=a.class_id
                WHERE a.id=? AND c.approval_status='APPROVED' AND c.status<>'cancelled'
                FOR UPDATE OF a
                """).param(assignmentId).query(AssignmentOwner.class).optional();
    }

    public int updateAssignment(UUID assignmentId, int assignmentNumber, String richContent, int version) {
        return jdbc.sql("""
                UPDATE class_assignments SET assignment_number=?, rich_content=?, version=version+1
                WHERE id=? AND version=?
                """).params(assignmentNumber, richContent, assignmentId, version).update();
    }

    public Optional<ClassAssignment> findAssignment(UUID assignmentId) {
        return jdbc.sql("""
                SELECT a.id AS assignment_id, a.class_id, a.assignment_number, a.rich_content,
                       (SELECT count(*)::int FROM assignment_submissions s JOIN enrollments e ON e.id=s.enrollment_id
                        WHERE s.assignment_id=a.id AND e.class_id=a.class_id
                          AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED') AS assigned_count,
                       a.version
                FROM class_assignments a WHERE a.id=?
                """).param(assignmentId).query(ClassAssignment.class).optional();
    }

    public Optional<SubmissionState> lockSubmission(UUID assignmentId, UUID enrollmentId) {
        return jdbc.sql("""
                SELECT id, version FROM assignment_submissions
                WHERE assignment_id=? AND enrollment_id=? FOR UPDATE
                """).params(assignmentId, enrollmentId).query(SubmissionState.class).optional();
    }

    public void insertGradedSubmission(UUID assignmentId, UUID enrollmentId, UUID studentId, String gradeStatus,
            String comment, UUID teacherId) {
        jdbc.sql("""
                INSERT INTO assignment_submissions(assignment_id, enrollment_id, student_id, has_submission,
                    grade_status, teacher_comment, graded_by_teacher_id, graded_at)
                VALUES (?,?,?,FALSE,?,?,?,now())
                """).params(assignmentId, enrollmentId, studentId, gradeStatus, comment, teacherId).update();
    }

    public int updateGradedSubmission(UUID submissionId, String gradeStatus, String comment, UUID teacherId,
            int version) {
        return jdbc.sql("""
                UPDATE assignment_submissions
                SET grade_status=?, teacher_comment=?, graded_by_teacher_id=?, graded_at=now(), version=version+1
                WHERE id=? AND version=?
                """).params(gradeStatus, comment, teacherId, submissionId, version).update();
    }

    public List<ExamGradeRow> gradebook(UUID classId, ExamCategory category, boolean canCreate, boolean canUpdate) {
        return jdbc.sql("""
                SELECT g.id AS grade_id, e.id AS enrollment_id,
                       COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       :category AS category, to_jsonb(g)->>'exam_date' AS exam_date_text,
                       g.p1, g.p2, g.p3, g.p4, g.p5, g.p6, g.p7s, g.p7d,
                       g.listening_correct, g.reading_correct, g.listening_score, g.reading_score, g.total_score,
                       g.version
                FROM enrollments e
                LEFT JOIN student_profiles sp ON sp.id=e.student_id
                LEFT JOIN leads l ON l.id=e.lead_id
                LEFT JOIN official_exam_grades g ON g.class_id=:classId AND g.enrollment_id=e.id AND g.category=:category
                WHERE e.class_id=:classId AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED'
                ORDER BY COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), ''), e.id
                """).param("classId", classId).param("category", category.name())
                .query((rs, row) -> mapGradeRow(rs, canCreate, canUpdate)).list();
    }

    public Optional<ExamGradeRow> findGradeRow(UUID gradeId, boolean canUpdate) {
        return jdbc.sql("""
                SELECT g.id AS grade_id, g.enrollment_id,
                       COALESCE(NULLIF(sp.full_name,''), NULLIF(l.full_name,''), '') AS full_name,
                       g.category, to_jsonb(g)->>'exam_date' AS exam_date_text,
                       g.p1, g.p2, g.p3, g.p4, g.p5, g.p6, g.p7s, g.p7d,
                       g.listening_correct, g.reading_correct, g.listening_score, g.reading_score, g.total_score,
                       g.version
                FROM official_exam_grades g
                JOIN enrollments e ON e.id=g.enrollment_id
                LEFT JOIN student_profiles sp ON sp.id=e.student_id
                LEFT JOIN leads l ON l.id=e.lead_id
                WHERE g.id=?
                """).param(gradeId).query((rs, row) -> mapGradeRow(rs, canUpdate, canUpdate)).optional();
    }

    private static ExamGradeRow mapGradeRow(ResultSet rs, boolean canCreate, boolean canUpdate) throws SQLException {
        UUID gradeId = rs.getObject("grade_id", UUID.class);
        String examDateText = rs.getString("exam_date_text");
        LocalDate examDate = examDateText == null || examDateText.isBlank() ? null : LocalDate.parse(examDateText);
        PartBreakdown parts = gradeId == null ? null : new PartBreakdown(
                rs.getInt("p1"), rs.getInt("p2"), rs.getInt("p3"), rs.getInt("p4"),
                rs.getInt("p5"), rs.getInt("p6"), rs.getInt("p7s"), rs.getInt("p7d"));
        return new ExamGradeRow(gradeId, rs.getObject("enrollment_id", UUID.class), rs.getString("full_name"),
                rs.getString("category"), examDate, parts,
                rs.getObject("listening_correct", Integer.class), rs.getObject("reading_correct", Integer.class),
                rs.getObject("listening_score", Integer.class), rs.getObject("reading_score", Integer.class),
                rs.getObject("total_score", Integer.class), gradeId == null ? canCreate : canUpdate,
                rs.getObject("version", Integer.class));
    }

    public Optional<Integer> scaleListeningFromActiveTable(int rawCorrect) {
        return jdbc.sql("""
                SELECT r.listening_scaled_score
                FROM toeic_conversion_rows r
                JOIN toeic_conversion_tables t ON t.id=r.conversion_table_id
                WHERE t.status='active' AND r.raw_correct_count=?
                LIMIT 1
                """).param(rawCorrect).query(Integer.class).optional();
    }

    public Optional<Integer> scaleReadingFromActiveTable(int rawCorrect) {
        return jdbc.sql("""
                SELECT r.reading_scaled_score
                FROM toeic_conversion_rows r
                JOIN toeic_conversion_tables t ON t.id=r.conversion_table_id
                WHERE t.status='active' AND r.raw_correct_count=?
                LIMIT 1
                """).param(rawCorrect).query(Integer.class).optional();
    }

    public UUID insertGrade(UUID classId, UUID enrollmentId, UUID studentId, ExamCategory category, PartBreakdown parts,
            int listeningScore, int readingScore, UUID teacherId) {
        return jdbc.sql("""
                INSERT INTO official_exam_grades(class_id, enrollment_id, student_id, category,
                    p1, p2, p3, p4, p5, p6, p7s, p7d, listening_score, reading_score, updated_by_teacher_id)
                VALUES (:classId,:enrollmentId,:studentId,:category,
                    :p1,:p2,:p3,:p4,:p5,:p6,:p7s,:p7d,:lc,:rc,:teacherId)
                RETURNING id
                """).param("classId", classId).param("enrollmentId", enrollmentId).param("studentId", studentId)
                .param("category", category.name()).param("p1", parts.p1()).param("p2", parts.p2())
                .param("p3", parts.p3()).param("p4", parts.p4()).param("p5", parts.p5()).param("p6", parts.p6())
                .param("p7s", parts.p7s()).param("p7d", parts.p7d()).param("lc", listeningScore)
                .param("rc", readingScore).param("teacherId", teacherId).query(UUID.class).single();
    }

    public Optional<GradeState> lockGrade(UUID gradeId) {
        return jdbc.sql("""
                SELECT g.id AS grade_id, g.class_id, c.teacher_id, g.enrollment_id, g.category,
                       g.p1, g.p2, g.p3, g.p4, g.p5, g.p6, g.p7s, g.p7d, g.total_score, g.version
                FROM official_exam_grades g JOIN classes c ON c.id=g.class_id
                JOIN enrollments e ON e.id=g.enrollment_id AND e.class_id=g.class_id
                WHERE g.id=? AND c.approval_status='APPROVED' AND c.status<>'cancelled'
                  AND e.registration_status='ENROLLED' AND e.academic_status<>'TRANSFERRED'
                FOR UPDATE OF g FOR SHARE OF e
                """).param(gradeId).query(GradeState.class).optional();
    }

    public int updateGrade(UUID gradeId, PartBreakdown parts, int listeningScore, int readingScore, UUID teacherId,
            int version) {
        return jdbc.sql("""
                UPDATE official_exam_grades
                SET p1=:p1, p2=:p2, p3=:p3, p4=:p4, p5=:p5, p6=:p6, p7s=:p7s, p7d=:p7d,
                    listening_score=:lc, reading_score=:rc, updated_by_teacher_id=:teacherId, version=version+1
                WHERE id=:id AND version=:version
                """).param("p1", parts.p1()).param("p2", parts.p2()).param("p3", parts.p3()).param("p4", parts.p4())
                .param("p5", parts.p5()).param("p6", parts.p6()).param("p7s", parts.p7s()).param("p7d", parts.p7d())
                .param("lc", listeningScore).param("rc", readingScore).param("teacherId", teacherId)
                .param("id", gradeId).param("version", version).update();
    }

    public void logGradeChange(UUID gradeId, UUID actorUserId, String reason, PartBreakdown oldParts,
            PartBreakdown newParts, Integer oldTotal, int newTotal) {
        String oldJson = oldParts == null ? "{}" : json.writeValueAsString(oldParts);
        String newJson = json.writeValueAsString(newParts);
        jdbc.sql("""
                INSERT INTO grade_audit_logs(grade_id, changed_by_user_id, change_reason,
                    old_parts, new_parts, old_total_score, new_total_score)
                VALUES (?,?,?,CAST(? AS jsonb),CAST(? AS jsonb),?,?)
                """).params(gradeId, actorUserId, reason == null ? "" : reason.strip(),
                        oldJson, newJson, oldTotal, newTotal).update();
    }

    public boolean hasWaitingQueue(UUID enrollmentId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM placement_queue WHERE enrollment_id=? AND status='WAITING')")
                .param(enrollmentId).query(Boolean.class).single();
    }

    public Optional<Integer> coursePassingScore(UUID courseId) {
        return jdbc.sql("SELECT passing_score FROM courses WHERE id=?")
                .param(courseId).query((rs, row) -> rs.getObject("passing_score", Integer.class))
                .optional().flatMap(Optional::ofNullable);
    }

    public Optional<UUID> nextComboCourse(UUID comboId, UUID currentCourseId) {
        return jdbc.sql("""
                SELECT nxt.course_id
                FROM course_combo_items cur
                JOIN course_combo_items nxt ON nxt.combo_id=cur.combo_id AND nxt.step_order>cur.step_order
                WHERE cur.combo_id=? AND cur.course_id=?
                ORDER BY nxt.step_order ASC LIMIT 1
                """).params(comboId, currentCourseId).query(UUID.class).optional();
    }

    public void enqueueAfterFinal(UUID enrollmentId, UUID studentId, String queueType, UUID targetCourseId,
            UUID desiredBranchId, String commitment) {
        jdbc.sql("""
                INSERT INTO placement_queue(enrollment_id, student_id, queue_type, target_course_id,
                    desired_branch_id, commitment_status, status)
                VALUES (?,?,?,?,?,?,'WAITING')
                """).params(enrollmentId, studentId, queueType, targetCourseId, desiredBranchId, commitment).update();
    }
}
