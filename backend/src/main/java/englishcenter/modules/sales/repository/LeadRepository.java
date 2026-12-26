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

// Truy vấn JDBC trực tiếp bảng leads và thống kê dashboard Sale.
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

    // #94 Đếm khách trong bucket MINE tạo trong khoảng [start, end).
    // Dùng EXISTS để mỗi khách có ghi danh ENROLLED chỉ được tính 1 lần.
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

    // #95 Truy vấn danh sách lead theo bucket, từ khóa q và phân trang (lọc khách đang giữ chỗ nếu availableOn != null).
    public LeadList list(UUID owner, Bucket bucket, String q, PageQuery page, LocalDate availableOn, UUID registrationId) {
        // Map lưu các tham số đặt tên (:bucket, :owner, :q...) để bind an toàn vào SQL, chống SQL Injection.
        var args = new HashMap<String, Object>();

        // --- BƯỚC 1: Lọc cơ bản theo bucket (MINE hoặc WEB_UNASSIGNED) và quyền sở hữu ---
        String where = " WHERE bucket=:bucket";
        args.put("bucket", bucket.name()); // Chuyển enum -> chuỗi "MINE" hoặc "WEB_UNASSIGNED".
        if (bucket == Bucket.MINE) {
            // Khách trong tab "Khách hàng của tôi": chỉ lấy đúng hồ sơ có owner_user_id = Sale đang đăng nhập.
            where += " AND owner_user_id=:owner";
            args.put("owner", owner);
            if (availableOn != null) {
                // Chỉ chạy khi availableOnly=true (màn đăng ký khóa học):
                // ACTIVE_FOR_LEAD kiểm tra EXISTS trong bảng enrollments xem khách có đang giữ chỗ/đang học
                // ở lớp nào chưa kết thúc/chưa hủy không (đối chiếu qua student_id, lead_id hoặc email).
                // Thêm NOT phía trước để LOẠI những khách đó ra, trừ đúng registrationId đang sửa (nếu có).
                where += " AND NOT " + EnrollmentSql.ACTIVE_FOR_LEAD;
                args.put("today", availableOn);
                args.put("registrationId", registrationId);
            }
        } else {
            // Khách trong tab "Khách hàng tiềm năng từ web": chỉ lấy hồ sơ chưa có Sale nào nhận.
            where += " AND owner_user_id IS NULL";
        }

        // --- BƯỚC 2: Tìm kiếm theo từ khóa q (chỉ nối thêm điều kiện khi user có nhập chữ) ---
        if (q != null && !q.isBlank()) {
            // - concat_ws(' ', ...): ghép 4 cột thành 1 chuỗi duy nhất, cách nhau bởi dấu cách (tự bỏ qua NULL).
            // - lower(...): đưa cả chuỗi dữ liệu và từ khóa về chữ thường để tìm không phân biệt hoa/thường.
            // - strpos(chuỗi, từ_khóa) > 0: trả về vị trí tìm thấy (bắt đầu từ 1), > 0 nghĩa là CÓ chứa từ khóa.
            where += " AND strpos(lower(concat_ws(' ', full_name, phone, email, student_code)), lower(:q))>0";
            args.put("q", q.strip()); // Cắt khoảng trắng thừa đầu/cuối từ khóa.
        }

        // --- BƯỚC 3: Đếm tổng số dòng khớp điều kiện (dùng chung mệnh đề WHERE ở trên) ---
        // Cần total để frontend biết tổng cộng có bao nhiêu khách và tính ra tổng số trang (totalPages).
        long total = jdbc.sql("SELECT count(*) FROM leads" + where).params(args).query(Long.class).single();

        // --- BƯỚC 4: Chuẩn bị thông tin phân trang và thứ tự sắp xếp ---
        // - PageQuery dùng số trang 1-based (trang đầu = 1), Spring Data PageRequest dùng 0-based (trang đầu = 0)
        //   nên toPageRequest() tự lấy page - 1.
        // - Sort: ưu tiên khách tạo mới nhất lên đầu (created_at DESC); nếu trùng thời điểm thì xếp theo id ASC
        //   để các dòng không bị nhảy/trùng giữa các trang khi phân trang.
        var request = page.toPageRequest(Sort.by(Sort.Order.desc("created_at"), Sort.Order.asc("id")));

        // --- BƯỚC 5: Lấy đúng 1 trang dữ liệu từ PostgreSQL ---
        // - LIMIT :size   : lấy tối đa pageSize dòng (ví dụ 20 dòng).
        // - OFFSET :offset: bỏ qua (page - 1) * pageSize dòng đầu (ví dụ trang 1 bỏ 0, trang 2 bỏ 20).
        // - .query(Lead.class): JdbcClient tự ánh xạ tên cột snake_case (full_name) -> record field camelCase (fullName).
        var items = jdbc.sql(SELECT + where + " ORDER BY created_at DESC, id LIMIT :size OFFSET :offset")
                .params(args).param("size", request.getPageSize()).param("offset", request.getOffset())
                .query(Lead.class).list();

        // --- BƯỚC 6: Đóng gói kết quả trả về cho frontend ---
        // PageImpl gom items + request + total; PaginationMeta.from() đổi số trang ngược lại 1-based (getNumber() + 1)
        // để trả JSON dạng { items: [...], total: ..., pagination: { page, pageSize, total, totalPages } }.
        return new LeadList(items, total, PaginationMeta.from(new PageImpl<>(items, request, total)));
    }

    // #96 Tìm 1 hồ sơ lead theo ID; thêm FOR UPDATE khi cần khóa dòng trong transaction.
    public Optional<Lead> find(UUID id, boolean lock) {
        return jdbc.sql(SELECT + " WHERE id=?" + (lock ? " FOR UPDATE" : ""))
                .param(id).query(Lead.class).optional();
    }

    // #97 Kiểm tra đã tồn tại email (không phân biệt hoa/thường) hoặc SĐT ở hồ sơ khác chưa.
    public Duplicates duplicates(String phone, String email, UUID excludeId) {
        return jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM leads WHERE email<>'' AND lower(email)=:email
                              AND id IS DISTINCT FROM :excluded) AS email_match,
                       EXISTS (SELECT 1 FROM leads WHERE phone<>'' AND phone=:phone
                              AND id IS DISTINCT FROM :excluded) AS phone_match
                """).param("phone", phone).param("email", email).param("excluded", excludeId)
                .query(Duplicates.class).single();
    }

    // #100 Chuyển nguyên tử lead WEB_UNASSIGNED chưa có chủ sang MINE, tự sinh student_code nếu còn trống.
    public boolean claim(UUID id, UUID owner) {
        return jdbc.sql("""
                UPDATE leads SET bucket='MINE', owner_user_id=?, student_code=COALESCE(student_code, 'HV-' || id),
                    version=version+1
                WHERE id=? AND bucket='WEB_UNASSIGNED' AND owner_user_id IS NULL
                """).params(owner, id).update() == 1;
    }

    // #98/#99 Thêm mới (create=true) hoặc cập nhật (create=false) hồ sơ lead trong bucket MINE, tăng version khi sửa.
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

    // Gắn tài khoản học viên vào lead (không ghi đè nếu đã liên kết).
    public void link(UUID id, UUID studentId) {
        jdbc.sql("UPDATE leads SET linked_student_id=?, version=version+1 WHERE id=? AND linked_student_id IS NULL")
                .params(studentId, id).update();
    }
}
