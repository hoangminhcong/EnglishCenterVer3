package englishcenter.modules.student.repository;

public final class EnrollmentSql {
    private EnrollmentSql() {}

    // Lịch sử khóa học vẫn có thể hiển thị khi học viên đã ngừng học hoặc bảo lưu.
    public static final String STUDYING = """
            e.registration_status='ENROLLED' AND e.academic_status='STUDYING'
            AND c.status NOT IN ('completed','cancelled') AND c.teaching_status<>'COMPLETED'
            """;
}
