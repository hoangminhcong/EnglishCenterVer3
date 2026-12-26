package englishcenter.modules.sales.repository;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Optional;
import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.common.pagination.PaginationMeta;
import englishcenter.modules.sales.dto.RegistrationDtos.*;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

// Truy vấn JDBC trực tiếp bảng enrollments và các bảng liên quan phục vụ nghiệp vụ ghi danh của Sale.
@Repository
public class RegistrationRepository {
    private static final String SELECT = """
            SELECT e.id, e.id AS registration_id, e.enrollment_code, e.lead_id, e.student_id,
                   CASE WHEN a.id IS NOT NULL THEN e.student_id END AS client_student_id,
                   a.username AS client_username, l.full_name, l.phone, l.email,
                   e.class_id, c.class_code, e.course_id, k.name AS course_name, e.combo_id,
                   COALESCE(cb.name,k.name) AS product_name, e.branch_id,
                   s.label AS schedule, s.label AS schedule_label, b.name AS branch, b.name AS branch_name,
                   (SELECT count(*) FROM enrollments r WHERE r.class_id=e.class_id
                        AND r.registration_status='ENROLLED') AS occupancy,
                   c.capacity, u.full_name AS teacher, u.full_name AS teacher_name, e.kind,
                   e.commitment_status AS commitment, e.agreed_tuition_vnd AS tuition_vnd,
                   e.offer_version_snapshot AS offer_version, e.registration_status, e.academic_status,
                   e.registered_at, e.version, e.payment_method,
                   EXISTS (SELECT 1 FROM tuition_receipts tr WHERE tr.enrollment_id=e.id) AS payment_approved,
                   (e.registration_status='ENROLLED' AND e.academic_status='STUDYING'
                    AND c.start_date>:today AND c.status<>'completed' AND c.teaching_status<>'COMPLETED') AS can_change_class
            FROM enrollments e
            JOIN leads l ON l.id=e.lead_id
            JOIN classes c ON c.id=e.class_id
            JOIN courses k ON k.id=e.course_id
            JOIN branches b ON b.id=e.branch_id
            JOIN schedule_slots s ON s.id=c.schedule_slot_id
            LEFT JOIN course_combos cb ON cb.id=e.combo_id
            LEFT JOIN student_profiles p ON p.id=e.student_id
            LEFT JOIN user_accounts a ON a.id=p.user_id AND a.account_type='STUDENT'
            LEFT JOIN employee_profiles t ON t.id=c.teacher_id
            LEFT JOIN user_accounts u ON u.id=t.user_id
            """;
    private final JdbcClient jdbc;
    private final Clock clock;

