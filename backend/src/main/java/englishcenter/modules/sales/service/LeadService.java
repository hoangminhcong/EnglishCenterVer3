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

@Service
@Transactional(readOnly = true)
public class LeadService {
    private final LeadRepository leads;
    private final Clock clock;

    public LeadService(LeadRepository leads, Clock clock) {
        this.leads = leads;
        this.clock = clock;
    }

    public Dashboard dashboard(AuthUserSession user) {
        SalesAccess.require(user, "sales.dashboard.view");
        var start = LocalDate.now(clock).withDayOfMonth(1).atStartOfDay(clock.getZone());
        return leads.dashboard(user.userId(), start.toOffsetDateTime(), start.plusMonths(1).toOffsetDateTime());
    }

    public LeadList list(AuthUserSession user, Bucket bucket, String q, PageQuery page,
                         boolean availableOnly, UUID registrationId) {
        SalesAccess.require(user, "sales.leads.view");
        if (availableOnly) {
            SalesAccess.require(user, registrationId == null ? "sales.registrations.create" : "sales.registrations.update");
            if (bucket != Bucket.MINE) throw new ApiException(BAD_REQUEST, "Chỉ chọn khách hàng đang phụ trách.");
        }
        return leads.list(user.userId(), bucket, q, page, availableOnly ? LocalDate.now(clock) : null, registrationId);
    }

    public Lead detail(AuthUserSession user, UUID id) {
        SalesAccess.require(user, "sales.leads.view");
        return mine(user, id, false);
    }

    Lead mine(AuthUserSession user, UUID id, boolean lock) {
        var lead = leads.find(id, lock).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy khách hàng."));
        if (!user.userId().equals(lead.ownerUserId()) || !"MINE".equals(lead.bucket())) {
            throw new ApiException(FORBIDDEN, "Khách hàng ngoài phạm vi phụ trách.");
        }
        return lead;
    }

    void linkStudent(Lead lead, UUID studentId) {
        if (studentId != null && lead.linkedStudentId() == null) {
            leads.link(lead.leadId(), studentId);
        }
    }

    public Duplicates duplicates(AuthUserSession user, String phone, String email, UUID excludeId) {
        SalesAccess.require(user, "sales.leads.create", "sales.leads.update");
        if (excludeId != null) mine(user, excludeId, false);
        return leads.duplicates(ContactNormalizer.vietnamesePhone(phone), ContactNormalizer.identifierKey(email), excludeId);
    }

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
