package englishcenter.modules.website.repository;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.LinkedHashMap;
import org.springframework.jdbc.core.RowCallbackHandler;
import java.util.UUID;

import englishcenter.modules.student.repository.EnrollmentSql;
import englishcenter.modules.website.dto.WebsiteDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class WebsiteRepository {
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private final JdbcClient jdbc;

    private final Clock clock;

    public WebsiteRepository(JdbcClient jdbc, Clock clock) {
        this.clock = clock;
        this.jdbc = jdbc;
    }

    public SiteMedia siteMedia() {
        var assets = new LinkedHashMap<String, String>();
        // Only expose the curated slots, never the rest of the upload library.
        jdbc.sql("""
                SELECT DISTINCT ON (slot) slot, public_url
                FROM (SELECT split_part(storage_key, '/', 2) AS slot, public_url, created_at, id
                      FROM media_assets WHERE storage_key LIKE 'site/%' AND content_bytes IS NOT NULL) m
                WHERE slot IN ('home-test','part1-image','part1-audio','flower-shelf','flower-bed','sunflower','seedling')
                ORDER BY slot, created_at DESC, id
                """).query((RowCallbackHandler) rs ->
                        assets.put(rs.getString("slot"), rs.getString("public_url")));
        return jdbc.sql("""
                SELECT t.slug, t.title FROM toeic_tests t
                JOIN toeic_test_versions v ON v.test_id=t.id AND v.version_number=t.active_version_number
                WHERE t.code='ETS-2026-TEST-01' AND t.status='published' AND v.is_published
                """).query((rs, i) -> new SiteMedia(assets, rs.getString("slug"), rs.getString("title")))
                .optional().orElseGet(() -> new SiteMedia(assets, null, null));
    }

    public List<ScheduleSlotDto> slots() {
        return jdbc.sql("""
                SELECT id, label, study_days, start_time, end_time FROM schedule_slots
                WHERE is_active ORDER BY display_order, id
                """).query((rs, i) -> new ScheduleSlotDto(rs.getString("id"), rs.getString("label"),
                        rs.getString("study_days"), TIME.format(rs.getObject("start_time", LocalTime.class)),
                        TIME.format(rs.getObject("end_time", LocalTime.class)))).list();
    }

    public List<PublicScheduleClassDto> schedules(UUID branchId, UUID courseId, Integer month, Integer year) {
        String sql = """
                SELECT c.id, c.class_code, c.course_id,
                       COALESCE(NULLIF(k.schedule_title, ''), k.name) AS course_name,
                       k.schedule_subtitle AS course_subtitle,
                       c.branch_id, b.name AS branch_name, b.short_label AS branch_short_label,
                       c.study_mode, c.start_date, c.schedule_slot_id,
                       s.label AS schedule_label, s.study_days, s.start_time, s.end_time,
                       c.room_label, c.capacity,
                       seats.enrolled_count,
                       CASE WHEN c.status IN ('cancelled','completed') THEN c.status
                            WHEN c.start_date<=:today OR c.teaching_status<>'UPCOMING' THEN 'ongoing'
                            WHEN seats.enrolled_count>=c.capacity THEN 'full'
                            ELSE c.status END AS status
                FROM classes c
                JOIN courses k ON k.id=c.course_id AND k.status='ACTIVE'
                JOIN branches b ON b.id=c.branch_id AND b.is_active AND b.show_in_schedule
                JOIN schedule_slots s ON s.id=c.schedule_slot_id AND s.is_active
                CROSS JOIN LATERAL (
                    SELECT count(*) AS enrolled_count FROM enrollments e
                    WHERE e.class_id=c.id AND e.registration_status='ENROLLED'
                ) seats
                WHERE c.is_published_on_web AND c.approval_status='APPROVED'
                  AND (c.recruitment_status='OPEN' OR c.start_date<=:today OR c.status IN ('ongoing','completed','cancelled'))
                """;
        if (branchId != null) sql += " AND c.branch_id=:branchId";
        if (courseId != null) sql += " AND c.course_id=:courseId";
        if (month != null) sql += " AND EXTRACT(MONTH FROM c.start_date)=:month";
        if (year != null) sql += " AND EXTRACT(YEAR FROM c.start_date)=:year";
        var query = jdbc.sql(sql + " ORDER BY c.start_date, s.display_order, c.class_code");
        query.param("today", LocalDate.now(clock));
        if (branchId != null) query.param("branchId", branchId);
        if (courseId != null) query.param("courseId", courseId);
        if (month != null) query.param("month", month);
        if (year != null) query.param("year", year);
        return query.query((rs, i) -> new PublicScheduleClassDto(
                rs.getObject("id", UUID.class),
                rs.getString("class_code"),
                rs.getObject("course_id", UUID.class),
                rs.getString("course_name"),
                rs.getString("course_subtitle"),
                rs.getObject("branch_id", UUID.class),
                rs.getString("branch_name"),
                rs.getString("branch_short_label"),
                rs.getString("study_mode"),
                rs.getObject("start_date", LocalDate.class),
                rs.getString("schedule_slot_id"),
                rs.getString("schedule_label"),
                rs.getString("study_days"),
                TIME.format(rs.getObject("start_time", LocalTime.class)),
                TIME.format(rs.getObject("end_time", LocalTime.class)),
                rs.getString("room_label"),
                rs.getInt("capacity"),
                rs.getInt("enrolled_count"),
                rs.getString("status"))).list();
    }

    public record LeadResult(boolean studying, boolean created) {}

    public LeadResult insertLead(UUID id, UUID studentId, PublicConsultationRequest input) {
        // Kiểm tra cả khách chưa đăng nhập và lượt ghi danh mới chỉ có hồ sơ Sale.
        return jdbc.sql("""
                WITH studying AS (
                    SELECT 1 FROM enrollments e JOIN classes c ON c.id=e.class_id
                    LEFT JOIN leads l ON l.id=e.lead_id
                    LEFT JOIN student_profiles p ON p.id=COALESCE(e.student_id, l.linked_student_id)
                    LEFT JOIN user_accounts u ON u.id=p.user_id
                    WHERE %s AND (p.id=? OR EXISTS (
                        SELECT 1 FROM (VALUES (p.phone,p.email), (u.phone,u.email), (l.phone,l.email)) contact(phone,email)
                        WHERE lower(btrim(contact.email))=NULLIF(?, '')
                           OR regexp_replace(regexp_replace(contact.phone, '[[:space:]().-]', '', 'g'),
                                             '^([+]84|84(?=[0-9]{9}$))', '0')=?
                    ))
                ), created AS (
                INSERT INTO leads(id, full_name, phone, email, school_or_work, facebook_url, purpose, current_level,
                    target_score_text, interested_course_id, interested_course_label, preferred_branch_id,
                    preferred_contact_time, note, bucket)
                SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, c.id, COALESCE(c.name, ?), b.id, ?, ?, 'WEB_UNASSIGNED'
                FROM (SELECT CAST(? AS UUID) AS course_id, CAST(? AS UUID) AS branch_id) x
                LEFT JOIN courses c ON c.id=x.course_id AND c.status='ACTIVE'
                LEFT JOIN branches b ON b.id=x.branch_id AND b.is_active
                WHERE (x.course_id IS NULL OR c.id IS NOT NULL)
                  AND (x.branch_id IS NULL OR b.id IS NOT NULL)
                  AND NOT EXISTS (SELECT 1 FROM studying)
                RETURNING id
                )
                SELECT EXISTS (SELECT 1 FROM studying) AS studying, EXISTS (SELECT 1 FROM created) AS created
                """.formatted(EnrollmentSql.STUDYING)).params(studentId, input.email(), input.phone(),
                        id, input.fullName(), input.phone(), input.email(), input.schoolOrWork(),
                        input.facebookUrl(), input.purpose(), input.currentLevel(), input.targetScoreText(),
                        input.interestedCourseLabel(), input.preferredContactTime(), input.note(),
                        input.interestedCourseId(), input.preferredBranchId()).query(LeadResult.class).single();
    }
}
