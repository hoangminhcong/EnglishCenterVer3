package englishcenter.modules.accounting.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.accounting.dto.AccountingDtos.*;
import englishcenter.modules.accounting.dto.PayrollDtos.*;
import englishcenter.modules.accounting.service.AccountingService;
import englishcenter.modules.accounting.service.PayrollService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Đạt] Phase 14 · Kế toán: đối soát thu/hoàn học phí, chi phí, sổ quỹ và bảng lương (API #146–157).
@RestController
@RequestMapping("/staff/accounting")
public class AccountingController {
    private final AccountingService accounts;
    private final PayrollService payroll;

    public AccountingController(AccountingService accounts, PayrollService payroll) {
        this.accounts = accounts;
        this.payroll = payroll;
    }

    // [#146 | Đạt] Xem tổng quan tài chính theo tháng (doanh thu, hoàn tiền, lương, chi phí, lợi nhuận).
    @GetMapping("/overview")
    Overview overview(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String month) {
        return accounts.overview(caller.user(), month);
    }

    // [#147 | Đạt] Xem lịch sử phiếu thu và hoàn học phí theo tháng.
    @GetMapping("/payments")
    Payments payments(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String month) {
        return accounts.payments(caller.user(), month);
    }

    // [#157 | Đạt] Tra cứu tất cả biên lai đã duyệt còn số dư đủ điều kiện hoàn trước khai giảng.
    @GetMapping("/refundable-payments")
    List<RefundOption> refundablePayments(@AuthenticationPrincipal SessionPrincipal caller) {
        return accounts.refundablePayments(caller.user());
    }

    // [#148 | Đạt] Duyệt thu đủ học phí cho ghi danh (khóa sửa/hủy ở phía Sale).
    @PostMapping("/payments/{id}/approve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void approve(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id, @Valid @RequestBody Approval body) {
        accounts.approve(caller.user(), id, body);
    }

    // [#149 | Đạt] Kiểm tra lại điều kiện #157, lập phiếu hoàn học phí trước khai giảng và hủy ghi danh.
    @PostMapping("/refunds")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void refund(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody Refund body) {
        accounts.refund(caller.user(), body);
    }

    // [#150 | Đạt] Xem danh sách chi phí vận hành và số dư sổ quỹ theo tháng.
    @GetMapping("/expenses")
    Expenses expenses(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String month) {
        return accounts.expenses(caller.user(), month);
    }

    // [#151 | Đạt] Lập phiếu chi vận hành mới.
    @PostMapping("/expenses")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void expense(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody NewExpense body) {
        accounts.expense(caller.user(), body);
    }

    // [#152 | Đạt] Xem bảng lương tháng (GV, Giáo vụ, Sale) và danh mục khóa học đang hoạt động.
    @GetMapping("/payroll/{month}")
    Payroll payroll(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month) {
        return payroll.payroll(caller.user(), month);
    }

    // [#153 | Đạt] Cập nhật định mức và đơn giá giảng dạy theo khóa học.
    @PutMapping("/payroll/{month}/rates")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void configure(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @Valid @RequestBody Configure body) {
        payroll.configure(caller.user(), month, body);
    }

    // [#154 | Đạt] Điều chỉnh khoản thưởng/phạt hoặc lương cá nhân trong kỳ.
    @PutMapping("/payroll/{month}/employees/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void edit(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @PathVariable UUID id, @Valid @RequestBody Edit body) {
        payroll.edit(caller.user(), month, id, body);
    }

    // [#155 | Đạt] Xác nhận đã chuyển lương cho nhân sự trong kỳ.
    @PostMapping("/payroll/{month}/employees/{id}/pay")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void pay(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @PathVariable UUID id, @Valid @RequestBody Pay body) {
        payroll.pay(caller.user(), month, id, body);
    }

    // [#156 | Đạt] Khóa hoặc mở lại kỳ lương tháng.
    @PutMapping("/payroll/{month}/lock")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void lock(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @Valid @RequestBody Lock body) {
        payroll.lock(caller.user(), month, body);
    }
}
