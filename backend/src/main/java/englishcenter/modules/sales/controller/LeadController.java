package englishcenter.modules.sales.controller;

import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.sales.dto.LeadDtos.*;
import englishcenter.modules.sales.service.LeadService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Công] Phase 06 · Quản lý khách hàng tiềm năng (Lead) và dashboard hiệu suất của Sale (API #94–100).
@RestController
@RequestMapping("/staff/sales")
public class LeadController {
    private final LeadService leads;

    public LeadController(LeadService leads) {
        this.leads = leads;
    }

    // [#94 | Công] Xem chỉ số hiệu suất trong tháng của Sale đang đăng nhập.
    @GetMapping("/dashboard")
    Dashboard dashboard(@AuthenticationPrincipal SessionPrincipal caller) {
        return leads.dashboard(caller.user());
    }

    // [#95 | Công] Danh sách khách hàng theo bucket MINE (của mình) hoặc WEB_UNASSIGNED (từ web).
    // Ghép với @RequestMapping("/staff/sales") ở trên -> URL đầy đủ: GET /staff/sales/leads
    // Ví dụ gọi thực tế từ frontend: GET /staff/sales/leads?bucket=MINE&q=an&page=1&pageSize=20
    @GetMapping("/leads")
    LeadList list(
            // Lấy thông tin người dùng đang đăng nhập từ cookie JWT đã được filter xác thực trước đó.
            @AuthenticationPrincipal SessionPrincipal caller,
            // ?bucket=MINE|WEB_UNASSIGNED (không truyền thì mặc định MINE - chỉ khách của Sale này).
            @RequestParam(defaultValue = "MINE") Bucket bucket,
            // ?q=... từ khóa tìm kiếm (tên, SĐT, email, mã học viên). required=false nên có thể bỏ trống.
            @RequestParam(required = false) String q,
            // ?availableOnly=true dùng khi mở màn "Đăng ký khóa học" để chỉ hiện khách chưa giữ chỗ/đang học.
            @RequestParam(defaultValue = "false") boolean availableOnly,
            // ?registrationId=... dùng khi đang SỬA 1 ghi danh cũ để không tự loại chính khách hàng đó ra khỏi danh sách.
            @RequestParam(required = false) UUID registrationId,
            // Spring tự bind ?page=...&pageSize=... vào record PageQuery (mặc định page=1, pageSize=20);
            // @Valid kiểm tra ràng buộc @Min/@Max (page>=1, 1<=pageSize<=100), sai trả về lỗi 400.
            @Valid @ModelAttribute PageQuery page) {
        // Đẩy toàn bộ xuống tầng Service xử lý (caller.user() lấy thông tin user, role, scope, permissions).
        return leads.list(caller.user(), bucket, q, page, availableOnly, registrationId);
    }

    // [#96 | Công] Chi tiết 1 hồ sơ khách hàng do Sale phụ trách (kèm version để kiểm tra khi cập nhật).
    @GetMapping("/leads/{id}")
    Lead detail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return leads.detail(caller.user(), id);
    }

    // [#97 | Công] Kiểm tra trùng SĐT hoặc email với hồ sơ khách hàng khác trước khi tạo/sửa.
    @GetMapping("/leads/duplicates")
    Duplicates duplicates(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam(required = false) String phone,
                          @RequestParam(required = false) String email, @RequestParam(required = false) UUID excludeLeadId) {
        return leads.duplicates(caller.user(), phone, email, excludeLeadId);
    }

    // [#98 | Công] Tạo hồ sơ khách hàng mới thủ công (gán thẳng vào bucket MINE của Sale hiện tại).
    @PostMapping("/leads")
    @ResponseStatus(HttpStatus.CREATED)
    Lead create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody UpsertLeadRequest body) {
        return leads.save(caller.user(), null, body);
    }

    // [#99 | Công] Cập nhật thông tin và nhu cầu học của khách hàng (bắt buộc khớp version).
    @PatchMapping("/leads/{id}")
    Lead update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                @Valid @RequestBody UpsertLeadRequest body) {
        return leads.save(caller.user(), id, body);
    }

    // [#100 | Công] Nhận phụ trách khách hàng đăng ký từ website (chuyển WEB_UNASSIGNED -> MINE).
    @PostMapping("/leads/{id}/claim")
    Lead claim(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return leads.claim(caller.user(), id);
    }
}
