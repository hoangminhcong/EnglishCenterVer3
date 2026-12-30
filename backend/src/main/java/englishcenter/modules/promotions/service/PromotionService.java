package englishcenter.modules.promotions.service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.*;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.promotions.dto.PromotionDtos.*;
import englishcenter.modules.promotions.repository.PromotionRepository;
import englishcenter.modules.promotions.repository.PromotionRepository.Rule;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Đạt] Phase 04 · Quản lý chương trình ưu đãi/voucher và lịch sử áp dụng (API #140–144).
@Service
@Transactional(readOnly=true)
public class PromotionService {
    private final PromotionRepository repository;
    private final PromotionPricing pricing;
    private final Clock clock;

    public PromotionService(PromotionRepository repository, PromotionPricing pricing, Clock clock) {
        this.repository = repository;
        this.pricing = pricing;
        this.clock = clock;
    }

    private void require(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())
                || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền quản lý ưu đãi.");
        }
    }

    private Rule get(UUID id, boolean lock) {
        return repository.find(id, lock).orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy ưu đãi."));
    }

    private Program program(Rule r) {
        return new Program(r.id(), r.terms(), r.used(), r.everUsed(), PromotionPricing.state(r, OffsetDateTime.now(clock)));
    }

    // [#140 | Đạt] Lấy danh sách ưu đãi kèm trạng thái hiển thị, cơ sở và giá tự động theo khóa/combo.
    public Catalog catalog(AuthUserSession user) {
        require(user, "courses.view");
        var rules = repository.list(false);
        return new Catalog(rules.stream().map(this::program).toList(), pricing.catalog(rules,true), repository.campuses());
    }

    // [#144 | Đạt] Xem lịch sử sử dụng của một chương trình ưu đãi (học viên, lớp, mức giảm, thời điểm dùng/hủy).
    public List<Usage> history(AuthUserSession user, UUID id) {
        require(user, "courses.view");
        get(id,false);
        return repository.history(id);
    }

    private static void invalid(boolean condition, String message) {
        if (condition) throw new ApiException(BAD_REQUEST, message);
    }

    static void validate(Terms t) {
        invalid(!t.endAt().isAfter(t.startAt()), "Thời điểm kết thúc phải sau thời điểm bắt đầu.");
        invalid((t.applyMode()==Mode.VOUCHER)!=(t.code()!=null), "Chỉ ưu đãi nhập mã mới cần mã ưu đãi.");
        invalid(t.discountType()!=Discount.PERCENT && t.maxDiscountAmount()!=null, "Chỉ giảm theo % mới có mức trần.");
        invalid((t.discountType()==Discount.GIFT)!=(t.giftNote()!=null), "Kiểm tra nội dung quà tặng.");
        invalid(switch (t.discountType()) {
            case GIFT -> t.discountValue().signum()!=0;
            case PERCENT -> t.discountValue().signum()<=0 || t.discountValue().compareTo(BigDecimal.valueOf(100))>0;
            case FIXED_AMOUNT -> t.discountValue().signum()<=0 || t.discountValue().stripTrailingZeros().scale()>0;
        }, "Mức giảm không hợp lệ. Nhập 0–100% (lớn hơn 0) hoặc số đồng nguyên dương.");
        boolean course = t.scope()==Scope.COURSE || t.scope()==Scope.BOTH;
        boolean combo = t.scope()==Scope.COMBO || t.scope()==Scope.BOTH;
        invalid(course==t.courseIds().isEmpty() || combo==t.comboIds().isEmpty(), "Chọn đúng khóa và combo theo phạm vi.");
        invalid(combo && !t.stackable(), "Bật cho phép áp dụng trên giá combo để chọn combo.");
        invalid(new HashSet<>(t.courseIds()).size()!=t.courseIds().size() || new HashSet<>(t.comboIds()).size()!=t.comboIds().size(),
                "Khóa học hoặc combo bị trùng.");
    }

    private Rule locked(UUID id, Integer version) {
        Rule current = get(id, true);
        if (!Objects.equals(current.terms().version(),version)) throw new ApiException(CONFLICT,
                "Ưu đãi đã được cập nhật. Hãy tải lại trước khi lưu.");
        return current;
    }

    // [#141 (id == null), #142 (id != null) | Đạt] Tạo mới hoặc cập nhật chương trình ưu đãi (kiểm tra version, khóa mã/mức giảm nếu đã phát sinh lịch sử).
    @Transactional
    public Program save(AuthUserSession user, UUID id, Terms t) {
        boolean create = id==null;
        require(user, create ? "courses.create" : "courses.update");
        validate(t);
        if (create) {
            id=UUID.randomUUID();
        } else {
            var current = locked(id,t.version());
            invalid(t.usageLimit()!=null && t.usageLimit()<current.used(), "Số suất phải ít nhất bằng số lượt đã dùng.");
            var before = current.terms();
            if (current.everUsed() && (t.discountType()!=before.discountType()
                    || t.discountValue().compareTo(before.discountValue())!=0
                    || !Objects.equals(t.maxDiscountAmount(),before.maxDiscountAmount())
                    || !Objects.equals(t.giftNote(),before.giftNote()) || !Objects.equals(t.code(),before.code())
                    || t.applyMode()!=before.applyMode())) {
                throw new ApiException(CONFLICT, "Ưu đãi đã có lịch sử. Hãy nhân bản để đổi mã, quà hoặc mức giảm.");
            }
        }
        try {
            repository.save(id,t,user.userId(),create);
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT,"Mã ưu đãi đã được sử dụng.");
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(BAD_REQUEST,"Kiểm tra cơ sở, khóa học và combo đã chọn.");
        }
        return program(get(id,false));
    }

    // [#143 | Đạt] Bật/tắt trạng thái cài đặt của chương trình ưu đãi (có kiểm tra version).
    @Transactional
    public Program change(AuthUserSession user, UUID id, Switch body) {
        require(user, "courses.update");
        locked(id,body.version());
        repository.switchStatus(id,body.status());
        return program(get(id,false));
    }
}
