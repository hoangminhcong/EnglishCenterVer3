package englishcenter.modules.sales.controller;

import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.common.validation.IdempotencyKey;
import englishcenter.modules.sales.dto.RegistrationDtos.*;
import englishcenter.modules.sales.service.RegistrationService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// API ghi danh khóa học/combo, xem trước học phí - ưu đãi, cập nhật và hủy đăng ký của Sale.
@RestController
public class RegistrationController {
    private static final String REGISTRATIONS = "/staff/sales/registrations";
    private final RegistrationService registrations;

    public RegistrationController(RegistrationService registrations) {
        this.registrations = registrations;
    }

    // #101 Lấy danh sách khóa lẻ/combo và các chương trình ưu đãi phù hợp theo khách hàng và lớp.
    @GetMapping("/registration-options")
    Options options(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam Kind kind,
                    @RequestParam(required = false) UUID courseId, @RequestParam(required = false) UUID comboId,
                    @RequestParam(required = false) UUID leadId, @RequestParam(required = false) UUID registrationId) {
        return registrations.options(caller.user(), kind, courseId, comboId, leadId, registrationId);
    }

    // #102 Danh sách hồ sơ ghi danh đang hiệu lực (ENROLLED) của Sale theo tháng/năm và phân trang.
    @GetMapping(REGISTRATIONS)
    RegistrationList list(@AuthenticationPrincipal SessionPrincipal caller,
                          @RequestParam(required = false) @Min(1) @Max(12) Integer month,
                          @RequestParam(required = false) @Min(2020) Integer year,
                          @Valid @ModelAttribute PageQuery page) {
        return registrations.list(caller.user(), month, year, page);
    }

    // #103 Chi tiết 1 hồ sơ ghi danh thuộc phụ trách của Sale hiện tại.
    @GetMapping(REGISTRATIONS + "/{id}")
    Registration detail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return registrations.detail(caller.user(), id);
    }

    // #104 Xem trước thông tin lớp, cam kết đầu ra, học phí sau ưu đãi và cảnh báo trước khi chốt ghi danh.
    @PostMapping(REGISTRATIONS + "/preview")
    Preview preview(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody RegistrationRequest body) {
        return registrations.preview(caller.user(), body);
    }

    // #105 Tạo mới ghi danh (hỗ trợ Idempotency-Key để chống gửi trùng request).
    @PostMapping(REGISTRATIONS)
    @ResponseStatus(HttpStatus.CREATED)
    Registration create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody RegistrationRequest body,
                        @RequestHeader(name = "Idempotency-Key", required = false) @IdempotencyKey String key) {
        return registrations.create(caller.user(), body, key);
    }

    // #106 Cập nhật hồ sơ ghi danh khi chưa đối soát học phí (bắt buộc khớp version).
    @PutMapping(REGISTRATIONS + "/{id}")
    Registration update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody RegistrationRequest body) {
        return registrations.update(caller.user(), id, body);
    }

    // #107 Hủy ghi danh (ENROLLED -> CANCELLED) khi chưa đối soát và chưa có điểm trong lớp.
    @PostMapping(REGISTRATIONS + "/{id}/status")
    Registration cancel(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody CancelRequest body) {
        return registrations.cancel(caller.user(), id, body);
    }
}
