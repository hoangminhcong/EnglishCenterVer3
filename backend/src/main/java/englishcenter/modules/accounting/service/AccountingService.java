package englishcenter.modules.accounting.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.accounting.dto.AccountingDtos.*;
import englishcenter.modules.accounting.repository.AccountingRepository;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Đạt] Phase 14 · Nghiệp vụ Kế toán: tổng quan tài chính, duyệt thu, hoàn học phí trước khai giảng và chi phí vận hành (API #146–151, #157).
@Service
@Transactional(readOnly = true)
public class AccountingService {
    private final AccountingRepository repo;
    private final Clock clock;

    public AccountingService(AccountingRepository repo, Clock clock) {
        this.repo = repo;
        this.clock = clock;
    }

    static void require(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"ACCOUNTANT".equals(user.role())
                || !"ALL".equals(user.scopeType()) || !user.permissions().contains("finance." + permission)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác kế toán này.");
        }
    }

    static LocalDate start(String month) {
        try {
            var period = YearMonth.parse(month);
            if (period.getYear() >= 1900 && period.getYear() <= 9999) return period.atDay(1);
        } catch (DateTimeParseException ignored) {
            // Cùng thông báo với trường hợp năm ngoài phạm vi.
        }
        throw new ApiException(BAD_REQUEST, "Kỳ phải có dạng YYYY-MM.");
    }

    // [#146 | Đạt] Tổng hợp số liệu tài chính theo tháng (doanh thu, hoàn tiền, lương, chi phí, lợi nhuận).
    public Overview overview(AuthUserSession user, String month) {
        require(user, "dashboard.view");
        return repo.overview(start(month));
    }

    // [#147 | Đạt] Xem danh sách khoản chờ duyệt, phiếu thu và phiếu hoàn học phí trong tháng.
    public Payments payments(AuthUserSession user, String month) {
        require(user, "payments.view");
        return repo.payments(start(month), LocalDate.now(clock));
    }

    // [#157 | Đạt] Tra cứu tất cả biên lai đã duyệt còn số dư và đủ điều kiện hoàn trước ngày khai giảng (không giới hạn kỳ).
    public List<RefundOption> refundablePayments(AuthUserSession user) {
        require(user, "payments.view");
        require(user, "refunds.create");
        return repo.refundablePayments(LocalDate.now(clock));
    }

    // [#148 | Đạt] Duyệt thu đủ học phí (tạo phiếu thu PT-, chống trùng mã giao dịch ngân hàng và khóa sửa/hủy ở Sale).
    @Transactional
    public void approve(AuthUserSession user, UUID id, Approval body) {
        require(user, "payments.update");
        try {
            if (!repo.approve(id, body, user.userId(), LocalDate.now(clock))) {
                throw new ApiException(CONFLICT, "Phiếu đã thay đổi hoặc không còn chờ duyệt. Hãy tải lại.");
            }
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Phiếu hoặc mã giao dịch đã được đối soát.");
        }
    }

    // [#149 | Đạt] Lập phiếu hoàn học phí trước ngày khai giảng: khóa biên lai, kiểm tra số dư còn lại và hủy ghi danh ở lần hoàn đầu.
    @Transactional
    public void refund(AuthUserSession user, Refund body) {
        require(user, "refunds.create");
        var today = LocalDate.now(clock);
        var id = body.enrollmentId();
        var receipt = repo.lockReceipt(id, today)
                .orElseThrow(() -> new ApiException(CONFLICT, "Không tìm thấy phiếu thu đã duyệt."));
        if (!receipt.beforeStart()) {
            throw new ApiException(CONFLICT, "Lớp đã khai giảng. Không thể hoàn học phí.");
        }
        // Đọc số tiền đã hoàn sau khi khóa để tính cả lần hoàn vừa được giao dịch khác ghi nhận.
        long used = repo.refunded(id);
        if (!receipt.enrolled() && used == 0) {
            throw new ApiException(CONFLICT, "Ghi danh không còn hiệu lực.");
        }
        if (body.amountVnd() > receipt.amountVnd() - used || !repo.refund(body, user.userId(), today)) {
            throw new ApiException(CONFLICT, "Phiếu trùng hoặc số tiền vượt quá số còn được hoàn.");
        }
        if (receipt.enrolled()) repo.cancelEnrollment(id);
    }

    // [#150 | Đạt] Xem danh sách chi phí vận hành và số dư sổ quỹ trong tháng.
    public Expenses expenses(AuthUserSession user, String month) {
        require(user, "expenses.view");
        return repo.expenses(start(month));
    }

    // [#151 | Đạt] Lập phiếu chi vận hành mới (kiểm tra cơ sở còn hoạt động và chống tạo trùng).
    @Transactional
    public void expense(AuthUserSession user, NewExpense body) {
        require(user, "expenses.create");
        if (!repo.expense(body, user.userId(), LocalDate.now(clock))) {
            throw new ApiException(CONFLICT, "Phiếu đã được tạo hoặc cơ sở không còn hoạt động.");
        }
    }
}
