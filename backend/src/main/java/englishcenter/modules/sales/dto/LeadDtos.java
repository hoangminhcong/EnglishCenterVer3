package englishcenter.modules.sales.dto;

import java.util.List;
import java.util.UUID;

import englishcenter.common.normalization.ContactNormalizer;
import englishcenter.common.pagination.PaginationMeta;
import jakarta.validation.constraints.*;
import org.hibernate.validator.constraints.CodePointLength;

public final class LeadDtos {
    private LeadDtos() {}

    public enum Bucket { MINE, WEB_UNASSIGNED }

    public record Dashboard(long customersInMonth, long registeredCustomers, long conversionRate) {}
    public record Duplicates(boolean emailMatch, boolean phoneMatch) {}
    public record LeadList(List<Lead> items, long total, PaginationMeta pagination) {}

    public record Lead(UUID leadId, String studentCode, String fullName, String phone, String email,
            String schoolOrWork, String facebookUrl, String purpose, String currentLevel, String targetScoreText,
            Integer entryTestScore, UUID interestedCourseId, String interestedCourseLabel, UUID preferredBranchId,
            String preferredContactTime, String note, String bucket, UUID ownerUserId, UUID linkedStudentId, int version) {}

    public record UpsertLeadRequest(
            @NotBlank @CodePointLength(max = 160) String fullName,
            @Pattern(regexp = "(?:\\+?[0-9]{9,32})?", message = "Số điện thoại không hợp lệ.")
            @CodePointLength(max = 32) String phone,
            @NotBlank @Email @CodePointLength(max = 160) String email,
            @CodePointLength(max = 200) String schoolOrWork, String facebookUrl,
            @CodePointLength(max = 160) String purpose, @CodePointLength(max = 120) String currentLevel,
            @CodePointLength(max = 120) String targetScoreText, @Min(0) @Max(990) Integer entryTestScore,
            UUID interestedCourseId, @CodePointLength(max = 180) String interestedCourseLabel,
            UUID preferredBranchId, @CodePointLength(max = 120) String preferredContactTime,
            String note, @Min(1) Integer version) {
        public UpsertLeadRequest {
            fullName = strip(fullName);
            phone = ContactNormalizer.vietnamesePhone(phone);
            email = ContactNormalizer.identifierKey(email);
            schoolOrWork = strip(schoolOrWork);
            facebookUrl = strip(facebookUrl);
            purpose = strip(purpose);
            currentLevel = strip(currentLevel);
            targetScoreText = strip(targetScoreText);
            interestedCourseLabel = strip(interestedCourseLabel);
            preferredContactTime = strip(preferredContactTime);
            note = strip(note);
        }
        private static String strip(String value) { return value == null ? null : value.strip(); }
    }
}
