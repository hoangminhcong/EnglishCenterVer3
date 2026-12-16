package englishcenter.modules.training.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.training.dto.TrainingDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AcademicRepository {
    private final JdbcClient jdbc;

    public AcademicRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record ClassState(int version, boolean approved, boolean available, String scheduleId, int sessionsCount) {}

    public Optional<UUID> createClass(CreateClass input, UUID userId) {
        return jdbc.sql("""
                INSERT INTO classes (class_code, course_id, branch_id, schedule_slot_id, study_mode, room_label,
                                     start_date, capacity, created_by_user_id)
                SELECT 'EC-' || upper(left(replace(gen_random_uuid()::text,'-',''),12)), k.id, b.id, s.id,
                       b.study_mode, ?, ?, ?, ?
                FROM courses k, branches b, schedule_slots s
                WHERE k.id=? AND k.status='ACTIVE' AND b.id=? AND b.is_active AND s.id=? AND s.is_active
                RETURNING id
                """).params(input.roomLabel() == null ? "" : input.roomLabel().strip(), input.startDate(),
                        input.capacity() == null ? 18 : input.capacity(), userId, input.courseId(), input.branchId(),
                        input.scheduleId().strip()).query(UUID.class).optional();
    }

    // Mọi thao tác nộp và duyệt đơn đều khóa lớp trước khi đọc các đơn của lớp đó.
    public Optional<ClassState> lockClass(UUID id) {
        return jdbc.sql("""
                SELECT c.version, c.approval_status='APPROVED' AS approved,
                       (c.teacher_id IS NULL AND c.approval_status<>'REJECTED' AND k.status='ACTIVE'
                        AND b.is_active AND s.is_active AND c.status NOT IN ('completed','cancelled')
                        AND c.teaching_status<>'COMPLETED') AS available,
                       s.id AS schedule_id, k.sessions_count
                FROM classes c JOIN courses k ON k.id=c.course_id
                JOIN branches b ON b.id=c.branch_id JOIN schedule_slots s ON s.id=c.schedule_slot_id
                WHERE c.id=? FOR UPDATE OF c FOR SHARE OF k,b,s
                """).param(id).query(ClassState.class).optional();
    }

    public Optional<Application> submit(UUID teacher, TeachingRequest request) {
        return jdbc.sql("""
                INSERT INTO teacher_class_applications(class_id, teacher_id, note) VALUES (?, ?, ?)
                ON CONFLICT (class_id, teacher_id) DO NOTHING RETURNING id, class_id, status
                """).params(request.classId(), teacher, request.note() == null ? "" : request.note().strip())
                .query(Application.class).optional();
    }

    public boolean hasPending(UUID classId) {
        return jdbc.sql("""
                SELECT EXISTS(SELECT 1 FROM teacher_class_applications WHERE class_id=? AND status='PENDING')
                """).param(classId).query(Boolean.class).single();
    }

    public Optional<UUID> lockApplicant(UUID classId, UUID applicationId) {
        return jdbc.sql("""
                SELECT p.id FROM teacher_class_applications a
                JOIN employee_profiles p ON a.teacher_id=p.id
                JOIN user_accounts u ON u.id=p.user_id AND u.status='ACTIVE'
                JOIN user_role_assignments ra ON ra.user_id=u.id JOIN roles r ON r.id=ra.role_id AND r.code='TEACHER'
                WHERE a.id=? AND a.class_id=? AND a.status='PENDING'
                FOR UPDATE OF p,a FOR SHARE OF u,ra
                """).params(applicationId, classId).query(UUID.class).optional();
    }

    public void review(UUID classId, UUID applicationId, UUID reviewer) {
        jdbc.sql("""
                UPDATE teacher_class_applications SET status=CASE WHEN id=? THEN 'APPROVED' ELSE 'REJECTED' END,
                       reviewed_by_user_id=?, reviewed_at=now()
                WHERE class_id=? AND status='PENDING'
                """).params(applicationId, reviewer, classId).update();
    }

    public int generateSessions(UUID classId, int count, String days) {
        // Mã ca dùng thứ Việt Nam (2..7). Chỉ lấy ngày học từ ngày khai giảng trở đi.
        return jdbc.sql("""
                WITH dates AS (
                    SELECT c.id, c.course_id, c.start_date + d AS lesson_date, row_number() OVER (ORDER BY d) AS n
                    FROM classes c CROSS JOIN generate_series(0, :weeks * 7 - 1) AS offsets(d)
                    WHERE c.id=:id AND strpos(:days, (extract(isodow FROM c.start_date + d)::int + 1)::text)>0
                    ORDER BY d LIMIT :count
                )
                INSERT INTO class_sessions(class_id, syllabus_session_id, session_number, session_date,
                                           topic_title, content, activity_type)
                SELECT d.id, l.id, d.n, d.lesson_date, COALESCE(l.title,''), COALESCE(l.content,''),
                       COALESCE(l.activity_type,'class')
                FROM dates d LEFT JOIN course_syllabus_sessions l ON l.course_id=d.course_id AND l.session_number=d.n
                ON CONFLICT (class_id, session_number) DO NOTHING
                """).param("id", classId).param("count", count).param("days", days)
                .param("weeks", Math.ceilDiv(count, days.length())).update();
    }

    public boolean conflictingSchedule(UUID classId, UUID teacherId) {
        return jdbc.sql("""
                SELECT EXISTS (
                    SELECT 1 FROM class_sessions x JOIN classes c ON c.id=x.class_id
                    JOIN schedule_slots s ON s.id=c.schedule_slot_id
                    JOIN class_sessions y ON y.session_date=x.session_date AND y.class_id<>x.class_id
                    JOIN classes other ON other.id=y.class_id AND other.teacher_id=?
                    JOIN schedule_slots t ON t.id=other.schedule_slot_id
                    WHERE c.id=? AND other.status<>'cancelled' AND x.session_status<>'cancelled'
                    AND y.session_status<>'cancelled' AND s.start_time<t.end_time AND t.start_time<s.end_time)
                """).params(teacherId, classId).query(Boolean.class).single();
    }

    public int approve(UUID classId, UUID teacherId, int version) {
        return jdbc.sql("""
                UPDATE classes SET approval_status='APPROVED', teacher_id=:teacher,
                    recruitment_status=CASE WHEN approval_status='PENDING' THEN 'OPEN' ELSE recruitment_status END,
                    status=CASE WHEN status='upcoming' AND approval_status='PENDING' THEN 'open' ELSE status END,
                    end_date=(SELECT max(session_date) FROM class_sessions WHERE class_id=:id), version=version+1
                WHERE id=:id AND version=:version AND teacher_id IS NULL
                """).param("teacher", teacherId).param("id", classId).param("version", version).update();
    }

    public boolean assigned(UUID teacher, UUID classId) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM classes WHERE id=? AND teacher_id=?
                               AND approval_status='APPROVED' AND status<>'cancelled')
                """).params(classId, teacher).query(Boolean.class).single();
    }

    public List<TeacherSession> schedule(UUID teacher, LocalDate start, LocalDate end) {
        return sessions(teacher, start, end, null, null, null);
    }

    public List<TeacherSession> sessions(UUID teacher, LocalDate start, LocalDate end, UUID classId,
                                         TeachingStatus status, String search) {
        String sql = """
                SELECT x.id AS session_id, c.id AS class_id, c.class_code, k.name AS course_name,
                       x.session_number, x.session_date AS date, to_char(s.start_time,'HH24:MI') AS time,
                       s.label AS schedule_label, c.room_label, x.topic_title AS topic, x.content
                FROM class_sessions x JOIN classes c ON c.id=x.class_id
                JOIN courses k ON k.id=c.course_id JOIN schedule_slots s ON s.id=c.schedule_slot_id
                WHERE c.teacher_id=:teacher AND c.approval_status='APPROVED' AND c.status<>'cancelled'
                  AND x.session_status<>'cancelled'
                """;
        var args = new java.util.HashMap<String, Object>();
        args.put("teacher", teacher);
        if (classId != null) {
            sql += " AND c.id=:class";
            args.put("class", classId);
        }
        if (start != null) {
            sql += " AND x.session_date>=:start AND x.session_date<:end";
            args.put("start", start);
            args.put("end", end);
        }
        if (status != null) {
            sql += " AND c.teaching_status=:status";
            args.put("status", status.name());
        }
        if (search != null && !search.isBlank()) {
            sql += " AND strpos(lower(concat_ws(' ',x.session_number,x.topic_title,x.content)),lower(:q))>0";
            args.put("q", search.strip());
        }
        return jdbc.sql(sql + " ORDER BY x.session_date,s.start_time,c.class_code,x.session_number")
                .params(args).query(TeacherSession.class).list();
    }
}
