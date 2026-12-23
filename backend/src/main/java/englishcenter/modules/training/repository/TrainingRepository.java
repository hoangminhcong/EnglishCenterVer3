package englishcenter.modules.training.repository;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.training.dto.TrainingDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class TrainingRepository {
    private static final String CLASS_ROWS = """
            FROM classes c
            JOIN courses k ON k.id=c.course_id
            JOIN branches b ON b.id=c.branch_id
            JOIN schedule_slots s ON s.id=c.schedule_slot_id
            CROSS JOIN LATERAL (
                SELECT count(*)::int AS occupancy FROM enrollments e
                WHERE e.class_id=c.id AND e.registration_status='ENROLLED'
            ) seats
            CROSS JOIN LATERAL (
                SELECT CASE WHEN c.status='open' AND seats.occupancy>=c.capacity THEN 'full'
                            ELSE c.status END AS status,
                       CASE WHEN c.start_date<=:today OR c.teaching_status<>'UPCOMING'
                                 OR c.status IN ('ongoing','completed','cancelled') THEN 'CLOSED'
                            ELSE c.recruitment_status END AS recruitment_status
            ) effective
            """;
    private static final String RECRUITING = """
            c.approval_status='APPROVED' AND effective.recruitment_status='OPEN'
            AND c.status NOT IN ('completed','cancelled') AND c.teaching_status<>'COMPLETED'
            AND k.status='ACTIVE' AND b.is_active AND s.is_active
            """;

    private static final String TEACHER = """
            LEFT JOIN employee_profiles t ON t.id=COALESCE(c.teacher_id,app.teacher_id)
            LEFT JOIN user_accounts u ON u.id=t.user_id
            """;
    private static final String UNASSIGNED = """
            c.teacher_id IS NULL AND c.approval_status IN ('PENDING','APPROVED')
            AND c.status NOT IN ('completed','cancelled') AND c.teaching_status<>'COMPLETED'
            AND k.status='ACTIVE' AND b.is_active AND s.is_active
            """;

    private final JdbcClient jdbc;

    private final Clock clock;

    public TrainingRepository(JdbcClient jdbc, Clock clock) {
        this.clock = clock;
        this.jdbc = jdbc;
    }

    public List<CenterClass> classes(ClassFilter filter) {
        return list(filter, new View(null, null, false, null, false, null, null));
    }

    public List<CenterClass> supervision(SupervisionFilter filter) {
        return list(new ClassFilter(filter.courseId(), filter.branchId(), null, null, null, null, null, filter.q()),
                new View(filter, null, false, null, false, null, null));
    }

    public List<CenterClass> academicClasses(ClassFilter filter, boolean approvals, boolean canApprove) {
        return list(filter, new View(null, null, approvals, null, canApprove, null, null));
    }

    public CenterClass findClass(UUID id) {
        return list(new ClassFilter(null, null, null, null, null, null, null, null),
                new View(null, id, false, null, false, null, null)).getFirst();
    }

    public List<CenterClass> openClasses(UUID teacher, int month, int year, boolean canApply) {
        return list(new ClassFilter(null, null, null, null, month, year, null, null),
                new View(null, null, false, teacher, canApply, null, null));
    }

    private record View(SupervisionFilter supervision, UUID id, boolean approvals, UUID applicant, boolean canAct,
                        UUID assignedTeacher, TeachingStatus teachingStatus) {}

    public List<CenterClass> assignedClasses(UUID teacher, TeachingStatus status, String q) {
        return list(new ClassFilter(null, null, null, null, null, null, null, q),
                new View(null, null, false, null, false, teacher, status));
    }

    private List<CenterClass> list(ClassFilter filter, View view) {
        var supervision = view.supervision();
        String applicationFields = view.applicant() == null
                ? "NULL AS conflict_class_code, NULL AS conflict_date, FALSE AS can_apply,"
                : """
                  clash.class_code AS conflict_class_code, clash.session_date AS conflict_date,
                  (:apply AND app.id IS NULL AND clash.class_code IS NULL) AS can_apply,
                  """;
        String sql = """
                SELECT c.id, c.id AS class_id, c.class_code, c.course_id, k.name AS course_name,
                       c.branch_id, b.name AS branch_name, c.study_mode, c.schedule_slot_id AS schedule_id,
                       s.label AS schedule_label, s.study_days AS schedule_days,
                       to_char(s.start_time,'HH24:MI') || '–' || to_char(s.end_time,'HH24:MI') AS time_slot,
                       c.room_label, t.id AS teacher_id, t.employee_code AS teacher_code, u.full_name AS teacher_name,
                       c.start_date, c.end_date, c.capacity, seats.occupancy AS enrolled_count,
                       progress.completed_sessions, COALESCE(NULLIF(progress.total_sessions,0),k.sessions_count) AS total_sessions,
                       attendance.attendance_count, attendance.attendance_rate_percent,
                       COALESCE((SELECT avg(CASE WHEN x.has_submission THEN 100 ELSE 0 END)
                                 FROM assignment_submissions x JOIN class_assignments a ON a.id=x.assignment_id
                                 WHERE a.class_id=c.id),0) AS homework_completion_percent,
                       effective.status, c.approval_status, effective.recruitment_status, c.teaching_status,
                       app.id AS application_id, app.status AS request_status,
                """ + applicationFields + """
                       (:approve AND (c.approval_status='PENDING' OR app.id IS NOT NULL)) AS can_approve,
                       c.is_published_on_web AS is_published, c.version
                """ + CLASS_ROWS + """
                CROSS JOIN LATERAL (
                    SELECT count(*) FILTER (WHERE x.session_status='completed') AS completed_sessions,
                           count(*) AS total_sessions
                    FROM class_sessions x WHERE x.class_id=c.id
                ) progress
                CROSS JOIN LATERAL (
                    SELECT count(*)::int AS attendance_count,
                           COALESCE(avg(CASE WHEN a.status IN ('Present','Late') THEN 100 ELSE 0 END),0)
                               AS attendance_rate_percent
                    FROM attendance_records a WHERE a.class_id=c.id
                ) attendance
                """ + " LEFT JOIN teacher_class_applications app ON app.class_id=c.id AND ";
        var args = new HashMap<String, Object>();
        args.put("today", LocalDate.now(clock));
        args.put("approve", view.approvals() && view.canAct());
        if (view.applicant() != null) {
            sql += "app.teacher_id=:teacher " + TEACHER
                    + " LEFT JOIN LATERAL (" + TeachingScheduleSql.FIRST_CONFLICT + ") clash ON TRUE WHERE " + UNASSIGNED;
            args.put("apply", view.canAct());
            args.put("teacher", view.applicant());
        } else if (view.approvals()) {
            sql += "app.status='PENDING' " + TEACHER + " WHERE " + UNASSIGNED
                    + " AND (c.approval_status='PENDING' OR app.id IS NOT NULL)";
        } else {
            sql += "FALSE " + TEACHER + " WHERE TRUE";
        }
        if (view.id() != null) {
            sql += " AND c.id=:classId";
            args.put("classId", view.id());
        }
        if (view.assignedTeacher() != null) {
            sql += " AND c.teacher_id=:owner AND c.approval_status='APPROVED' AND c.status<>'cancelled'";
            args.put("owner", view.assignedTeacher());
        }
        if (view.teachingStatus() != null) {
            sql += " AND c.teaching_status=:teaching";
            args.put("teaching", view.teachingStatus().name());
        }
        if (supervision != null && supervision.status() != null) {
            sql += " AND effective.status=:classStatus";
            args.put("classStatus", supervision.status().name());
        }
        if (supervision != null && supervision.studyMode() != null) {
            sql += " AND c.study_mode=:mode";
            args.put("mode", supervision.studyMode().name());
        }
        if (filter.courseId() != null) {
            sql += " AND c.course_id=:course";
            args.put("course", filter.courseId());
        }
        if (filter.branchId() != null) {
            sql += " AND c.branch_id=:branch";
            args.put("branch", filter.branchId());
        }
        if (filter.scheduleId() != null && !filter.scheduleId().isBlank()) {
            sql += " AND (s.id=:slot OR split_part(s.id,'-',1)=:slot OR to_char(s.start_time,'HH24:MI')=:slot)";
            args.put("slot", filter.scheduleId().strip());
        }
        if (filter.recruitmentStatus() != null) {
            sql += " AND effective.recruitment_status=:status";
            args.put("status", filter.recruitmentStatus().name());
        }
        if (filter.month() != null) {
            sql += " AND EXTRACT(MONTH FROM c.start_date)=:month";
            args.put("month", filter.month());
        }
        if (filter.year() != null) {
            sql += " AND EXTRACT(YEAR FROM c.start_date)=:year";
            args.put("year", filter.year());
        }
        if (Boolean.TRUE.equals(filter.availableOnly())) {
            sql += " AND " + RECRUITING + " AND seats.occupancy<c.capacity";
        }
        if (filter.q() != null && !filter.q().isBlank()) {
            sql += " AND strpos(lower(concat_ws(' ',c.class_code,k.name,b.name,u.full_name,t.employee_code)), lower(:q))>0";
            args.put("q", filter.q().strip());
        }
        return jdbc.sql(sql + " ORDER BY c.start_date, c.class_code, c.id, app.created_at, app.id").params(args).query(CenterClass.class).list();
    }

    public List<PublicSchedule> publicSchedules() {
        String sql = """
                SELECT c.id, c.class_code, c.course_id, COALESCE(NULLIF(k.schedule_title,''),k.name) AS course_name,
                       k.schedule_subtitle AS course_subtitle, c.branch_id, b.name AS branch_name,
                       b.short_label AS branch_short_label, c.study_mode, c.start_date, c.schedule_slot_id,
                       s.label AS schedule_label, s.study_days, to_char(s.start_time,'HH24:MI') AS start_time,
                       to_char(s.end_time,'HH24:MI') AS end_time, c.room_label, c.capacity,
                       seats.occupancy AS enrolled_count, effective.status,
                       to_char(s.start_time,'HH24:MI') || '–' || to_char(s.end_time,'HH24:MI') AS time_slot,
                       c.is_published_on_web AS is_published, COALESCE(NULLIF(k.level_label,''),k.name) AS class_type_label
                """ + CLASS_ROWS + " WHERE c.is_published_on_web AND b.show_in_schedule AND " + RECRUITING
                + " ORDER BY c.start_date, s.display_order, c.class_code";
        return jdbc.sql(sql).param("today", LocalDate.now(clock)).query(PublicSchedule.class).list();
    }

    public Optional<RegistrationClass> registrationClass(UUID id, boolean lock) {
        // Đếm ở câu lệnh kế tiếp để thấy lượt ghi danh vừa commit trong lúc chờ khóa lớp.
        if (lock && jdbc.sql("SELECT id FROM classes WHERE id=? FOR UPDATE")
                .param(id).query(UUID.class).optional().isEmpty()) return Optional.empty();
        String sql = """
                SELECT c.id AS class_id, c.class_code, c.course_id, c.branch_id, b.name AS branch,
                       s.label AS schedule, u.full_name AS teacher, seats.occupancy, c.capacity,
                """ + RECRUITING + " AS recruiting " + CLASS_ROWS + """
                LEFT JOIN employee_profiles t ON t.id=c.teacher_id
                LEFT JOIN user_accounts u ON u.id=t.user_id
                WHERE c.id=:id
                """;
        return jdbc.sql(sql).param("id", id).param("today", LocalDate.now(clock)).query(RegistrationClass.class).optional();
    }
}