    public RegistrationRepository(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    // #102 Truy vấn danh sách ghi danh ENROLLED của Sale theo tháng/năm và phân trang.
    public RegistrationList list(UUID owner, Integer month, Integer year, PageQuery page) {
        var args = new HashMap<String, Object>();
        String where = " WHERE e.owner_sale_user_id=:owner AND e.registration_status='ENROLLED' AND e.lead_id IS NOT NULL";
        args.put("owner", owner);
        if (month != null) {
            where += " AND EXTRACT(MONTH FROM e.registered_at)=:month";
            args.put("month", month);
        }
        if (year != null) {
            where += " AND EXTRACT(YEAR FROM e.registered_at)=:year";
            args.put("year", year);
        }
        long total = jdbc.sql("SELECT count(*) FROM enrollments e" + where).params(args).query(Long.class).single();
        var request = page.toPageRequest(Sort.by(Sort.Order.desc("registered_at"), Sort.Order.desc("created_at"),
                Sort.Order.asc("id")));
        var items = jdbc.sql(SELECT + where + " ORDER BY e.registered_at DESC,e.created_at DESC,e.id LIMIT :size OFFSET :offset")
                .params(args).param("today", LocalDate.now(clock)).param("size", request.getPageSize()).param("offset", request.getOffset())
                .query(Registration.class).list();
        return new RegistrationList(items, total, PaginationMeta.from(new PageImpl<>(items, request, total)));
    }

    // #103 Tìm 1 hồ sơ ghi danh của Sale; lock=true để khóa dòng enrollments (FOR UPDATE OF e) trong transaction.
    public Optional<Registration> find(UUID owner, UUID id, boolean lock) {
        return jdbc.sql(SELECT + " WHERE e.owner_sale_user_id=:owner AND e.id=:id" + (lock ? " FOR UPDATE OF e" : ""))
                .param("today", LocalDate.now(clock)).param("owner", owner).param("id", id)
                .query(Registration.class).optional();
    }

    // Kiểm tra học viên đã có điểm thi chính thức hoặc điểm chấm/tự nhập bài tập trong ghi danh này chưa.
    public boolean hasGrades(UUID id) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM official_exam_grades WHERE enrollment_id=:id)
                    OR EXISTS (SELECT 1 FROM assignment_submissions WHERE enrollment_id=:id
                        AND (graded_at IS NOT NULL OR grade_status IN ('PASS','FAIL','COMPLETED')
                             OR demo_lc_score IS NOT NULL OR demo_rc_score IS NOT NULL
                             OR lc_correct IS NOT NULL OR rc_correct IS NOT NULL))
                """).param("id", id).query(Boolean.class).single();
    }

    // #105/#106 Thêm mới hoặc cập nhật bản ghi enrollments.
    // Khi sửa, chỉ cho phép đổi lớp nếu lớp cũ chưa đến ngày khai giảng; giữ nguyên giá gốc nếu priceLocked=true.
    public boolean save(UUID owner, UUID id, Preview view, UUID branchId, UUID studentId, LocalDate today, String method, boolean create) {
        String sql = create ? """
                INSERT INTO enrollments(id, enrollment_code, lead_id, student_id, class_id, course_id, branch_id,
                    kind, combo_id, owner_sale_user_id, commitment_status, agreed_tuition_vnd,
                    offer_version_snapshot, registered_at, payment_method, original_price_vnd)
                VALUES (:id,:code,:lead,:student,:classId,:course,:branch,:kind,:combo,:owner,:commitment,:tuition,:offer,:today,
                    :method,greatest((SELECT sum(k.listed_tuition_vnd) FROM course_combo_items i
                        JOIN courses k ON k.id=i.course_id WHERE i.combo_id=:combo),:originalPrice))
                """ : """
                UPDATE enrollments SET lead_id=:lead, student_id=:student, class_id=:classId, course_id=:course,
                    branch_id=:branch, kind=:kind, combo_id=:combo, commitment_status=:commitment,
                    payment_method=coalesce(:method,payment_method),
                    original_price_vnd=CASE WHEN :priceLocked THEN coalesce(original_price_vnd,:originalPrice)
                        ELSE greatest((SELECT sum(k.listed_tuition_vnd) FROM course_combo_items i
                            JOIN courses k ON k.id=i.course_id WHERE i.combo_id=:combo),:originalPrice) END,
                    agreed_tuition_vnd=:tuition, offer_version_snapshot=:offer, version=version+1
                WHERE id=:id AND owner_sale_user_id=:owner AND registration_status='ENROLLED'
                    AND (class_id=:classId OR EXISTS (
                        SELECT 1 FROM classes c WHERE c.id=enrollments.class_id AND c.start_date>:today))
                """;
        return jdbc.sql(sql).param("id", id).param("code", "REG-" + id).param("lead", view.leadId())
                .param("student", studentId).param("classId", view.classId()).param("course", view.courseId())
                .param("branch", branchId).param("kind", view.kind().name()).param("combo", view.comboId())
                .param("owner", owner).param("commitment", view.commitment().name()).param("tuition", view.tuitionVnd())
                .param("originalPrice", view.pricing().originalPrice()).param("priceLocked", view.priceLocked())
                .param("method", method).param("offer", view.offerVersion()).param("today", today).update() == 1;
    }

    // #107 Đánh dấu hủy ghi danh (ENROLLED -> CANCELLED), ghi thời điểm kết thúc và tăng version.
    public void cancel(UUID owner, UUID id) {
        jdbc.sql("""
                UPDATE enrollments SET registration_status='CANCELLED', ended_at=now(), version=version+1
                WHERE id=? AND owner_sale_user_id=? AND registration_status='ENROLLED'
                """).params(id, owner).update();
    }
}
