package englishcenter.modules.accounting.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.accounting.dto.AccountingDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AccountingRepository {
    private final JdbcClient db;

    public AccountingRepository(JdbcClient db) {
        this.db = db;
    }

    private JdbcClient.StatementSpec month(String sql, LocalDate start) {
        return db.sql(sql).param("start", start).param("end", start.plusMonths(1));
    }

    private List<Option> branches() {
        return db.sql("SELECT id,name FROM branches WHERE is_active ORDER BY display_order,name,id").query(Option.class).list();
    }

    public Overview overview(LocalDate start) {
        var totals = month("""
                WITH ledger AS (
                    SELECT branch_id,kind,delta FROM accounting_ledger WHERE booked_on>=:start AND booked_on<:end
                    UNION ALL
                    SELECT branch_id,'PENDING',amount_vnd FROM pending_tuition WHERE booked_on>=:start AND booked_on<:end
                ), entries AS (
                    SELECT b.id AS branch_id,l.kind,l.delta FROM ledger l
                    LEFT JOIN branches b ON b.id=l.branch_id AND b.is_active
                ), locations AS (
                    SELECT id,name,display_order FROM branches WHERE is_active
                    UNION ALL SELECT null,'Chi chung và giao dịch ngoài danh mục',2147483647
                )
                SELECT l.id AS branch_id,l.name,count(*) FILTER (WHERE kind='RECEIPT') AS receipts,
                       coalesce(sum(delta) FILTER (WHERE kind='RECEIPT'),0) AS income,
                       count(*) FILTER (WHERE kind='PENDING') AS pending_count,
                       coalesce(sum(delta) FILTER (WHERE kind='PENDING'),0) AS pending,
                       -coalesce(sum(delta) FILTER (WHERE kind='REFUND'),0) AS refunds,
                       -coalesce(sum(delta) FILTER (WHERE kind='SALARY'),0) AS salaries,
                       -coalesce(sum(delta) FILTER (WHERE kind='EXPENSE'),0) AS expenses,
                       coalesce(sum(delta) FILTER (WHERE kind<>'PENDING'),0) AS profit
                FROM locations l LEFT JOIN entries e ON e.branch_id IS NOT DISTINCT FROM l.id
                GROUP BY l.id,l.name,l.display_order HAVING l.id IS NOT NULL OR count(kind)>0
                ORDER BY l.display_order,l.name,l.id
                """, start).query(BranchTotal.class).list();
        var products = month("""
                SELECT r.branch_id,
                       CASE WHEN k.status='ACTIVE' AND (e.combo_id IS NULL OR cb.status='ACTIVE')
                            THEN r.product ELSE 'Khoản thu khác' END AS product,
                       count(*) AS receipts,sum(r.amount_vnd) AS income
                FROM tuition_receipts r JOIN enrollments e ON e.id=r.enrollment_id
                JOIN courses k ON k.id=e.course_id LEFT JOIN course_combos cb ON cb.id=e.combo_id
                WHERE r.booked_on>=:start AND r.booked_on<:end GROUP BY 1,2 ORDER BY income DESC,2
                """, start).query(ProductTotal.class).list();
        return new Overview(totals, products);
    }

    // Một điều kiện cho cả danh sách phiếu được hoàn và bước xác nhận sau khi khóa.
    private static final String BEFORE_START = """
            c.start_date>:today AND c.teaching_status='UPCOMING' AND c.status NOT IN ('ongoing','completed')
            AND (e.combo_id IS NULL OR NOT EXISTS (
                WITH RECURSIVE path(id, previous_id) AS (
                    SELECT e.id, e.previous_enrollment_id
                    UNION
                    SELECT x.id, x.previous_enrollment_id FROM enrollments x
                    JOIN path p ON x.id=p.previous_id OR x.previous_enrollment_id=p.id
                    WHERE x.combo_id=e.combo_id
                )
                SELECT 1 FROM path p JOIN enrollments x ON x.id=p.id JOIN classes k ON k.id=x.class_id
                WHERE x.academic_status IN ('COMPLETED','ON_HOLD') OR
                    (x.registration_status='ENROLLED' AND (k.start_date<=:today
                     OR k.teaching_status<>'UPCOMING' OR k.status IN ('ongoing','completed')))
            ))
            """;

    public List<RefundOption> refundablePayments(LocalDate today) {
        return db.sql("""
                SELECT r.enrollment_id,r.code,r.student_name,r.product,b.name AS branch,c.class_code,
                       c.start_date,r.booked_on,r.amount_vnd,r.amount_vnd-f.used AS refundable_vnd
                FROM tuition_receipts r JOIN enrollments e ON e.id=r.enrollment_id
                JOIN classes c ON c.id=e.class_id JOIN branches b ON b.id=r.branch_id
                CROSS JOIN LATERAL (
                    SELECT coalesce(sum(amount_vnd),0) AS used FROM tuition_refunds WHERE enrollment_id=e.id
                ) f
                WHERE r.amount_vnd>f.used AND (e.registration_status='ENROLLED' OR f.used>0) AND %s
                ORDER BY r.student_name,c.start_date,r.code
                """.formatted(BEFORE_START)).param("today", today).query(RefundOption.class).list();
    }

    public Payments payments(LocalDate start, LocalDate today) {
        var items = month("""
                WITH docs AS (
                    SELECT enrollment_id AS id,enrollment_id,code,'' AS original_code,'PENDING' AS status,
                           student_name,phone,product,branch_id,sale_id,original_vnd,amount_vnd,
                           method,'' AS reference,'' AS reason,booked_on,version
                    FROM pending_tuition WHERE booked_on>=:start AND booked_on<:end
                    UNION ALL
                    SELECT r.enrollment_id,r.enrollment_id,r.code,'','APPROVED',r.student_name,r.phone,r.product,
                           r.branch_id,r.sale_id,r.original_vnd,r.amount_vnd,
                           r.method,r.reference,'',r.booked_on,0
                    FROM tuition_receipts r WHERE r.booked_on>=:start AND r.booked_on<:end
                    UNION ALL
                    SELECT f.id,r.enrollment_id,f.code,r.code,'REFUND',r.student_name,r.phone,r.product,
                           r.branch_id,r.sale_id,r.original_vnd,f.amount_vnd,f.method,'',f.reason,f.booked_on,0
                    FROM tuition_refunds f JOIN tuition_receipts r USING(enrollment_id)
                    WHERE f.booked_on>=:start AND f.booked_on<:end
                )
                SELECT d.*,b.name AS branch,coalesce(u.full_name,'') AS sale,c.class_code,c.start_date,
                       CASE WHEN d.status='APPROVED' AND %s AND (e.registration_status='ENROLLED' OR f.used>0)
                            THEN d.amount_vnd-f.used ELSE 0 END AS refundable_vnd
                FROM docs d JOIN enrollments e ON e.id=d.enrollment_id JOIN classes c ON c.id=e.class_id
                JOIN branches b ON b.id=d.branch_id LEFT JOIN user_accounts u ON u.id=d.sale_id
                CROSS JOIN LATERAL (
                    SELECT coalesce(sum(amount_vnd),0) AS used FROM tuition_refunds WHERE enrollment_id=d.enrollment_id
                ) f
                ORDER BY d.booked_on DESC,d.code,d.id
                """.formatted(BEFORE_START), start).param("today", today).query(Payment.class).list();
        return new Payments(branches(), items);
    }

    public boolean approve(UUID id, Approval body, UUID actor, LocalDate today) {
        // Cùng thứ tự khóa với Sale. Đọc lại trạng thái sau khi đã giữ khóa ghi danh.
        var version = db.sql("SELECT version FROM enrollments WHERE id=? FOR UPDATE")
                .param(id).query(Integer.class).optional();
        if (version.isEmpty() || !version.get().equals(body.version())) return false;
        int count = db.sql("""
                INSERT INTO tuition_receipts(enrollment_id,student_name,phone,product,branch_id,sale_id,
                        original_vnd,amount_vnd,method,reference,booked_on,created_by)
                SELECT enrollment_id,student_name,phone,product,branch_id,sale_id,original_vnd,amount_vnd,?,?,?,?
                FROM pending_tuition WHERE enrollment_id=? AND booked_on<=?
                """).params(body.method().name(), body.reference() == null ? "" : body.reference().strip(),
                        today, actor, id, today).update();
        if (count == 1) {
            db.sql("UPDATE enrollments SET payment_method=?,version=version+1 WHERE id=?")
                    .params(body.method().name(), id).update();
        }
        return count == 1;
    }

    public record Receipt(long amountVnd, boolean beforeStart, boolean enrolled) {}

    public Optional<Receipt> lockReceipt(UUID enrollmentId, LocalDate today) {
        return db.sql("""
                SELECT r.amount_vnd,(%s) AS before_start,e.registration_status='ENROLLED' AS enrolled
                FROM enrollments e JOIN tuition_receipts r ON r.enrollment_id=e.id
                JOIN classes c ON c.id=e.class_id WHERE e.id=:id
                FOR UPDATE OF e,r FOR SHARE OF c
                """.formatted(BEFORE_START)).param("today", today).param("id", enrollmentId)
                .query(Receipt.class).optional();
    }

    public long refunded(UUID enrollmentId) {
        return db.sql("SELECT coalesce(sum(amount_vnd),0) FROM tuition_refunds WHERE enrollment_id=?")
                .param(enrollmentId).query(Long.class).single();
    }

    public boolean refund(Refund body, UUID actor, LocalDate today) {
        return db.sql("""
                INSERT INTO tuition_refunds(id,enrollment_id,method,amount_vnd,reason,booked_on,created_by)
                VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING
                """).params(body.id(), body.enrollmentId(), body.method().name(), body.amountVnd(),
                        body.reason().strip(), today, actor).update() == 1;
    }

    public void cancelEnrollment(UUID enrollmentId) {
        db.sql("""
                UPDATE enrollments SET registration_status='CANCELLED',academic_status='STOPPED',
                    ended_at=now(),version=version+1 WHERE id=? AND registration_status='ENROLLED'
                """).param(enrollmentId).update();
        db.sql("""
                UPDATE student_profiles p SET learning_status='STOPPED',version=version+1
                WHERE p.id=(SELECT student_id FROM enrollments WHERE id=?)
                  AND p.learning_status IN ('STUDYING','ON_HOLD')
                  AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id=p.id
                      AND e.registration_status='ENROLLED' AND e.academic_status IN ('STUDYING','ON_HOLD'))
                """).param(enrollmentId).update();
        db.sql("""
                UPDATE placement_queue SET status='CANCELLED',version=version+1
                WHERE enrollment_id=? AND status='WAITING'
                """).param(enrollmentId).update();
        db.sql("""
                UPDATE student_academic_requests SET status='CANCELLED',version=version+1,
                    resolution_note='Ghi danh đã hủy do hoàn học phí.'
                WHERE enrollment_id=? AND status='PENDING'
                """).param(enrollmentId).update();
    }

    public Expenses expenses(LocalDate start) {
        var items = month("""
                SELECT id,code,category,description,branch_id,method,amount_vnd,booked_on
                FROM accounting_expenses WHERE booked_on>=:start AND booked_on<:end ORDER BY created_at DESC,id
                """, start).query(Expense.class).list();
        var balances = db.sql("""
                SELECT coalesce(sum(delta) FILTER (WHERE method='CASH'),0),
                       coalesce(sum(delta) FILTER (WHERE method='BANK'),0)
                FROM accounting_ledger WHERE booked_on<?
                """).param(start.plusMonths(1)).query((rs, i) -> new long[]{rs.getLong(1), rs.getLong(2)}).single();
        return new Expenses(branches(), items, balances[0], balances[1]);
    }

    public boolean expense(NewExpense body, UUID actor, LocalDate today) {
        return db.sql("""
                INSERT INTO accounting_expenses(id,category,description,branch_id,method,amount_vnd,booked_on,created_by)
                SELECT :id,:category,:description,cast(:branch AS uuid),:method,:amount,:today,:actor
                WHERE cast(:branch AS uuid) IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=:branch AND is_active)
                ON CONFLICT DO NOTHING
                """).param("id", body.id()).param("category", body.category().name())
                .param("description", body.description().strip()).param("branch", body.branchId())
                .param("method", body.method().name()).param("amount", body.amountVnd())
                .param("today", today).param("actor", actor).update() == 1;
    }
}
