package englishcenter.modules.training.repository;

final class TeachingScheduleSql {
    private TeachingScheduleSql() {}

    // Danh sách duyệt và thao tác chốt đơn phải cùng kiểm tra tư cách giảng viên.
    static final String PENDING_APPLICATION = """
            JOIN teacher_class_applications app ON app.class_id=c.id AND app.status='PENDING'
            JOIN employee_profiles t ON t.id=app.teacher_id
            JOIN user_accounts u ON u.id=t.user_id AND u.status='ACTIVE' AND u.portal_type='STAFF'
            JOIN user_role_assignments ra ON ra.user_id=u.id
            JOIN roles r ON r.id=ra.role_id AND r.code='TEACHER'
            """;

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
