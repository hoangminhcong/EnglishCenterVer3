package englishcenter.modules.promotions.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import jakarta.validation.constraints.*;

public final class PromotionDtos {
    private PromotionDtos() {}

    public enum Mode { AUTO, VOUCHER }
    public enum Discount { PERCENT, FIXED_AMOUNT, GIFT }
    public enum Audience { ALL, NEW, RETURNING, EARLY_BIRD, GROUP }
    public enum Scope { ALL, COURSE, COMBO, BOTH }
    public enum Status { DRAFT, ACTIVE, PAUSED }
    public enum State { DRAFT, PAUSED, UPCOMING, RUNNING, EXPIRED, EXHAUSTED }

    public record Terms(
            @NotBlank @Size(max=180) String name, @Pattern(regexp="[A-Z0-9_-]{1,48}") String code,
            @Size(max=1500) String description, @NotNull Mode applyMode, @Min(0) int priority,
            @NotNull Discount discountType, @NotNull @PositiveOrZero @Digits(integer=15, fraction=2) BigDecimal discountValue,
            @Positive @Max(999999999999999L) Long maxDiscountAmount, @Size(max=300) String giftNote,
            @Min(0) @Max(999999999999999L) long minOrderAmount, @NotNull Audience targetAudience,
            @Min(2) @Max(100) int minGroupSize, @Min(1) @Max(365) int earlyDays, UUID campusId,
            @NotNull Scope scope, boolean stackable, @NotNull OffsetDateTime startAt, @NotNull OffsetDateTime endAt,
            @Positive Integer usageLimit, @Positive int perStudentLimit, @NotNull Status status,
            @NotNull @Size(max=500) List<@NotNull UUID> courseIds,
            @NotNull @Size(max=500) List<@NotNull UUID> comboIds, @Positive Integer version) {
        public Terms {
            name = name == null ? null : name.strip();
            code = code == null || code.isBlank() ? null : code.strip().toUpperCase(Locale.ROOT);
            description = description == null ? "" : description.strip();
            giftNote = giftNote == null || giftNote.isBlank() ? null : giftNote.strip();
        }
    }

    public record Program(UUID id, Terms terms, int usedCount, boolean everUsed, State state) {}
    public record Switch(@NotNull Status status, @Positive int version) {}
    public record Catalog(List<Program> items, List<Price> prices, List<Campus> campuses) {}
    public record Campus(UUID id, String name) {}
    public record Price(UUID courseId, UUID comboId, UUID classId, Quote quote) {}
    public record Choice(UUID promotionId, String name, Mode applyMode, String badge, String giftNote,
            long finalPrice, Integer minGroupSize, String campus, Integer earlyDays, List<UUID> classIds) {}
    public record Quote(long originalPrice, long discountAmount, long finalPrice, UUID promotionId,
            Integer promotionVersion, String promotionName, String promotionCode, String giftNote, String badge) {
        public static Quote standard(long price) {
            return new Quote(price, 0, price, null, null, null, null, null, null);
        }
    }
    public record Usage(UUID id, UUID enrollmentId, String enrollmentCode, String studentName, UUID studentId,
            String classCode, String promotionName, String promotionCode, long originalPrice, long discountAmount,
            long finalPrice, String giftNote, int groupSize, OffsetDateTime appliedAt, OffsetDateTime cancelledAt) {}
}
