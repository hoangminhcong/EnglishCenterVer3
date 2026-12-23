package englishcenter.modules.training.repository;

public final class EnrollmentSql {
    private EnrollmentSql() {}

    // Cùng tiêu chí cho Sale, xếp lớp và khả năng thao tác trên hàng đợi.
    // Các biểu thức truyền cho formatted là tên cột hoặc tham số SQL cố định.
    static final String OTHER_ACTIVE = """
            EXISTS (
                SELECT 1 FROM enrollments other JOIN classes oc ON oc.id=other.class_id
                LEFT JOIN leads ol ON ol.id=other.lead_id
                LEFT JOIN student_profiles os ON os.id=other.student_id
                WHERE other.id IS DISTINCT FROM %s AND other.registration_status='ENROLLED'
                  AND other.academic_status='STUDYING' AND oc.status NOT IN ('completed','cancelled')
                  AND oc.teaching_status<>'COMPLETED' AND (oc.end_date IS NULL OR oc.end_date>=:today)
                  AND (other.student_id=%s OR other.lead_id=%s
                       OR nullif(lower(btrim(%s)),'') IN (lower(btrim(ol.email)),lower(btrim(os.email))))
            )
            """;

    public static final String ACTIVE_FOR_LEAD = OTHER_ACTIVE.formatted(
            "(SELECT own.id FROM enrollments own WHERE own.id=:registrationId AND own.owner_sale_user_id=:owner"
                    + " AND own.lead_id=leads.id AND own.registration_status='ENROLLED')",
            "leads.linked_student_id", "leads.id", "leads.email");
}
