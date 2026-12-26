package englishcenter.modules.training.repository;

public final class SyllabusSql {
    private SyllabusSql() {}

    static final String SAME_NAME = "lower(btrim(source.name)) = lower(btrim(k.name))";

    // k là khóa của lớp. Nếu dữ liệu cũ có nhiều giáo trình trùng tên, mỗi số buổi
    // chỉ lấy một bản mới nhất, không nhân đôi buổi hoặc phụ thuộc mã lớp.
    static final String FOR_COURSE = """
            SELECT DISTINCT ON (lesson.session_number) lesson.*
            FROM course_syllabus_sessions lesson JOIN courses source ON source.id=lesson.course_id
            WHERE %s AND lesson.session_number<=k.sessions_count
            ORDER BY lesson.session_number, lesson.updated_at DESC, lesson.id
            """.formatted(SAME_NAME);

    // Lịch cũ giữ nguyên dữ liệu gốc. Chỉ dùng nội dung riêng khi buổi chưa từng
    // gắn giáo trình, tránh lặp bài cũ sau khi giáo vụ đổi số buổi.
    public static final String FOR_SESSION = """
            LEFT JOIN LATERAL (
            %s
            ) lesson ON lesson.session_number=x.session_number
            CROSS JOIN LATERAL (
                SELECT COALESCE(lesson.title, CASE WHEN x.syllabus_session_id IS NULL THEN x.topic_title END, '') AS topic,
                       COALESCE(lesson.content, CASE WHEN x.syllabus_session_id IS NULL THEN x.content END, '') AS content,
                       COALESCE(lesson.activity_type, CASE WHEN x.syllabus_session_id IS NULL THEN x.activity_type END, 'class') AS activity_type
            ) plan
            """.formatted(FOR_COURSE);
}
