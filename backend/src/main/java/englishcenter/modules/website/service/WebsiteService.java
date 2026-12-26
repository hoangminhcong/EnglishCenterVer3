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
    public ConsultationResponse submit(UUID studentId, PublicConsultationRequest input) {
        UUID id = UUID.randomUUID();
        try {
            var result = website.insertLead(id, studentId, input);
            if (result.studying()) {
                // Không tiết lộ hồ sơ hay lớp học từ số điện thoại trên form công khai.
                throw new ApiException(BAD_REQUEST,
                        "Không thể nhận đăng ký tư vấn với thông tin này. Vui lòng liên hệ trung tâm nếu cần hỗ trợ.");
            }
            if (!result.created()) {
                throw new ApiException(BAD_REQUEST, "Khóa học hoặc cơ sở không còn nhận tư vấn. Vui lòng chọn lại.");
            }
        } catch (DuplicateKeyException ex) {
            throw new ApiException(BAD_REQUEST, "Email này đã được đăng ký tư vấn.");
        }
        return new ConsultationResponse(id, "Đã nhận đăng ký tư vấn. Trung tâm sẽ sớm liên hệ với bạn.");
    }
}
