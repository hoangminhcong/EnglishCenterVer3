package englishcenter.modules.promotions.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Predicate;
import java.util.stream.Collectors;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.promotions.dto.PromotionDtos.*;
import englishcenter.modules.promotions.repository.PromotionRepository;
import englishcenter.modules.promotions.repository.PromotionRepository.*;
import englishcenter.modules.training.dto.TrainingDtos.CenterClass;
import englishcenter.modules.training.repository.TrainingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Đạt] Phase 04 / 05 / 06 · Bộ máy tính giá sau ưu đãi cho Website công khai (#145) và luồng ghi danh Sale (#101, #104–106).
@Service
@Transactional(readOnly = true)
public class PromotionPricing {
    private final PromotionRepository repository;
    private final TrainingRepository training;
    private final Clock clock;

    public PromotionPricing(PromotionRepository repository, TrainingRepository training, Clock clock) {
        this.repository = repository;
        this.training = training;
        this.clock = clock.withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    }

    static State state(Rule rule, OffsetDateTime now) {
        var t = rule.terms();
        if (t.status() == Status.DRAFT) return State.DRAFT;
        if (!now.isBefore(t.endAt())) return State.EXPIRED;
        if (t.usageLimit() != null && rule.used() >= t.usageLimit()) return State.EXHAUSTED;
        if (t.status() == Status.PAUSED) return State.PAUSED;
        return now.isBefore(t.startAt()) ? State.UPCOMING : State.RUNNING;
    }

    static long discount(Terms t, long price) {
        BigDecimal computed = switch (t.discountType()) {
            case GIFT -> BigDecimal.ZERO;
            case FIXED_AMOUNT -> t.discountValue();
            case PERCENT -> BigDecimal.valueOf(price).multiply(t.discountValue()).movePointLeft(2)
                    .setScale(0, RoundingMode.HALF_UP);
        };
        if (t.maxDiscountAmount() != null) computed = computed.min(BigDecimal.valueOf(t.maxDiscountAmount()));
        return computed.min(BigDecimal.valueOf(price)).max(BigDecimal.ZERO).longValueExact();
    }

    private static String amountBadge(long amount) {
        return "Giảm " + (amount % 1000 == 0 ? amount / 1000 + "k" :
                String.format(Locale.US, "%,d", amount).replace(',', '.') + " đ");
    }

    private static Quote quote(Rule rule, long price) {
        var t = rule.terms();
        long amount = discount(t, price);
        String badge = switch (t.discountType()) {
            case GIFT -> "Quà tặng";
            case PERCENT -> t.maxDiscountAmount() != null && amount == t.maxDiscountAmount()
                    ? amountBadge(amount)
                    : "−" + t.discountValue().stripTrailingZeros().toPlainString().replace('.', ',') + "%";
            case FIXED_AMOUNT -> amountBadge(amount);
        };
        return new Quote(price, amount, price-amount, rule.id(), t.version(), t.name(), t.code(), t.giftNote(), badge);
    }

    record Context(Product product, UUID campus, LocalDate start, Boolean returning, int groupSize) {}

    static boolean applies(Terms t, Context context, LocalDate today) {
        Product p = context.product();
        if (p.price() < t.minOrderAmount() || (p.combo() && !t.stackable())) return false;
        if (t.campusId() != null && !t.campusId().equals(context.campus())) return false;
        if (t.scope()!=Scope.ALL && !(p.combo() ? t.comboIds() : t.courseIds()).contains(p.id())) return false;
        return switch (t.targetAudience()) {
            case ALL -> true;
            case NEW -> Boolean.FALSE.equals(context.returning());
            case RETURNING -> Boolean.TRUE.equals(context.returning());
            case GROUP -> context.groupSize() >= t.minGroupSize();
            case EARLY_BIRD -> context.start()!=null && !context.start().isBefore(today.plusDays(t.earlyDays()));
        };
    }

    static Quote choose(List<Rule> rules, Context context, OffsetDateTime now, Predicate<Rule> available) {
        long price = context.product().price();
        return rules.stream().filter(r -> state(r, now)==State.RUNNING)
                .filter(r -> applies(r.terms(), context, now.toLocalDate()))
                .filter(r -> r.terms().discountType()==Discount.GIFT || discount(r.terms(),price)>0)
                .filter(available)
                .max(Comparator.comparingInt((Rule r) -> r.terms().priority())
                        .thenComparingLong(r -> discount(r.terms(), price)).thenComparing(Rule::id))
                .map(r -> quote(r, price)).orElseGet(() -> Quote.standard(price));
    }

    // [#145 | Đạt] Công bố giá tự động sau ưu đãi theo khóa và lịch khai giảng công khai (không lộ voucher).
    public List<Price> published() {
        return catalog(repository.list(true), false);
    }

    // Chỉ công bố giá áp dụng chung. Lịch có thêm thông tin về ngày khai giảng và cơ sở.
    List<Price> catalog(List<Rule> rules, boolean admin) {
        var now = OffsetDateTime.now(clock);
        var active = rules.stream().filter(r -> r.terms().applyMode()==Mode.AUTO && state(r,now)==State.RUNNING).toList();
        if (active.isEmpty()) return List.of();
        var products = repository.products(admin);
        var prices = new ArrayList<Price>();
        for (var p : products) {
            var q = choose(active, new Context(p, null, null, null, 1), now, r -> true);
            if (q.promotionId()!=null) prices.add(new Price(p.combo()?null:p.id(), p.combo()?p.id():null, null, q));
        }
        if (!admin) {
            var courses = products.stream().collect(Collectors.toMap(Product::id, p -> p));
            for (var c : training.publicSchedules()) {
                Product p = courses.get(c.courseId());
                if (p == null || c.enrolledCount() >= c.capacity()) continue;
                var q = choose(active, new Context(p, c.branchId(), c.startDate(), null, 1), now, r -> true);
                if (q.promotionId()!=null) prices.add(new Price(p.id(), null, c.id(), q));
            }
        }
        return prices;
    }

    // [Dùng bởi #101 (Sale) | Đạt] Lọc danh sách ưu đãi còn hiệu lực, còn lượt và các lớp phù hợp cho học viên ở bước 2 ghi danh.
    public List<Choice> choices(Product product, Customer customer, UUID existingId, List<CenterClass> classes) {
        if (classes.isEmpty()) return List.of();
        var now = OffsetDateTime.now(clock);
        var rules = repository.selectable(customer, now);
        if (rules.isEmpty()) return List.of();
        boolean returning = repository.returning(customer, existingId);
        var options = new ArrayList<Choice>();
        for (var rule : rules) {
            var t = rule.terms();
            var q = quote(rule, product.price());
            if (q.discountAmount()==0 && t.discountType()!=Discount.GIFT) continue;
            // Là điều kiện cần xác nhận ở bước 2, không suy ra nhóm từ các học viên khác.
            Integer minimum = t.targetAudience()==Audience.GROUP ? t.minGroupSize() : null;
            var eligible = classes.stream().filter(c -> applies(t, new Context(product, c.branchId(),
                    c.startDate(), returning, minimum == null ? 1 : minimum), now.toLocalDate())).toList();
            if (eligible.isEmpty()) continue;
            options.add(new Choice(rule.id(), t.name(), t.applyMode(), q.badge(), q.giftNote(), q.finalPrice(),
                    minimum, t.campusId()==null ? null : eligible.getFirst().branchName(),
                    t.targetAudience()==Audience.EARLY_BIRD ? t.earlyDays() : null,
                    eligible.stream().map(CenterClass::classId).distinct().toList()));
        }
        return options;
    }

    static boolean matchesSelection(Rule rule, UUID selected, String code) {
        if (selected != null && !selected.equals(rule.id())) return false;
        var t = rule.terms();
        if (t.applyMode()==Mode.VOUCHER) return code!=null && code.equals(t.code());
        return code==null && (t.targetAudience()!=Audience.GROUP || selected!=null);
    }

    // [Dùng bởi #104–106 (Sale) | Đạt] Tính báo giá sau ưu đãi/voucher/nhóm theo lớp đã chọn; khi lock=true sẽ khóa dòng để chốt giá.
    public Quote preview(Product product, Customer customer, UUID campusId, UUID classId, int groupSize,
                         String voucher, UUID selected, UUID existingId, boolean unchanged, long agreed, boolean lock) {
        String code = voucher == null || voucher.isBlank() ? null : voucher.strip().toUpperCase(Locale.ROOT);
        if (existingId != null) {
            var snapshot = repository.snapshot(existingId);
            if (unchanged) {
                if (code!=null || selected!=null) throw new ApiException(BAD_REQUEST, "Không thể áp thêm ưu đãi cho học phí đã chốt.");
                return snapshot.orElseGet(() -> Quote.standard(agreed));
            }
            if (snapshot.isPresent()) throw new ApiException(CONFLICT,
                    "Ghi danh đã hưởng ưu đãi. Hãy hủy và đăng ký lại nếu cần đổi học viên, lớp hoặc gói.");
        }
        var rules = repository.candidates(product.id(), product.combo(), code, lock).stream()
                .filter(r -> matchesSelection(r, selected, code)).toList();
        if (rules.isEmpty() && code==null && selected==null) return Quote.standard(product.price());
        var context = new Context(product, campusId, repository.startDate(classId),
                repository.returning(customer, existingId), groupSize);
        Quote q = choose(rules, context, OffsetDateTime.now(clock),
                r -> repository.usedBy(r.id(), customer) < r.terms().perStudentLimit());
        if (code!=null && q.promotionId()==null) {
            throw new ApiException(BAD_REQUEST, "Mã không hợp lệ, hết lượt hoặc không áp dụng cho đăng ký này.");
        }
        if (selected!=null && q.promotionId()==null) {
            throw new ApiException(BAD_REQUEST, "Ưu đãi đã hết lượt hoặc chưa đủ điều kiện. Hãy chọn lại ở bước 2.");
        }
        return q;
    }

    // [Dùng bởi #105–106 (Sale) | Đạt] Giữ suất ưu đãi (reserve) và lưu snapshot lịch sử áp dụng trong cùng transaction ghi danh.
    @Transactional
    public void record(UUID enrollment, Customer customer, int groupSize, Quote quote) {
        if (quote.promotionId()==null) return;
        var now = OffsetDateTime.now(clock);
        if (!repository.reserve(quote, now)) throw new ApiException(CONFLICT, "Ưu đãi đã thay đổi. Vui lòng xem lại học phí.");
        repository.snapshot(enrollment, customer, groupSize, quote, now);
    }
}
