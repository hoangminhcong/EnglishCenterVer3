package englishcenter.modules.promotions.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.promotions.dto.PromotionDtos.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class PromotionRepository {
    private final JdbcClient jdbc;

    public PromotionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record Rule(UUID id, Terms terms, int used, boolean everUsed) {}
    public record Product(UUID id, long price, boolean combo) {}

    private static final String SELECT = """
            SELECT p.*, ARRAY(SELECT course_id FROM promotion_courses WHERE promotion_id=p.id ORDER BY course_id) AS courses,
                   ARRAY(SELECT combo_id FROM promotion_combos WHERE promotion_id=p.id ORDER BY combo_id) AS combos,
                   EXISTS(SELECT 1 FROM promotion_usages WHERE promotion_id=p.id) AS ever_used
            FROM promotions p
            """;

    private static Rule map(ResultSet rs, int row) throws SQLException {
        var cap = rs.getBigDecimal("max_discount_amount");
        var terms = new Terms(rs.getString("name"), rs.getString("code"), rs.getString("description"),
                Mode.valueOf(rs.getString("apply_mode")), rs.getInt("priority"), Discount.valueOf(rs.getString("discount_type")),
                rs.getBigDecimal("discount_value"), cap == null ? null : cap.longValueExact(), rs.getString("gift_note"),
                rs.getLong("min_order_amount"), Audience.valueOf(rs.getString("target_audience")), rs.getInt("min_group_size"),
                rs.getInt("early_days"), rs.getObject("campus_id", UUID.class), Scope.valueOf(rs.getString("scope")),
                rs.getBoolean("stackable"), rs.getObject("start_at", OffsetDateTime.class),
                rs.getObject("end_at", OffsetDateTime.class), rs.getObject("usage_limit", Integer.class),
                rs.getInt("per_student_limit"), Status.valueOf(rs.getString("status")),
                Arrays.asList((UUID[]) rs.getArray("courses").getArray()),
                Arrays.asList((UUID[]) rs.getArray("combos").getArray()), rs.getInt("version"));
        return new Rule(rs.getObject("id", UUID.class), terms, rs.getInt("used_count"), rs.getBoolean("ever_used"));
    }

    public List<Rule> list(boolean publicOnly) {
        return jdbc.sql(SELECT + (publicOnly ? " WHERE status='ACTIVE' AND apply_mode='AUTO'" : "")
                + " ORDER BY p.created_at DESC,p.id").query(PromotionRepository::map).list();
    }

    public Optional<Rule> find(UUID id, boolean lock) {
        if (lock) jdbc.sql("SELECT id FROM promotions WHERE id=? FOR UPDATE").param(id).query(UUID.class).optional();
        return jdbc.sql(SELECT + " WHERE p.id=?").param(id).query(PromotionRepository::map).optional();
    }

    public List<Rule> candidates(UUID product, boolean combo, String code, boolean lock) {
        String where = " WHERE status='ACTIVE' AND " + (code == null ? "apply_mode='AUTO' " : "code=:code ")
                + (combo ? """
                    AND stackable AND (scope='ALL' OR EXISTS
                        (SELECT 1 FROM promotion_combos WHERE promotion_id=p.id AND combo_id=:product))
                    """ : """
                    AND (scope='ALL' OR EXISTS
                        (SELECT 1 FROM promotion_courses WHERE promotion_id=p.id AND course_id=:product))
                    """);
        // Khóa theo thứ tự ổn định. Sau khi chờ, đọc lại điều kiện và đếm lượt ở câu lệnh tiếp theo.
        var args = new java.util.HashMap<String,Object>();
        args.put("product", product);
        if (code != null) args.put("code", code);
        if (!lock) return jdbc.sql(SELECT + where).params(args).query(PromotionRepository::map).list();
        var ids = jdbc.sql("SELECT p.id FROM promotions p" + where + " ORDER BY p.id FOR UPDATE")
                .params(args).query(UUID.class).list();
        if (ids.isEmpty()) return List.of();
        return jdbc.sql(SELECT + where + " AND p.id IN (:ids)").params(args).param("ids", ids)
                .query(PromotionRepository::map).list();
    }

    public List<Campus> campuses() {
        return jdbc.sql("SELECT id,name FROM branches ORDER BY display_order,name").query(Campus.class).list();
    }

    public List<Product> products(boolean admin) {
        return jdbc.sql("SELECT id,listed_tuition_vnd AS price,false AS combo FROM courses WHERE status='ACTIVE'"
                + (admin ? " UNION ALL SELECT id,price_vnd,true FROM course_combos WHERE status='ACTIVE'" : ""))
                .query(Product.class).list();
    }

    public void save(UUID id, Terms t, UUID creator, boolean create) {
        String sql = create ? """
                INSERT INTO promotions (id,name,code,description,apply_mode,priority,discount_type,discount_value,
                    max_discount_amount,gift_note,min_order_amount,target_audience,min_group_size,early_days,campus_id,
                    scope,stackable,start_at,end_at,usage_limit,per_student_limit,status,created_by)
                VALUES (:id,:name,:code,:description,:mode,:priority,:type,:amount,:cap,:gift,:minimum,:audience,
                    :groupSize,:days,:campus,:scope,:stack,:startAt,:endAt,:quota,:perStudent,:status,:creator)
                """ : """
                UPDATE promotions SET name=:name,code=:code,description=:description,apply_mode=:mode,priority=:priority,
                    discount_type=:type,discount_value=:amount,max_discount_amount=:cap,gift_note=:gift,
                    min_order_amount=:minimum,target_audience=:audience,min_group_size=:groupSize,early_days=:days,
                    campus_id=:campus,scope=:scope,stackable=:stack,start_at=:startAt,end_at=:endAt,usage_limit=:quota,
                    per_student_limit=:perStudent,status=:status,version=version+1 WHERE id=:id
                """;
        jdbc.sql(sql).param("id", id).param("name", t.name()).param("code", t.code()).param("description", t.description())
                .param("mode", t.applyMode().name()).param("priority", t.priority()).param("type", t.discountType().name())
                .param("amount", t.discountValue()).param("cap", t.maxDiscountAmount()).param("gift", t.giftNote())
                .param("minimum", t.minOrderAmount()).param("audience", t.targetAudience().name())
                .param("groupSize", t.minGroupSize()).param("days", t.earlyDays()).param("campus", t.campusId())
                .param("scope", t.scope().name()).param("stack", t.stackable()).param("startAt", t.startAt())
                .param("endAt", t.endAt()).param("quota", t.usageLimit()).param("perStudent", t.perStudentLimit())
                .param("status", t.status().name()).param("creator", creator).update();
        if (!create) {
            jdbc.sql("DELETE FROM promotion_courses WHERE promotion_id=?").param(id).update();
            jdbc.sql("DELETE FROM promotion_combos WHERE promotion_id=?").param(id).update();
        }
        for (UUID course : t.courseIds()) jdbc.sql("INSERT INTO promotion_courses(promotion_id,course_id) VALUES (?,?)")
                .params(id, course).update();
        for (UUID combo : t.comboIds()) jdbc.sql("INSERT INTO promotion_combos(promotion_id,combo_id) VALUES (?,?)")
                .params(id, combo).update();
    }

    public void switchStatus(UUID id, Status status) {
        jdbc.sql("UPDATE promotions SET status=?,version=version+1 WHERE id=?").params(status.name(),id).update();
    }

    public record Customer(UUID leadId, UUID studentId, String email) {}

    public List<Rule> selectable(Customer customer, OffsetDateTime now) {
        return jdbc.sql(SELECT + """
                WHERE p.status='ACTIVE' AND p.start_at<=:now AND p.end_at>:now
                  AND (p.usage_limit IS NULL OR p.used_count<p.usage_limit)
                  AND (SELECT count(*) FROM promotion_usages u
                       WHERE u.promotion_id=p.id AND u.cancelled_at IS NULL
                         AND (u.lead_id=:lead OR u.student_id=:student OR u.student_email=nullif(:email,'')))
                      < p.per_student_limit
                ORDER BY p.priority DESC, p.name, p.id
                """).param("now", now).param("lead", customer.leadId()).param("student", customer.studentId())
                .param("email", customer.email()).query(PromotionRepository::map).list();
    }

    public boolean returning(Customer customer, UUID excluding) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM enrollments e LEFT JOIN leads l ON l.id=e.lead_id
                    WHERE e.registration_status='ENROLLED' AND e.id IS DISTINCT FROM :excluded
                    AND (e.lead_id=:lead OR e.student_id=:student OR lower(trim(l.email))=nullif(:email,'')))
                """).param("excluded", excluding).param("lead", customer.leadId()).param("student", customer.studentId())
                .param("email", customer.email()).query(Boolean.class).single();
    }

    public int usedBy(UUID promotion, Customer customer) {
        return jdbc.sql("""
                SELECT count(*) FROM promotion_usages WHERE promotion_id=? AND cancelled_at IS NULL
                    AND (lead_id=? OR student_id=? OR student_email=nullif(?,''))
                """).params(promotion, customer.leadId(), customer.studentId(), customer.email()).query(Integer.class).single();
    }

    public LocalDate startDate(UUID classId) {
        return jdbc.sql("SELECT start_date FROM classes WHERE id=?").param(classId).query(LocalDate.class).single();
    }

    public boolean reserve(Quote quote, OffsetDateTime now) {
        return jdbc.sql("""
                UPDATE promotions SET used_count=used_count+1
                WHERE id=? AND version=? AND status='ACTIVE' AND start_at<=? AND end_at>?
                  AND (usage_limit IS NULL OR used_count<usage_limit)
                """).params(quote.promotionId(), quote.promotionVersion(), now, now).update()==1;
    }

    public void snapshot(UUID enrollment, Customer customer, int groupSize, Quote q, OffsetDateTime now) {
        jdbc.sql("""
                INSERT INTO promotion_usages(promotion_id,promotion_version,promotion_name,promotion_code,gift_note,badge,
                    enrollment_id,lead_id,student_id,student_email,group_size,original_price,discount_amount,final_price,applied_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """).params(q.promotionId(), q.promotionVersion(), q.promotionName(), q.promotionCode(), q.giftNote(),
                q.badge(), enrollment, customer.leadId(), customer.studentId(), customer.email(), groupSize,
                q.originalPrice(), q.discountAmount(), q.finalPrice(), now).update();
    }

    public Optional<Quote> snapshot(UUID enrollment) {
        return jdbc.sql("""
                SELECT original_price,discount_amount,final_price,promotion_id,promotion_version,promotion_name,
                       promotion_code,gift_note,badge FROM promotion_usages WHERE enrollment_id=? AND cancelled_at IS NULL
                """).param(enrollment).query(Quote.class).optional();
    }

    public List<Usage> history(UUID id) {
        return jdbc.sql("""
                SELECT u.id,u.enrollment_id,e.enrollment_code,coalesce(s.full_name,l.full_name) AS student_name,
                    u.student_id,c.class_code,u.promotion_name,u.promotion_code,u.original_price,u.discount_amount,
                    u.final_price,u.gift_note,u.group_size,u.applied_at,u.cancelled_at
                FROM promotion_usages u JOIN enrollments e ON e.id=u.enrollment_id
                JOIN leads l ON l.id=u.lead_id LEFT JOIN student_profiles s ON s.id=u.student_id
                JOIN classes c ON c.id=e.class_id WHERE u.promotion_id=? ORDER BY u.applied_at DESC,u.id
                """).param(id).query(Usage.class).list();
    }
}
