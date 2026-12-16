package englishcenter.modules.cms.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import englishcenter.common.validation.Slug;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.hibernate.validator.constraints.CodePointLength;

public final class CmsDtos {
    private CmsDtos() {}

    public record BranchInput(@CodePointLength(max = 40) String code,
            @NotBlank @CodePointLength(max = 160) String name, @NotBlank @CodePointLength(max = 80) String shortLabel,
            @NotNull @Pattern(regexp = "Offline|Online") String studyMode,
            @CodePointLength(max = 80) String city, @CodePointLength(max = 80) String district,
            @NotBlank String address, @CodePointLength(max = 32) String phone,
            @Email @CodePointLength(max = 160) String email, @CodePointLength(max = 120) String workingHours,
            @DecimalMin("-90") @DecimalMax("90") Double lat, @DecimalMin("-180") @DecimalMax("180") Double lng,
            String imageUrl, String googleMapsUrl, Boolean isActive, Boolean showOnMap, Boolean showInSchedule,
            @Min(0) Integer displayOrder) {}

    public record BranchRecord(UUID id, String code, String name, String shortLabel, String studyMode, String city,
            String district, String address, String phone, String email, String workingHours, Double lat, Double lng,
            String imageUrl, String googleMapsUrl, boolean isActive, boolean showOnMap, boolean showInSchedule,
            int displayOrder) {}

    public record Hours(@NotBlank String id, @NotBlank String label, @NotBlank String time, String note) {}
    public record SocialLinks(String facebook, String zalo, String messenger, String instagram, String youtube,
                              String tiktok) {}
    public record CenterInfoSettings(@NotBlank @CodePointLength(max = 160) String name,
            @NotNull @CodePointLength(max = 240) String slogan, @NotNull String intro,
            @NotNull @CodePointLength(max = 40) String hotline, @NotNull @Email @CodePointLength(max = 160) String email,
            @NotNull String address, @NotNull List<@Valid @NotNull Hours> workingHours,
            @NotNull SocialLinks socialLinks, @NotNull @CodePointLength(max = 240) String copyrightText,
            Instant updatedAt, String updatedBy) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Block(@NotBlank String id, @NotNull @Pattern(regexp = "heading|paragraph|list|image|link") String type,
            String text, List<@NotBlank String> items, String src, String alt, String caption, String label, String href) {}

    public record NewsInput(@Slug @Size(max = 200) String slug, @NotBlank @CodePointLength(max = 240) String title,
            String excerpt, @CodePointLength(max = 80) String category, String thumbnailUrl,
            @NotEmpty List<@Valid @NotNull Block> blocks,
            @NotNull @Pattern(regexp = "draft|published|archived") String status,
            LocalDate publishedDate, @CodePointLength(max = 120) String authorName, Instant updatedAt) {}

    public record NewsRecord(UUID id, String slug, String title, String excerpt, String category, String thumbnailUrl,
            List<Block> blocks, String status, LocalDate publishedDate, String authorName, Instant updatedAt) {}

    public record AchievementInput(@NotBlank @CodePointLength(max = 160) String studentFullName,
            Boolean anonymizeName, UUID courseId, @CodePointLength(max = 160) String courseName,
            @NotNull @Min(2015) @Max(2100) Integer examYear,
            @NotNull @Min(5) @Max(495) BigDecimal listeningScore,
            @NotNull @Min(5) @Max(495) BigDecimal readingScore,
            String certificateImageUrl, String shareQuote, Boolean publicConsentGranted,
            @NotNull @Pattern(regexp = "draft|published|hidden|archived") String status,
            LocalDate publishedDate, Instant updatedAt) {}

    public record AchievementRecord(UUID id, String slug, String studentFullName, boolean anonymizeName,
            UUID courseId, String courseName, int examYear, int listeningScore, int readingScore, int totalScore,
            String certificateImageUrl, String shareQuote, boolean publicConsentGranted, String status,
            LocalDate publishedDate, Instant updatedAt) {}
}
