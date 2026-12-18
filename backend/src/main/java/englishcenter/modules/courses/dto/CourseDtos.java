package englishcenter.modules.courses.dto;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import englishcenter.common.validation.Slug;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.hibernate.validator.constraints.CodePointLength;

public final class CourseDtos {
    private CourseDtos() {}

    public enum CourseStatus { DRAFT, ACTIVE, PAUSED, ARCHIVED }
    public enum CourseContext { CLASS_CREATE, CURRICULUM }

    public record CourseStep(UUID id, UUID courseId, String name, int sessionsCount) {}

    public record Offer(UUID id, UUID courseId, UUID comboId, String code, String name,
            Long listedTuitionVnd, Long priceVnd, UUID firstCourseId, List<UUID> courseIds,
            List<CourseStep> orderedCourses, int version, @JsonIgnore Integer minEntryScore) {
        public long tuition() {
            return comboId == null ? listedTuitionVnd : priceVnd;
        }
    }

    public record UpsertCourseRequest(
            @NotBlank @CodePointLength(max = 40) String code, @NotBlank @Slug @CodePointLength(max = 160) String slug,
            @NotBlank @CodePointLength(max = 180) String name, @CodePointLength(max = 180) String scheduleTitle,
            @CodePointLength(max = 240) String scheduleSubtitle, @CodePointLength(max = 120) String targetScoreLabel,
            @Min(0) @Max(990) Integer minEntryScore, @Min(10) @Max(990) Integer passingScore,
            @CodePointLength(max = 120) String levelLabel, @CodePointLength(max = 80) String durationLabel,
            @NotNull @Min(1) Integer sessionsCount, @NotNull @Min(0) Long listedTuitionVnd,
            String shortDescription, String description, List<@NotNull String> highlights, String thumbnailUrl,
            @Valid CourseDetails details,
            @NotNull CourseStatus status, Boolean isFeatured, @Min(0) Integer displayOrder, @Min(1) Integer version) {
        public UpsertCourseRequest {
            code = clean(code).toUpperCase(Locale.ROOT);
            slug = clean(slug);
            name = clean(name);
            scheduleTitle = clean(scheduleTitle);
            scheduleSubtitle = clean(scheduleSubtitle);
            targetScoreLabel = clean(targetScoreLabel);
            levelLabel = clean(levelLabel);
            durationLabel = clean(durationLabel);
            shortDescription = clean(shortDescription);
            description = clean(description);
            highlights = highlights == null ? List.of() : highlights;
            isFeatured = Boolean.TRUE.equals(isFeatured);
            displayOrder = displayOrder == null ? 1 : displayOrder;
        }
    }

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record CourseRecord(UUID id, String code, String slug, String name, String scheduleTitle,
            String scheduleSubtitle, String targetScoreLabel, Integer minEntryScore, Integer passingScore,
            String levelLabel, String durationLabel, int sessionsCount, long listedTuitionVnd, String shortDescription,
            String description, List<String> highlights, String thumbnailUrl, CourseStatus status,
            boolean isFeatured, int displayOrder, int version, @JsonInclude(JsonInclude.Include.NON_NULL) CourseDetails details) {}

    public record UpsertCourseComboRequest(
            @CodePointLength(max = 60) String code, @NotBlank @CodePointLength(max = 200) String name,
            @NotNull @Size(min = 2) List<@NotNull UUID> courseIds, @NotNull @Min(0) Long priceVnd,
            @NotNull CourseStatus status, @Min(1) Integer version) {
        public UpsertCourseComboRequest {
            code = clean(code).toUpperCase(Locale.ROOT);
            name = clean(name);
        }
    }

    public record CourseComboRecord(UUID id, String code, String name, List<UUID> courseIds, UUID firstCourseId,
            long priceVnd, CourseStatus status, int version) {}

    private static String clean(String value) { return value == null ? "" : value.strip(); }
}
