package englishcenter.modules.sales.dto;

import java.util.List;
import java.util.UUID;

import englishcenter.common.normalization.ContactNormalizer;
import englishcenter.common.pagination.PaginationMeta;
import jakarta.validation.constraints.*;
import org.hibernate.validator.constraints.CodePointLength;

// DTO request/response và enum phục vụ API quản lý khách hàng (Lead) của Sale.
public final class LeadDtos {
    private LeadDtos() {}

    // Phân loại hồ sơ: khách của Sale (MINE) hoặc khách chờ nhận từ website (WEB_UNASSIGNED).
    public enum Bucket { MINE, WEB_UNASSIGNED }

    // #94 Response thống kê dashboard Sale: số khách trong tháng, đã ghi danh và % chuyển đổi (làm tròn).
    public record Dashboard(long customersInMonth, long registeredCustomers, long conversionRate) {}
    // #97 Response kết quả kiểm tra trùng email và số điện thoại.
    public record Duplicates(boolean emailMatch, boolean phoneMatch) {}
    // #95 trả về Response danh sách lead có phân trang.
    public record LeadList(List<Lead> items, long total, PaginationMeta pagination) {}

    // #95/#96/#98/#99/#100 DTO trả về thông tin hồ sơ khách hàng kèm version (optimistic locking).
    public record Lead(UUID leadId, String studentCode, String fullName, String phone, String email,
            String schoolOrWork, String facebookUrl, String purpose, String currentLevel, String targetScoreText,
            Integer entryTestScore, UUID interestedCourseId, String interestedCourseLabel, UUID preferredBranchId,
            String preferredContactTime, String note, String bucket, UUID ownerUserId, UUID linkedStudentId, int version) {}

    // #98/#99 Request tạo/cập nhật khách hàng; tự strip khoảng trắng và chuẩn hóa SĐT/email ở compact constructor.
    // version bắt buộc khi cập nhật (#99) để chặn ghi đè dữ liệu cũ.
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
