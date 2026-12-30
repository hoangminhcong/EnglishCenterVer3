package englishcenter.modules.sales.service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.common.normalization.ContactNormalizer;
import englishcenter.common.pagination.PageQuery;
import englishcenter.common.validation.WebUrls;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.sales.dto.LeadDtos.*;
import englishcenter.modules.sales.repository.LeadRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Công] Phase 06 · Xử lý nghiệp vụ khách hàng (Lead): dashboard, tìm kiếm, kiểm tra trùng, tạo/sửa và nhận khách từ web (API #94–100).
@Service
@Transactional(readOnly = true)
public class LeadService {
    private final LeadRepository leads;
    private final Clock clock;

    public LeadService(LeadRepository leads, Clock clock) {
        this.leads = leads;
        this.clock = clock;
    }

    // [#94 | Công] Thống kê khách hàng mới, số khách đã ghi danh và tỷ lệ chuyển đổi trong tháng hiện tại.
    public Dashboard dashboard(AuthUserSession user) {
        SalesAccess.require(user, "sales.dashboard.view");
        // Lấy mốc [đầu tháng, đầu tháng sau) theo múi giờ của clock để lọc created_at.
        var start = LocalDate.now(clock).withDayOfMonth(1).atStartOfDay(clock.getZone());
        return leads.dashboard(user.userId(), start.toOffsetDateTime(), start.plusMonths(1).toOffsetDateTime());
    }

    // [#95 | Công] Lấy danh sách khách hàng có tìm kiếm và phân trang.
    // Tầng Service chỉ kiểm tra quyền và quy tắc nghiệp vụ, KHÔNG tự lọc hay cắt trang trong RAM
    // mà truyền điều kiện xuống LeadRepository để PostgreSQL lọc/tìm/phân trang trực tiếp bằng SQL.
    public LeadList list(AuthUserSession user, Bucket bucket, String q, PageQuery page,
                         boolean availableOnly, UUID registrationId) {
        // Bước 1: Kiểm tra bắt buộc người gọi là nhân viên SALES và có quyền "sales.leads.view".
        SalesAccess.require(user, "sales.leads.view");

        // Bước 2: Nếu màn hình gọi API để chọn khách ghi danh (availableOnly = true):
        if (availableOnly) {
            // - Chưa có registrationId => đang TẠO ghi danh mới -> cần quyền "sales.registrations.create".
            // - Đã có registrationId   => đang SỬA ghi danh cũ  -> cần quyền "sales.registrations.update".
            SalesAccess.require(user, registrationId == null ? "sales.registrations.create" : "sales.registrations.update");
            // Chỉ cho phép ghi danh với khách đã nằm trong bucket MINE (không ghi danh thẳng khách chưa nhận từ web).
            if (bucket != Bucket.MINE) throw new ApiException(BAD_REQUEST, "Chỉ chọn khách hàng đang phụ trách.");
        }

        // Bước 3: Gọi Repository truy vấn DB.
        // - user.userId(): ID Sale đang đăng nhập (dùng lọc owner_user_id khi bucket = MINE).
        // - Nếu availableOnly = true thì truyền ngày hôm nay theo múi giờ clock để SQL kiểm tra lớp còn đang học;
        //   nếu false thì truyền null (tắt bộ lọc ghi danh trùng).
        return leads.list(user.userId(), bucket, q, page, availableOnly ? LocalDate.now(clock) : null, registrationId);
    }

    // [#96 | Công] Lấy chi tiết 1 khách hàng, đảm bảo thuộc quyền phụ trách (MINE) của Sale hiện tại.
    public Lead detail(AuthUserSession user, UUID id) {
        SalesAccess.require(user, "sales.leads.view");
        return mine(user, id, false);
    }

    // Kiểm tra hồ sơ tồn tại và thuộc đúng Sale đang đăng nhập; lock=true để khóa dòng khi cập nhật.
    Lead mine(AuthUserSession user, UUID id, boolean lock) {
        var lead = leads.find(id, lock).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy khách hàng."));
        if (!user.userId().equals(lead.ownerUserId()) || !"MINE".equals(lead.bucket())) {
            throw new ApiException(FORBIDDEN, "Khách hàng ngoài phạm vi phụ trách.");
        }
        return lead;
    }

    // Liên kết hồ sơ khách với tài khoản học viên nếu chưa được liên kết trước đó.
    void linkStudent(Lead lead, UUID studentId) {
        if (studentId != null && lead.linkedStudentId() == null) {
            leads.link(lead.leadId(), studentId);
        }
    }

    // [#97 | Công] Chuẩn hóa SĐT/email rồi kiểm tra trùng lặp; khi sửa thì bỏ qua chính excludeId.
    public Duplicates duplicates(AuthUserSession user, String phone, String email, UUID excludeId) {
        SalesAccess.require(user, "sales.leads.create", "sales.leads.update");
        if (excludeId != null) mine(user, excludeId, false);
        return leads.duplicates(ContactNormalizer.vietnamesePhone(phone), ContactNormalizer.identifierKey(email), excludeId);
    }

    // [#98 (id == null), #99 (id != null) | Công] Tạo mới hoặc cập nhật khách hàng có kiểm tra version.
    @Transactional
    public Lead save(AuthUserSession user, UUID id, UpsertLeadRequest input) {
        boolean create = id == null;
        SalesAccess.require(user, create ? "sales.leads.create" : "sales.leads.update");
        if (create) id = UUID.randomUUID();
        else SalesAccess.checkVersion(input.version(), mine(user, id, true).version());
        WebUrls.url(input.facebookUrl(), false);
        try {
            leads.save(id, user.userId(), input, create);
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Email đã gắn với hồ sơ khách hàng khác.");
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(BAD_REQUEST, "Vui lòng kiểm tra khóa học và cơ sở đã chọn.");
        }
        return mine(user, id, false);
    }

    // [#100 | Công] Nhận khách từ website: cập nhật có điều kiện để tránh 2 Sale cùng nhận 1 hồ sơ.
    @Transactional
    public Lead claim(AuthUserSession user, UUID id) {
        SalesAccess.require(user, "sales.leads.update");
        if (!leads.claim(id, user.userId())) {
            if (leads.find(id, false).isEmpty()) throw new ApiException(NOT_FOUND, "Không tìm thấy khách hàng.");
            throw new ApiException(CONFLICT, "Khách hàng đã có người tư vấn.");
        }
        return mine(user, id, false);
    }
}
