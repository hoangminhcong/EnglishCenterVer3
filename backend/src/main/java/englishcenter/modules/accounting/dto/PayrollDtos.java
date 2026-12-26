package englishcenter.modules.accounting.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import englishcenter.modules.accounting.dto.AccountingDtos.Option;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public final class PayrollDtos {
    private PayrollDtos() {}

    public record Rates(
            @NotNull Map<UUID, @NotNull @Positive @Max(999999999) Long> teacher,
            @NotNull @PositiveOrZero @Max(999999999) Long academicBase,
            @NotNull @PositiveOrZero @Max(999999999) Long perClass,
            @NotNull @PositiveOrZero @Max(999999999) Long salesBase,
            @NotNull @DecimalMin("0") @DecimalMax("100") @Digits(integer=3, fraction=2) BigDecimal percent) {}

    public record Teaching(UUID courseId, String course, int sessions, long rate) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Line(UUID employeeId, String employeeCode, String name, String role,
            long base, int classes, long perClass, long revenue, BigDecimal percent, List<Teaching> teaching,
            long total, boolean paid) {}
    public record Payroll(int version, int settingsVersion, boolean locked, List<Option> courses,
            Rates rates, List<Line> lines) {}

    public record Revision(@NotNull @PositiveOrZero Integer version, @NotNull @Positive Integer settingsVersion) {}
    public record Configure(@Valid @NotNull Revision revision, @NotNull Boolean apply, @Valid @NotNull Rates rates) {}
    public record Edit(@Valid @NotNull Revision revision, @NotNull @PositiveOrZero @Max(999999999) Long base,
            @NotNull @PositiveOrZero @Max(999999999) Long perClass,
            @NotNull @DecimalMin("0") @DecimalMax("100") @Digits(integer=3, fraction=2) BigDecimal percent,
            @NotNull Map<UUID, @NotNull @Positive @Max(999999999) Long> teacher) {}
    public record Pay(@Valid @NotNull Revision revision, @NotNull @Positive Long expectedTotal) {}
    public record Lock(@Valid @NotNull Revision revision, @NotNull Boolean locked) {}
}
