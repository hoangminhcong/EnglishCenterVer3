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

@RestController
@RequestMapping("/staff/accounting")
public class AccountingController {
    private final AccountingService accounts;
    private final PayrollService payroll;

    public AccountingController(AccountingService accounts, PayrollService payroll) {
        this.accounts = accounts;
        this.payroll = payroll;
    }

    @GetMapping("/overview")
    Overview overview(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String month) {
        return accounts.overview(caller.user(), month);
    }

    @GetMapping("/payments")
    Payments payments(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String month) {
        return accounts.payments(caller.user(), month);
    }

    @GetMapping("/refundable-payments")
    List<RefundOption> refundablePayments(@AuthenticationPrincipal SessionPrincipal caller) {
        return accounts.refundablePayments(caller.user());
    }

    @PostMapping("/payments/{id}/approve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void approve(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id, @Valid @RequestBody Approval body) {
        accounts.approve(caller.user(), id, body);
    }

    @PostMapping("/refunds")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void refund(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody Refund body) {
        accounts.refund(caller.user(), body);
    }

    @GetMapping("/expenses")
    Expenses expenses(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String month) {
        return accounts.expenses(caller.user(), month);
    }

    @PostMapping("/expenses")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void expense(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody NewExpense body) {
        accounts.expense(caller.user(), body);
    }

    @GetMapping("/payroll/{month}")
    Payroll payroll(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month) {
        return payroll.payroll(caller.user(), month);
    }

    @PutMapping("/payroll/{month}/rates")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void configure(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @Valid @RequestBody Configure body) {
        payroll.configure(caller.user(), month, body);
    }

    @PutMapping("/payroll/{month}/employees/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void edit(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @PathVariable UUID id, @Valid @RequestBody Edit body) {
        payroll.edit(caller.user(), month, id, body);
    }

    @PostMapping("/payroll/{month}/employees/{id}/pay")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void pay(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @PathVariable UUID id, @Valid @RequestBody Pay body) {
        payroll.pay(caller.user(), month, id, body);
    }

    @PutMapping("/payroll/{month}/lock")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void lock(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable String month, @Valid @RequestBody Lock body) {
        payroll.lock(caller.user(), month, body);
    }
}
