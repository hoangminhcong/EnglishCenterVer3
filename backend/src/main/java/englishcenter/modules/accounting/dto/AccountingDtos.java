package englishcenter.modules.accounting.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.*;

public final class AccountingDtos {
    private AccountingDtos() {}

    public enum Method { BANK, CASH }
    public enum Category { PRINT, UTILITIES, MARKETING, RENT, EQUIPMENT, OTHER }
    public record Option(UUID id, String name) {}
    public record BranchTotal(UUID branchId, String name, int receipts, long income, int pendingCount,
            long pending, long refunds, long salaries, long expenses, long profit) {}
    public record ProductTotal(UUID branchId, String product, int receipts, long income) {}
    public record Overview(List<BranchTotal> branches, List<ProductTotal> products) {}

    public record Payment(UUID id, UUID enrollmentId, String code, String originalCode, String status,
            String studentName, String phone, String product, UUID branchId, String branch, String sale,
            long originalVnd, long amountVnd, long refundableVnd, String method, String reference,
            String reason, LocalDate bookedOn, int version, String classCode, LocalDate startDate) {}
    public record Payments(List<Option> branches, List<Payment> items) {}
    public record RefundOption(UUID enrollmentId, String code, String studentName, String product,
            String branch, String classCode, LocalDate startDate, LocalDate bookedOn, long amountVnd, long refundableVnd) {}
    public record Approval(@NotNull @Positive Integer version, @NotNull Method method,
            @Size(max=100) String reference) {}
    public record Refund(@NotNull UUID id, @NotNull UUID enrollmentId, @NotNull Method method,
            @NotNull @Positive @Max(999999999999L) Long amountVnd, @NotBlank @Size(max=500) String reason) {}

    public record Expense(UUID id, String code, String category, String description, UUID branchId,
            String method, long amountVnd, LocalDate bookedOn) {}
    public record Expenses(List<Option> branches, List<Expense> items, long cash, long bank) {}
    public record NewExpense(@NotNull UUID id, @NotNull Category category, UUID branchId, @NotNull Method method,
            @NotNull @Positive @Max(999999999999L) Long amountVnd, @NotBlank @Size(max=500) String description) {}
}
