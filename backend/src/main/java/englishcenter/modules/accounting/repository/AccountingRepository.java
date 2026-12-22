package englishcenter.modules.accounting.repository;

import java.time.LocalDate;
import java.util.List;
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
        return db.sql("SELECT id,name FROM branches ORDER BY display_order,name,id").query(Option.class).list();
    }

    public Overview overview(LocalDate start) {
        var totals = month("""
                WITH entries AS (
                    SELECT branch_id,kind,delta FROM accounting_ledger WHERE booked_on>=:start AND booked_on<:end
                    UNION ALL
                    SELECT branch_id,'PENDING',amount_vnd FROM pending_tuition WHERE booked_on>=:start AND booked_on<:end
                ), locations AS (
                    SELECT id,name,display_order FROM branches
                    UNION ALL SELECT null,'Toàn hệ thống (chi chung)',2147483647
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
                SELECT branch_id,product,count(*) AS receipts,sum(amount_vnd) AS income FROM tuition_receipts
                WHERE booked_on>=:start AND booked_on<:end GROUP BY branch_id,product ORDER BY income DESC,product
                """, start).query(ProductTotal.class).list();
        return new Overview(totals, products);
    }

    public Payments payments(LocalDate start) {
        var items = month("""
                WITH docs AS (
                    SELECT enrollment_id AS id,enrollment_id,code,'' AS original_code,'PENDING' AS status,
                           student_name,phone,product,branch_id,sale_id,original_vnd,amount_vnd,0 AS refundable_vnd,
                           method,'' AS reference,'' AS reason,booked_on,version
                    FROM pending_tuition WHERE booked_on>=:start AND booked_on<:end
                    UNION ALL
                    SELECT r.enrollment_id,r.enrollment_id,r.code,'','APPROVED',r.student_name,r.phone,r.product,
                           r.branch_id,r.sale_id,r.original_vnd,r.amount_vnd,
                           r.amount_vnd-coalesce((SELECT sum(f.amount_vnd) FROM tuition_refunds f
                                WHERE f.enrollment_id=r.enrollment_id),0),r.method,r.reference,'',r.booked_on,0
                    FROM tuition_receipts r WHERE r.booked_on>=:start AND r.booked_on<:end
                    UNION ALL
                    SELECT f.id,r.enrollment_id,f.code,r.code,'REFUND',r.student_name,r.phone,r.product,
                           r.branch_id,r.sale_id,r.original_vnd,f.amount_vnd,0,f.method,'',f.reason,f.booked_on,0
                    FROM tuition_refunds f JOIN tuition_receipts r USING(enrollment_id)
                    WHERE f.booked_on>=:start AND f.booked_on<:end
                )
                SELECT d.*,b.name AS branch,coalesce(u.full_name,'') AS sale FROM docs d
                JOIN branches b ON b.id=d.branch_id LEFT JOIN user_accounts u ON u.id=d.sale_id
                ORDER BY d.booked_on DESC,d.code,d.id
                """, start).query(Payment.class).list();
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

    public boolean refund(Refund body, UUID actor, LocalDate today) {
        var amount = db.sql("SELECT amount_vnd FROM tuition_receipts WHERE enrollment_id=? FOR UPDATE")
                .param(body.enrollmentId()).query(Long.class).optional();
        if (amount.isEmpty()) return false;
        long used = db.sql("SELECT coalesce(sum(amount_vnd),0) FROM tuition_refunds WHERE enrollment_id=?")
                .param(body.enrollmentId()).query(Long.class).single();
        if (body.amountVnd() > amount.get() - used) return false;
        return db.sql("""
                INSERT INTO tuition_refunds(id,enrollment_id,method,amount_vnd,reason,booked_on,created_by)
                VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING
                """).params(body.id(), body.enrollmentId(), body.method().name(), body.amountVnd(),
                        body.reason().strip(), today, actor).update() == 1;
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
                WHERE cast(:branch AS uuid) IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=:branch)
                ON CONFLICT DO NOTHING
                """).param("id", body.id()).param("category", body.category().name())
                .param("description", body.description().strip()).param("branch", body.branchId())
                .param("method", body.method().name()).param("amount", body.amountVnd())
                .param("today", today).param("actor", actor).update() == 1;
    }
}
