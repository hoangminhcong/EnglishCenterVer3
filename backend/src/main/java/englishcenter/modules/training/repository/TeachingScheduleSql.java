package englishcenter.modules.training.repository;

final class TeachingScheduleSql {
    private TeachingScheduleSql() {}

    // Dùng chung cho lịch dự kiến và khi giáo vụ tạo buổi học. Thứ Việt Nam bắt đầu từ 2.
    static final String PLANNED_DATES = """
            SELECT c.start_date + d AS session_date, row_number() OVER (ORDER BY d) AS n
            FROM generate_series(0, k.sessions_count * 7 - 1) AS offsets(d)
            WHERE strpos(split_part(s.id, '-', 1), (extract(isodow FROM c.start_date + d)::int + 1)::text)>0
            ORDER BY d LIMIT k.sessions_count
            """;

    // Truy vấn LATERAL cho lớp c, khóa học k, ca s. Lịch đã tạo có thể đã đổi ngày hoặc hủy buổi.
    static final String FIRST_CONFLICT = """
            SELECT other.class_code, candidate.session_date
            FROM (
                SELECT x.session_date FROM class_sessions x
                WHERE x.class_id=c.id AND x.session_status<>'cancelled'
                UNION ALL
                SELECT planned.session_date FROM LATERAL (
            """ + PLANNED_DATES + """
                ) planned
                WHERE c.approval_status='PENDING'
                  AND NOT EXISTS (SELECT 1 FROM class_sessions x WHERE x.class_id=c.id)
            ) candidate
            JOIN class_sessions y ON y.session_date=candidate.session_date AND y.session_status<>'cancelled'
            JOIN classes other ON other.id=y.class_id AND other.id<>c.id
                AND other.teacher_id=:teacher AND other.status<>'cancelled'
            JOIN schedule_slots t ON t.id=other.schedule_slot_id
                AND s.start_time<t.end_time AND t.start_time<s.end_time
            ORDER BY candidate.session_date, other.class_code LIMIT 1
            """;
}
