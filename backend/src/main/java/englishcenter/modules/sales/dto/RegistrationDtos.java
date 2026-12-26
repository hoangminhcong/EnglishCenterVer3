package englishcenter.modules.sales.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import englishcenter.common.pagination.PaginationMeta;
import englishcenter.modules.courses.dto.CourseDtos.CourseStep;
import englishcenter.modules.courses.dto.CourseDtos.Offer;
import englishcenter.modules.promotions.dto.PromotionDtos.Choice;
import englishcenter.modules.promotions.dto.PromotionDtos.Quote;
import jakarta.validation.constraints.*;

// DTO request/response và enum phục vụ nghiệp vụ ghi danh khóa học/combo của Sale.
public final class RegistrationDtos {
    private RegistrationDtos() {}

    // Hình thức đăng ký: khóa lẻ (SINGLE) hoặc combo nhiều khóa (COMBO).
    public enum Kind { SINGLE, COMBO }
    // Trạng thái cam kết đầu ra dựa trên điểm test đầu vào và điểm tối thiểu của khóa/combo.
    public enum Commitment { VALID, LOST, UNDETERMINED }

    // #104/#105/#106 Request xem trước, tạo mới hoặc cập nhật ghi danh.
    // Các trường expected* dùng khi chốt để đảm bảo ưu đãi và học phí không bị thay đổi so với lúc xem trước.
    public record RegistrationRequest(@NotNull UUID leadId, @NotNull Kind kind, UUID courseId, UUID comboId,
            @NotNull UUID classId, UUID clientStudentId, @Min(1) Integer offerVersion, @Min(1) Integer version,
            @Size(max=48) String voucherCode, @Min(1) @Max(100) Integer groupSize, UUID registrationId,
            UUID expectedPromotionId, @Positive Integer expectedPromotionVersion, @PositiveOrZero Long expectedFinalPrice,
            UUID selectedPromotionId, @Pattern(regexp = "BANK|CASH") String paymentMethod) {
        public int participants() { return groupSize == null ? 1 : groupSize; }
    }

    // #107 Request hủy ghi danh (chỉ chấp nhận toStatus=CANCELLED và bắt buộc khớp version).
    public record CancelRequest(@NotNull @Pattern(regexp = "CANCELLED") String toStatus,
            @NotNull @Min(1) Integer version) {}

    // #101 Danh sách sản phẩm mở bán, thông tin sản phẩm đang chọn và các ưu đãi đủ điều kiện áp dụng.
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Options(List<Offer> products, UUID id, UUID courseId, UUID comboId, String name, UUID firstCourseId,
            List<CourseStep> orderedCourses, Long listedTuitionVnd, Long priceVnd, Integer version, List<Choice> promotions) {
        public static Options of(List<Offer> products, Offer item, List<Choice> promotions) {
            if (item == null) return new Options(products, null, null, null, null, null, null, null, null, null, promotions);
            return new Options(products, item.id(), item.courseId(), item.comboId(), item.name(), item.firstCourseId(),
                    item.orderedCourses(), item.listedTuitionVnd(), item.priceVnd(), item.version(), promotions);
        }
    }

    // #104 Kết quả xem trước trước khi lưu ghi danh: lớp, sĩ số, cam kết, cảnh báo và bảng tính giá chi tiết.
    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Preview(UUID leadId, UUID clientStudentId, String clientUsername, String fullName, String email,
            Kind kind, UUID courseId, UUID comboId, String productName, UUID classId, String classCode,
            String schedule, String teacher, int occupancy, String branch, Integer entryTestScore, Integer minEntryScore,
            Commitment commitment, int offerVersion, long tuitionVnd, List<String> warnings, Quote pricing,
            boolean priceLocked) {}

    // #102/#103/#105/#106/#107 DTO trả về thông tin hồ sơ ghi danh kèm trạng thái thanh toán và quyền đổi lớp.
    public record Registration(UUID id, UUID registrationId, String enrollmentCode, UUID leadId, UUID studentId,
            UUID clientStudentId, String clientUsername, String fullName, String phone, String email,
            UUID classId, String classCode, UUID courseId, String courseName, UUID comboId, String productName,
            UUID branchId, String schedule, String scheduleLabel, String branch, String branchName,
            int occupancy, int capacity, String teacher, String teacherName, String kind, String commitment,
            long tuitionVnd, int offerVersion, String registrationStatus, String academicStatus,
            LocalDate registeredAt, int version, boolean canChangeClass, String paymentMethod, boolean paymentApproved) {}

    // #102 Response danh sách ghi danh có phân trang.
    public record RegistrationList(List<Registration> items, long total, PaginationMeta pagination) {}
}
