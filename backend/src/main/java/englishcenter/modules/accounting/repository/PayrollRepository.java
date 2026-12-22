package englishcenter.modules.accounting.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import englishcenter.modules.accounting.dto.AccountingDtos.Option;
import englishcenter.modules.accounting.dto.PayrollDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
public class PayrollRepository {
    private final JdbcClient db;
    private final ObjectMapper json;

    public PayrollRepository(JdbcClient db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    public record Settings(int version, Rates rates) {}
    public record Period(int version, boolean locked, List<Line> lines) {}
    public record Person(UUID id, String employeeCode, String name, UUID branchId, String branch,
            String role, int classes, long revenue) {}
    public record Work(UUID employeeId, UUID courseId, String course, int sessions) {}

    public Settings settings(boolean lock) {
        return db.sql("SELECT version,rates FROM payroll_settings WHERE singleton" + (lock ? " FOR UPDATE" : ""))
                .query((rs, i) -> new Settings(rs.getInt(1), json.readValue(rs.getString(2), Rates.class))).single();
    }

    public Period period(LocalDate month) {
        return db.sql("SELECT version,locked,lines FROM payroll_periods WHERE period=?").param(month)
                .query((rs, i) -> new Period(rs.getInt(1), rs.getBoolean(2),
                        List.of(json.readValue(rs.getString(3), Line[].class))))
                .optional().orElse(new Period(0, false, List.of()));
    }

    public List<Option> courses() {
        return db.sql("SELECT id,code || ' · ' || name AS name FROM courses WHERE status='ACTIVE' ORDER BY display_order,name,id")
                .query(Option.class).list();
    }

    public List<Person> people(LocalDate month) {
        return db.sql("""
                WITH managed AS (
                    SELECT created_by_user_id,count(*) AS classes FROM classes
                    WHERE approval_status='APPROVED' AND status<>'cancelled' AND start_date<:end
                      AND coalesce(end_date,(SELECT max(session_date) FROM class_sessions s
                            WHERE s.class_id=classes.id),start_date)>=:start
                    GROUP BY created_by_user_id
                ), sales AS (
                    SELECT sale_id,sum(amount_vnd) AS revenue FROM tuition_receipts
                    WHERE booked_on>=:start AND booked_on<:end GROUP BY sale_id
                )
                SELECT p.id,p.employee_code,u.full_name AS name,p.branch_id,coalesce(b.name,'Toàn hệ thống') AS branch,
                       r.code AS role,coalesce(m.classes,0) AS classes,coalesce(s.revenue,0) AS revenue
                FROM employee_profiles p JOIN user_accounts u ON u.id=p.user_id
                JOIN user_role_assignments a ON a.user_id=u.id JOIN roles r ON r.id=a.role_id
                LEFT JOIN branches b ON b.id=p.branch_id LEFT JOIN managed m ON m.created_by_user_id=u.id
                LEFT JOIN sales s ON s.sale_id=u.id
                WHERE r.code IN ('TEACHER','SALES','ACADEMIC') AND u.status='ACTIVE'
                  AND (u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date<:end
                ORDER BY u.full_name,p.id
                """).param("start", month).param("end", month.plusMonths(1)).query(Person.class).list();
    }

    public List<Work> work(LocalDate month, LocalDate today) {
        return db.sql("""
                SELECT c.teacher_id AS employee_id,k.id AS course_id,k.name AS course,count(*) AS sessions
                FROM class_sessions s JOIN classes c ON s.class_id=c.id JOIN courses k ON k.id=c.course_id
                WHERE s.session_date>=? AND s.session_date<? AND s.session_date<=? AND s.session_status<>'cancelled'
                  AND c.teacher_id IS NOT NULL AND c.status<>'cancelled' AND c.approval_status='APPROVED'
                  AND (s.session_status='completed' OR EXISTS (SELECT 1 FROM attendance_records a
                       WHERE a.session_id=s.id AND a.recorded_by_teacher_id=c.teacher_id))
                GROUP BY c.teacher_id,k.id,k.name ORDER BY k.name,k.id
                """).params(month, month.plusMonths(1), today).query(Work.class).list();
    }

    public void configure(Rates rates, UUID actor) {
        db.sql("UPDATE payroll_settings SET version=version+1,rates=cast(? AS jsonb),updated_by=? WHERE singleton")
                .params(json.writeValueAsString(rates), actor).update();
    }

    public void save(LocalDate month, boolean locked, List<Line> lines, UUID actor) {
        db.sql("""
                INSERT INTO payroll_periods(period,version,locked,lines,updated_by) VALUES (?,1,?,cast(? AS jsonb),?)
                ON CONFLICT (period) DO UPDATE SET version=payroll_periods.version+1,locked=excluded.locked,
                    lines=excluded.lines,updated_by=excluded.updated_by,updated_at=now()
                """).params(month, locked, json.writeValueAsString(lines), actor).update();
    }

    public void pay(LocalDate month, Line line, UUID actor, LocalDate today) {
        db.sql("""
                INSERT INTO salary_payments(period,employee_id,branch_id,amount_vnd,created_by,booked_on)
                VALUES (?,?,?,?,?,?)
                """).param(month).param(line.employeeId()).param(line.branchId()).param(line.total())
                .param(actor).param(today).update();
    }
}
