package englishcenter.modules.promotions.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.promotions.dto.PromotionDtos.*;
import englishcenter.modules.promotions.service.PromotionPricing;
import englishcenter.modules.promotions.service.PromotionService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Đạt] Phase 04 / 05 · Quản lý chương trình ưu đãi, voucher và tính học phí sau ưu đãi (API #140–145).
@RestController
public class PromotionController {
    private static final String ADMIN = "/staff/promotions";
    private final PromotionService service;
    private final PromotionPricing pricing;

    public PromotionController(PromotionService service, PromotionPricing pricing) {
        this.service = service;
        this.pricing = pricing;
    }

    // [#145 | Đạt] Cung cấp giá tự động sau ưu đãi công khai cho website theo khóa/lớp (không lộ mã voucher).
    @GetMapping("/public/course-prices")
    List<Price> prices() {
        return pricing.published();
    }

    // [#140 | Đạt] Xem danh sách chương trình ưu đãi, cơ sở áp dụng và giá tự động theo khóa/combo.
    @GetMapping(ADMIN)
    Catalog list(@AuthenticationPrincipal SessionPrincipal caller) {
        return service.catalog(caller.user());
    }

    // [#141 | Đạt] Tạo mới hoặc nhân bản chương trình ưu đãi/voucher.
    @PostMapping(ADMIN)
    @ResponseStatus(HttpStatus.CREATED)
    Program create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody Terms input) {
        return service.save(caller.user(),null,input);
    }

    // [#142 | Đạt] Cập nhật chương trình ưu đãi (kiểm tra version, khóa mã/mức giảm khi đã có lịch sử dùng).
    @PutMapping(ADMIN + "/{id}")
    Program update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                   @Valid @RequestBody Terms input) {
        return service.save(caller.user(),id,input);
    }

    // [#143 | Đạt] Bật/tắt trạng thái cài đặt chương trình ưu đãi.
    @PatchMapping(ADMIN + "/{id}/status")
    Program change(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                   @Valid @RequestBody Switch input) {
        return service.change(caller.user(),id,input);
    }

    // [#144 | Đạt] Xem lịch sử áp dụng ưu đãi (học viên, lớp, mức giảm, thời điểm dùng/hủy).
    @GetMapping(ADMIN + "/{id}/usages")
    List<Usage> history(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return service.history(caller.user(),id);
    }
}
