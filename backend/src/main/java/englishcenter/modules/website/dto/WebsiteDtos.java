package englishcenter.modules.website.dto;

import java.time.LocalDate;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import englishcenter.common.normalization.ContactNormalizer;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.hibernate.validator.constraints.CodePointLength;

public final class WebsiteDtos {
    private WebsiteDtos() {}

    public record SiteMedia(Map<String, String> assets, String testSlug, String testTitle) {}

    public record ScheduleSlotDto(String scheduleId, String label, String studyDays, String startTime, String endTime) {}

    public record PublicScheduleClassDto(
            UUID id,
            String classCode,
            UUID courseId,
            String courseName,
            String courseSubtitle,
            UUID branchId,
            String branchName,
            String branchShortLabel,
            String studyMode,
            LocalDate startDate,
            String scheduleSlotId,
            String scheduleLabel,
            String studyDays,
            String startTime,
            String endTime,
            String roomLabel,
            int capacity,
            int enrolledCount,
            String status) {}

    public record PublicConsultationRequest(
            @NotBlank @CodePointLength(min = 2, max = 160) String fullName,
            @NotBlank @CodePointLength(min = 9, max = 32)
            @Pattern(regexp = "\\+?[0-9]{9,32}", message = "Số điện thoại không hợp lệ.") String phone,
            @Email @CodePointLength(max = 160) String email,
            UUID interestedCourseId,
            @CodePointLength(max = 180) String interestedCourseLabel,
            UUID preferredBranchId,
            @CodePointLength(max = 120) String preferredContactTime,
            String note,
            @CodePointLength(max = 200) String schoolOrWork,
            @Pattern(regexp = "(?i)(?:https?://(?:(?:www|m)\\.)?(?:facebook|fb)\\.com/\\S+)?",
                    message = "Link Facebook không hợp lệ.") String facebookUrl,
            @CodePointLength(max = 160) String purpose,
            @CodePointLength(max = 120) String currentLevel,
            @CodePointLength(max = 120) String targetScoreText) {
        public PublicConsultationRequest {
            fullName = clean(fullName);
            phone = ContactNormalizer.vietnamesePhone(clean(phone));
            email = clean(email).toLowerCase(Locale.ROOT);
            interestedCourseLabel = clean(interestedCourseLabel);
            preferredContactTime = clean(preferredContactTime);
            note = clean(note);
            schoolOrWork = clean(schoolOrWork);
            facebookUrl = clean(facebookUrl);
            if (!facebookUrl.isEmpty() && !facebookUrl.contains("://")) facebookUrl = "https://" + facebookUrl;
            purpose = clean(purpose);
            currentLevel = clean(currentLevel);
            targetScoreText = clean(targetScoreText);
        }

        private static String clean(String text) { return text == null ? "" : text.strip(); }
    }

    public record ConsultationResponse(UUID leadId, String message) {}
}
