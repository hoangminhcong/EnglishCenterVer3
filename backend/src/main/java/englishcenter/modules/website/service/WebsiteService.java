package englishcenter.modules.website.service;

import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.website.dto.WebsiteDtos.*;
import englishcenter.modules.website.repository.WebsiteRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

@Service
@Transactional(readOnly = true)
public class WebsiteService {
    private final WebsiteRepository website;

    public WebsiteService(WebsiteRepository website) {
        this.website = website;
    }

    public SiteMedia siteMedia() {
        return website.siteMedia();
    }

    public List<ScheduleSlotDto> slots() {
        return website.slots();
    }

    public List<PublicScheduleClassDto> schedules(UUID branchId, UUID courseId, Integer month, Integer year) {
        return website.schedules(branchId, courseId, month, year);
    }

    @Transactional
    public ConsultationResponse submit(PublicConsultationRequest input) {
        UUID id = UUID.randomUUID();
        try {
            if (!website.insertLead(id, input)) {
                throw new ApiException(BAD_REQUEST, "Khóa học hoặc cơ sở không còn nhận tư vấn. Vui lòng chọn lại.");
            }
        } catch (DuplicateKeyException ex) {
            throw new ApiException(BAD_REQUEST, "Email này đã được đăng ký tư vấn.");
        }
        return new ConsultationResponse(id, "Đã nhận đăng ký tư vấn. Trung tâm sẽ sớm liên hệ với bạn.");
    }
}
