package englishcenter.modules.reports.repository;

import java.time.LocalDate;
import java.util.*;

import englishcenter.modules.reports.dto.AdminReportDtos.TopTestRow;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AdminReportRepository {
    private final JdbcClient jdbc;

    public AdminReportRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record StudentCounts(int total, int studying, int waiting) {}
    public record StaffCounts(int totalStaff, int activeStaff, int totalTeachers, int activeTeachers) {}
    public record CourseCounts(int total, int active) {}
    public record ClassCounts(int nonCancelled, int ongoing, int openOrUpcoming, int completed) {}
    public record TestCounts(int total, int published, int totalAttempts) {}
    public record MonthlyEnrollmentStat(String ym, int count, long revenueVnd) {}
    public record CourseStudentStat(String courseCode, int enrolledCount) {}
    public record BranchAttendanceRow(String label, int markedCount, int presentOrLateCount) {}
    public record CollectionAttemptRow(String collectionGroup, int attempts) {}

    public StudentCounts studentCounts() {
        return jdbc.sql("""
                SELECT count(*)::int AS total,
                       count(*) FILTER (WHERE learning_status='STUDYING')::int AS studying,
                       count(*) FILTER (WHERE learning_status='WAITING_PLACEMENT')::int AS waiting
                FROM student_profiles
                """).query(StudentCounts.class).single();
    }

    public StaffCounts staffCounts() {
        return jdbc.sql("""
                SELECT count(DISTINCT u.id)::int AS total_staff,
                       count(DISTINCT u.id) FILTER (WHERE u.status='ACTIVE')::int AS active_staff,
                       count(DISTINCT u.id) FILTER (WHERE r.code='TEACHER')::int AS total_teachers,
                       count(DISTINCT u.id) FILTER (WHERE r.code='TEACHER' AND u.status='ACTIVE')::int AS active_teachers
                FROM user_accounts u
                JOIN user_role_assignments ura ON ura.user_id=u.id
                JOIN roles r ON r.id=ura.role_id
                WHERE u.portal_type='STAFF'
                """).query(StaffCounts.class).single();
    }

    public CourseCounts courseCounts() {
        return jdbc.sql("""
                SELECT count(*)::int AS total,
                       count(*) FILTER (WHERE status='ACTIVE')::int AS active
                FROM courses
                """).query(CourseCounts.class).single();
    }

    public ClassCounts classCounts() {
        return jdbc.sql("""
                SELECT count(*) FILTER (WHERE status<>'cancelled')::int AS non_cancelled,
                       count(*) FILTER (WHERE status='ongoing')::int AS ongoing,
                       count(*) FILTER (WHERE status IN ('open','upcoming','full'))::int AS open_or_upcoming,
                       count(*) FILTER (WHERE status='completed')::int AS completed
                FROM classes
                """).query(ClassCounts.class).single();
    }

    public TestCounts testCounts() {
        return jdbc.sql("""
                SELECT count(*)::int AS total,
                       count(*) FILTER (WHERE status='published')::int AS published,
                       COALESCE(SUM(attempts_count), 0)::int AS total_attempts
                FROM toeic_tests
                """).query(TestCounts.class).single();
    }

    public List<MonthlyEnrollmentStat> monthlyEnrollments(LocalDate fromDate, UUID branchId) {
        if (branchId != null) {
            return jdbc.sql("""
                    SELECT to_char(registered_at, 'YYYY-MM') AS ym,
                           count(*)::int AS count,
                           COALESCE(SUM(agreed_tuition_vnd), 0)::bigint AS revenue_vnd
                    FROM enrollments
                    WHERE registration_status='ENROLLED' AND academic_status<>'STOPPED'
                      AND registered_at>=? AND branch_id=?
                    GROUP BY to_char(registered_at, 'YYYY-MM')
                    """).params(fromDate, branchId).query(MonthlyEnrollmentStat.class).list();
        }
        return jdbc.sql("""
                SELECT to_char(registered_at, 'YYYY-MM') AS ym,
                       count(*)::int AS count,
                       COALESCE(SUM(agreed_tuition_vnd), 0)::bigint AS revenue_vnd
                FROM enrollments
                WHERE registration_status='ENROLLED' AND academic_status<>'STOPPED'
                  AND registered_at>=?
                GROUP BY to_char(registered_at, 'YYYY-MM')
                """).param(fromDate).query(MonthlyEnrollmentStat.class).list();
    }

    public List<CourseStudentStat> studentsByCourse() {
        return jdbc.sql("""
                SELECT k.code AS course_code,
                       count(e.id) FILTER (
                           WHERE e.registration_status='ENROLLED'
                             AND e.academic_status NOT IN ('TRANSFERRED','STOPPED')
                             AND c.status<>'cancelled'
                       )::int AS enrolled_count
                FROM courses k
                LEFT JOIN classes c ON c.course_id=k.id
                LEFT JOIN enrollments e ON e.class_id=c.id
                GROUP BY k.id, k.code, k.display_order
                ORDER BY k.display_order ASC, k.code ASC
                """).query(CourseStudentStat.class).list();
    }

    public List<BranchAttendanceRow> attendanceByBranch(UUID branchId) {
        String filter = branchId != null ? " AND b.id=:branchId" : "";
        var query = jdbc.sql("""
                SELECT COALESCE(NULLIF(b.short_label,''), b.name) AS label,
                       count(ar.id)::int AS marked_count,
                       count(ar.id) FILTER (WHERE ar.status IN ('Present','Late'))::int AS present_or_late_count
                FROM branches b
                LEFT JOIN classes c ON c.branch_id=b.id AND c.status<>'cancelled'
                LEFT JOIN attendance_records ar ON ar.class_id=c.id
                WHERE b.is_active=TRUE
                """ + filter + " GROUP BY b.id, b.short_label, b.name, b.display_order ORDER BY b.display_order ASC, b.name ASC");
        if (branchId != null) query = query.param("branchId", branchId);
        return query.query(BranchAttendanceRow.class).list();
    }

    public List<CollectionAttemptRow> attemptsByCollection() {
        return jdbc.sql("""
                SELECT COALESCE(NULLIF(trim(collection_group), ''), 'Bộ đề luyện thi') AS collection_group,
                       COALESCE(SUM(attempts_count), 0)::int AS attempts
                FROM toeic_tests
                GROUP BY COALESCE(NULLIF(trim(collection_group), ''), 'Bộ đề luyện thi')
                ORDER BY attempts DESC, collection_group ASC
                """).query(CollectionAttemptRow.class).list();
    }

    public List<TopTestRow> topTests() {
        return jdbc.sql("""
                SELECT t.id, t.code, t.title, t.attempts_count AS attempts,
                       COALESCE(
                           (SELECT v.total_questions FROM toeic_test_versions v
                            WHERE v.test_id=t.id
                            ORDER BY CASE WHEN v.version_number=t.active_version_number THEN 0 ELSE 1 END,
                                     v.version_number DESC
                            LIMIT 1),
                           0
                       )::int AS total_questions,
                       t.active_version_number AS version_number,
                       t.status
                FROM toeic_tests t
                ORDER BY t.attempts_count DESC, t.updated_at DESC
                """).query(TopTestRow.class).list();
    }
}
