package englishcenter.modules.iam.controller;

import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.iam.dto.AdminRequests.*;
import englishcenter.modules.iam.dto.AdminResponses.*;
import englishcenter.modules.iam.dto.ManagedUserAccountDto;
import englishcenter.modules.iam.service.AdminAccountService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import static org.springframework.http.HttpStatus.CREATED;

// [Phụ trách: Anh Đoàn] Phase 02 · Quản trị tài khoản nhân sự, học viên & ma trận vai trò cố định (API #50–56).
@RestController
@RequestMapping("/staff")
public class AdminAccountController {
    private final AdminAccountService service;

    public AdminAccountController(AdminAccountService service) {
        this.service = service;
    }

    // [#50 | Anh Đoàn] Xem ma trận 5 vai trò nhân sự cố định và bộ quyền tương ứng.
    @GetMapping("/roles")
    Matrix roles(@AuthenticationPrincipal SessionPrincipal caller) {
        return service.roles(caller.user());
    }

    // [#51 | Anh Đoàn] Tra cứu danh sách tài khoản Nhân sự / Học viên có lọc và phân trang.
    @GetMapping("/users")
    Accounts list(@AuthenticationPrincipal SessionPrincipal caller, @Valid @ModelAttribute Filter filter,
                  @Valid @ModelAttribute PageQuery page) {
        return service.list(caller.user(), filter, page);
    }

    // [#52 | Anh Đoàn] Admin tạo tài khoản nhân sự mới và cấp mật khẩu tạm lần đầu.
    // Bước 1 (Chặng 1 - Admin tạo tài khoản nhân sự): POST /api/v1/staff/users
    // - Đã qua SecurityConfig yêu cầu JWT thuộc cổng PORTAL_STAFF.
    // - @Valid kiểm tra dữ liệu đầu vào trong AdminRequests.Create (họ tên, username, email, role hợp lệ).
    // - Trả 201 Created + Cache-Control: no-store để không lưu cache phản hồi có chứa mật khẩu tạm.
    @PostMapping("/users")
    ResponseEntity<Created> create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody Create input) {
        return ResponseEntity.status(CREATED).cacheControl(CacheControl.noStore()).body(service.create(caller, input));
    }

    // [#53 | Anh Đoàn] Cập nhật hồ sơ, cơ sở, phòng ban, vai trò của tài khoản nhân sự.
    @PatchMapping("/users/{id}")
    ManagedUserAccountDto update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                 @Valid @RequestBody Update input) {
        return service.update(caller, id, input);
    }

    // [#54 | Anh Đoàn] Khóa tài khoản nhân sự hoặc học viên và thu hồi phiên đang hoạt động.
    @PostMapping("/users/{id}/lock")
    ManagedUserAccountDto lock(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                               @Valid @RequestBody(required = false) StatusChange input) {
        return service.changeStatus(caller, id, true, input);
    }

    // [#55 | Anh Đoàn] Mở khóa tài khoản nhân sự hoặc học viên.
    @PostMapping("/users/{id}/unlock")
    ManagedUserAccountDto unlock(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                 @Valid @RequestBody(required = false) StatusChange input) {
        return service.changeStatus(caller, id, false, input);
    }

    // [#56 | Anh Đoàn] Đặt lại mật khẩu tạm cho nhân sự và hủy phiên cũ.
    @PostMapping("/users/{id}/password-reset")
    ResponseEntity<PasswordReset> reset(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.reset(caller, id));
    }
}
