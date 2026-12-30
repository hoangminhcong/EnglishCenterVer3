package englishcenter.modules.accounting.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.accounting.dto.AccountingDtos.Option;
import englishcenter.modules.accounting.dto.PayrollDtos.*;
import englishcenter.modules.accounting.repository.PayrollRepository;
import englishcenter.modules.accounting.repository.PayrollRepository.Work;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static englishcenter.modules.accounting.service.AccountingService.*;
import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Đạt] Phase 14 · Nghiệp vụ tính lương, định mức đơn giá, chi lương và khóa kỳ lương (API #152–156).
@Service
@Transactional(readOnly = true)
public class PayrollService {
    private final PayrollRepository repo;
    private final Clock clock;

    public PayrollService(PayrollRepository repo, Clock clock) {
        this.repo = repo;
        this.clock = clock;
    }

    // [#152 | Đạt] Tải bảng lương tháng (tự làm mới công dạy GV, lớp Giáo vụ, doanh số Sale nếu kỳ chưa khóa).
    public Payroll payroll(AuthUserSession user, String month) {
        require(user, "payroll.view");
        return load(start(month), null);
    }

    // Mọi thao tác ghi khóa cùng dòng cấu hình trước khi đối chiếu cả hai phiên bản.
    private Payroll load(LocalDate month, Revision revision) {
        var settings = repo.settings(revision != null);
        var period = repo.period(month);
        if (revision != null && (revision.version() != period.version()
                || revision.settingsVersion() != settings.version())) {
            throw new ApiException(CONFLICT, "Bảng lương đã thay đổi. Vui lòng tải lại.");
        }
        var lines = period.locked() ? period.lines() : refresh(month, period.lines(), settings.rates());
        return new Payroll(period.version(), settings.version(), period.locked(), repo.courses(), settings.rates(), lines);
    }

    private List<Line> refresh(LocalDate month, List<Line> saved, Rates rates) {
        var byEmployee = new LinkedHashMap<UUID, Line>();
        for (var line : saved) byEmployee.put(line.employeeId(), line);
        var work = repo.work(month, LocalDate.now(clock)).stream().collect(Collectors.groupingBy(Work::employeeId));
        var current = new ArrayList<Line>();
        for (var person : repo.people(month)) {
            var old = byEmployee.remove(person.id());
            if (old != null && old.paid()) {
                current.add(old);
                continue;
            }
            var prior = old != null && old.role().equals(person.role()) ? old : null;
            var prices = new HashMap<>(rates.teacher());
            if (prior != null) prior.teaching().forEach(t -> prices.put(t.courseId(), t.rate()));
            var teaching = work.getOrDefault(person.id(), List.of()).stream()
                    .map(w -> new Teaching(w.courseId(), w.course(), w.sessions(), prices.getOrDefault(w.courseId(), 0L)))
                    .toList();
            boolean academic = "ACADEMIC".equals(person.role());
            boolean sale = "SALES".equals(person.role());
            var line = new Line(person.id(), person.employeeCode(), person.name(),
                    person.role(), 0, academic ? person.classes() : 0, 0, sale ? person.revenue() : 0,
                    BigDecimal.ZERO, academic || sale ? List.of() : teaching, 0, false);
            if (prior == null) current.add(defaults(line, rates));
            else current.add(calculate(line, prior.base(), prior.perClass(), prior.percent(), prices, false));
        }
        // Tài khoản đã khóa hoặc đổi vai trò vẫn giữ phiếu đã chi.
        byEmployee.values().stream().filter(Line::paid).forEach(current::add);
        return current;
    }

    private static Line defaults(Line line, Rates rates) {
        long base = switch (line.role()) {
            case "ACADEMIC" -> rates.academicBase();
            case "SALES" -> rates.salesBase();
            default -> line.base(); // phụ cấp riêng của giảng viên
        };
        return calculate(line, base, rates.perClass(), rates.percent(), rates.teacher(), false);
    }

    private static Line calculate(Line line, long base, long perClass, BigDecimal percent, Map<UUID, Long> prices,
            boolean paid) {
        var teaching = line.teaching().stream().map(t -> new Teaching(t.courseId(), t.course(),
                t.sessions(), prices.getOrDefault(t.courseId(), t.rate()))).toList();
        if (!"SALES".equals(line.role())) percent = BigDecimal.ZERO;
        if (!"ACADEMIC".equals(line.role())) perClass = 0;
        long commission = BigDecimal.valueOf(line.revenue()).multiply(percent).movePointLeft(2)
                .setScale(0, RoundingMode.HALF_UP).longValueExact();
        long total = base + commission + line.classes() * perClass;
        for (var course : teaching) total = Math.addExact(total, Math.multiplyExact(course.sessions(), course.rate()));
        return new Line(line.employeeId(), line.employeeCode(), line.name(),
                line.role(), base, line.classes(), perClass, line.revenue(), percent, teaching, total, paid);
    }

    private static void requireOpen(Payroll payroll) {
        if (payroll.locked()) throw new ApiException(CONFLICT, "Kỳ lương đã khóa sổ.");
    }

    // [#153 | Đạt] Cập nhật định mức lương cứng, hoa hồng, phụ cấp lớp và đơn giá giảng dạy theo khóa (chỉ khi kỳ mở).
    @Transactional
    public void configure(AuthUserSession user, String month, Configure body) {
        require(user, "payroll.update");
        var date = start(month);
        var payroll = load(date, body.revision());
        requireOpen(payroll);
        var ids = payroll.courses().stream().map(Option::id).collect(Collectors.toSet());
        if (!ids.containsAll(body.rates().teacher().keySet())) {
            throw new ApiException(BAD_REQUEST, "Khóa học không tồn tại hoặc không còn hoạt động.");
        }
        var prices = new HashMap<>(payroll.rates().teacher());
        prices.putAll(body.rates().teacher());
        var input = body.rates();
        var rates = new Rates(prices, input.academicBase(), input.perClass(), input.salesBase(), input.percent());
        var lines = payroll.lines().stream().map(l -> l.paid() || !body.apply() ? l : defaults(l, rates)).toList();
        repo.save(date, false, lines, user.userId());
        repo.configure(rates, user.userId());
    }

    // [#154 | Đạt] Điều chỉnh lương cứng, phụ cấp, % hoa hồng hoặc đơn giá dạy cá nhân của 1 nhân sự chưa chi trả.
    @Transactional
    public void edit(AuthUserSession user, String month, UUID employeeId, Edit body) {
        require(user, "payroll.update");
        change(user, start(month), employeeId, body.revision(), body, null);
    }

    // [#155 | Đạt] Xác nhận đã chi lương cho nhân sự (kiểm tra kỳ không ở tương lai, đơn giá > 0, khớp số tiền và ghi salary_payments).
    @Transactional
    public void pay(AuthUserSession user, String month, UUID employeeId, Pay body) {
        require(user, "payroll.pay");
        change(user, start(month), employeeId, body.revision(), null, body.expectedTotal());
    }

    private void change(AuthUserSession user, LocalDate date, UUID employeeId, Revision revision, Edit edit, Long amount) {
        var payroll = load(date, revision);
        requireOpen(payroll);
        var lines = new ArrayList<>(payroll.lines());
        var old = lines.stream().filter(l -> l.employeeId().equals(employeeId)).findFirst()
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy nhân sự trong kỳ lương."));
        if (old.paid()) throw new ApiException(CONFLICT, "Phiếu lương đã chi trả.");
        Line next;
        if (edit != null) {
            var ids = old.teaching().stream().map(Teaching::courseId).collect(Collectors.toSet());
            if (!ids.equals(edit.teacher().keySet())) {
                throw new ApiException(CONFLICT, "Vui lòng nhập đủ đơn giá theo các khóa đã dạy.");
            }
            next = calculate(old, edit.base(), edit.perClass(), edit.percent(), edit.teacher(), false);
        } else {
            if (date.isAfter(LocalDate.now(clock)) || amount != old.total()
                    || old.teaching().stream().anyMatch(t -> t.rate() == 0)) {
                throw new ApiException(CONFLICT, "Kiểm tra kỳ, đơn giá và số tiền thực nhận trước khi chi.");
            }
            next = calculate(old, old.base(), old.perClass(), old.percent(), Map.of(), true);
        }
        lines.set(lines.indexOf(old), next);
        repo.save(date, false, lines, user.userId());
        if (next.paid()) repo.pay(date, next, user.userId(), LocalDate.now(clock));
    }

    // [#156 | Đạt] Khóa hoặc mở lại kỳ lương tháng (có kiểm tra version kỳ và version cấu hình).
    @Transactional
    public void lock(AuthUserSession user, String month, Lock body) {
        require(user, "payroll.lock");
        var date = start(month);
        var payroll = load(date, body.revision());
        if (payroll.locked() == body.locked()) throw new ApiException(CONFLICT, "Trạng thái kỳ lương không đổi.");
        repo.save(date, body.locked(), payroll.lines(), user.userId());
    }
}
