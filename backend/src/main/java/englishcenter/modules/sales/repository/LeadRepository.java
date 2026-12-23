package englishcenter.modules.sales.repository;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Optional;
import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.common.pagination.PaginationMeta;
import englishcenter.modules.sales.dto.LeadDtos.*;
import englishcenter.modules.training.repository.EnrollmentSql;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class LeadRepository {
    private static final String SELECT = """
            SELECT id AS lead_id, student_code, full_name, phone, email, school_or_work, facebook_url,
                   purpose, current_level, target_score_text, entry_test_score, interested_course_id,
                   interested_course_label, preferred_branch_id, preferred_contact_time, note, bucket,
                   owner_user_id, linked_student_id, version FROM leads
            """;
    private final JdbcClient jdbc;

    public LeadRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Dashboard dashboard(UUID owner, OffsetDateTime start, OffsetDateTime end) {
        return jdbc.sql("""
                SELECT count(*) AS customers, count(*) FILTER (WHERE EXISTS (
                    SELECT 1 FROM enrollments e WHERE e.lead_id=l.id AND e.owner_sale_user_id=l.owner_user_id
                        AND e.registration_status='ENROLLED'
                )) AS registered
                FROM leads l WHERE l.bucket='MINE' AND l.owner_user_id=? AND l.created_at>=? AND l.created_at<?
                """).params(owner, start, end).query((rs, row) -> {
                    long customers = rs.getLong("customers");
                    long registered = rs.getLong("registered");
                    return new Dashboard(customers, registered, customers == 0 ? 0 : Math.round(100.0 * registered / customers));
                }).single();
    }

    public LeadList list(UUID owner, Bucket bucket, String q, PageQuery page, LocalDate availableOn, UUID registrationId) {
        var args = new HashMap<String, Object>();
        String where = " WHERE bucket=:bucket";
        args.put("bucket", bucket.name());
        if (bucket == Bucket.MINE) {
            where += " AND owner_user_id=:owner";
            args.put("owner", owner);
            if (availableOn != null) {
                where += " AND NOT " + EnrollmentSql.ACTIVE_FOR_LEAD;
                args.put("today", availableOn);
                args.put("registrationId", registrationId);
            }
        } else {
            where += " AND owner_user_id IS NULL";
        }
        if (q != null && !q.isBlank()) {
            where += " AND strpos(lower(concat_ws(' ', full_name, phone, email, student_code)), lower(:q))>0";
            args.put("q", q.strip());
        }
        long total = jdbc.sql("SELECT count(*) FROM leads" + where).params(args).query(Long.class).single();
        var request = page.toPageRequest(Sort.by(Sort.Order.desc("created_at"), Sort.Order.asc("id")));
        var items = jdbc.sql(SELECT + where + " ORDER BY created_at DESC, id LIMIT :size OFFSET :offset")
                .params(args).param("size", request.getPageSize()).param("offset", request.getOffset())
                .query(Lead.class).list();
        return new LeadList(items, total, PaginationMeta.from(new PageImpl<>(items, request, total)));
    }

    public Optional<Lead> find(UUID id, boolean lock) {
        return jdbc.sql(SELECT + " WHERE id=?" + (lock ? " FOR UPDATE" : ""))
                .param(id).query(Lead.class).optional();
    }

    public Duplicates duplicates(String phone, String email, UUID excludeId) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM leads WHERE email<>'' AND lower(email)=:email
                              AND id IS DISTINCT FROM :excluded) AS email_match,
                       EXISTS (SELECT 1 FROM leads WHERE phone<>'' AND phone=:phone
                              AND id IS DISTINCT FROM :excluded) AS phone_match
                """).param("phone", phone).param("email", email).param("excluded", excludeId)
                .query(Duplicates.class).single();
    }

    public boolean claim(UUID id, UUID owner) {
        return jdbc.sql("""
                UPDATE leads SET bucket='MINE', owner_user_id=?, student_code=COALESCE(student_code, 'HV-' || id),
                    version=version+1
                WHERE id=? AND bucket='WEB_UNASSIGNED' AND owner_user_id IS NULL
                """).params(owner, id).update() == 1;
    }

    public void save(UUID id, UUID owner, UpsertLeadRequest input, boolean create) {
        String sql = create ? """
                INSERT INTO leads (id, owner_user_id, bucket, student_code, full_name, phone, email, school_or_work,
                    facebook_url, purpose, current_level, target_score_text, entry_test_score, interested_course_id,
                    interested_course_label, preferred_branch_id, preferred_contact_time, note)
                VALUES (:id, :owner, 'MINE', :studentCode, :fullName, COALESCE(:phone,''), :email, COALESCE(:schoolOrWork,''),
                    COALESCE(:facebookUrl,''), COALESCE(:purpose,''), COALESCE(:currentLevel,''), COALESCE(:targetScoreText,''),
                    :entryTestScore, :interestedCourseId, COALESCE(:interestedCourseLabel,''), :preferredBranchId,
                    COALESCE(:preferredContactTime,''), COALESCE(:note,''))
                """ : """
                UPDATE leads SET full_name=:fullName, phone=COALESCE(:phone,phone), email=:email,
                    school_or_work=COALESCE(:schoolOrWork,school_or_work), facebook_url=COALESCE(:facebookUrl,facebook_url),
                    purpose=COALESCE(:purpose,purpose), current_level=COALESCE(:currentLevel,current_level),
                    target_score_text=COALESCE(:targetScoreText,target_score_text), entry_test_score=:entryTestScore,
                    interested_course_id=COALESCE(:interestedCourseId,interested_course_id),
                    interested_course_label=COALESCE(:interestedCourseLabel,interested_course_label),
                    preferred_branch_id=COALESCE(:preferredBranchId,preferred_branch_id),
                    preferred_contact_time=COALESCE(:preferredContactTime,preferred_contact_time),
                    note=COALESCE(:note,note), version=version+1
                WHERE id=:id AND owner_user_id=:owner AND bucket='MINE'
                """;
        jdbc.sql(sql).param("id", id).param("owner", owner).param("studentCode", "HV-" + id)
                .param("fullName", input.fullName()).param("phone", input.phone()).param("email", input.email())
                .param("schoolOrWork", input.schoolOrWork()).param("facebookUrl", input.facebookUrl())
                .param("purpose", input.purpose()).param("currentLevel", input.currentLevel())
                .param("targetScoreText", input.targetScoreText()).param("entryTestScore", input.entryTestScore())
                .param("interestedCourseId", input.interestedCourseId()).param("interestedCourseLabel", input.interestedCourseLabel())
                .param("preferredBranchId", input.preferredBranchId()).param("preferredContactTime", input.preferredContactTime())
                .param("note", input.note()).update();
    }

    public void link(UUID id, UUID studentId) {
        jdbc.sql("UPDATE leads SET linked_student_id=?, version=version+1 WHERE id=? AND linked_student_id IS NULL")
                .params(studentId, id).update();
    }
}
