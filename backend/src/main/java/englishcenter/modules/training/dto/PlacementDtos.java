package englishcenter.modules.training.dto;

import java.util.List;
import java.util.UUID;

import englishcenter.common.pagination.PaginationMeta;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public final class PlacementDtos {
    private PlacementDtos() {}

    public enum AcademicStatus { ASSIGNED, STUDYING, ON_HOLD, STOPPED }
    public enum QueueCommitment { VALID, LOST }
    public enum HoldDecision { APPROVE_HOLD }

    public record StudentFilter(AcademicStatus status, UUID branchId, String q) {}
    public record QueueFilter(UUID branchId, QueueCommitment commitment, String q) {}

    public record StudentEnrollment(UUID enrollmentId, UUID studentId, String studentCode, String fullName,
            String phone, String email, String kind, String comboName,
            UUID classId, String classCode, UUID courseId, String courseName,
            UUID branchId, String branchName, String academicStatus, String commitment, boolean canReassign,
            int version) {}

    public record StudentPage(List<StudentEnrollment> items, long total, PaginationMeta pagination) {}

    public record QueueItem(UUID queueId, UUID enrollmentId, UUID requestId, Integer requestVersion, UUID studentId,
            String fullName, String phone, String email, String kind, String comboName,
            String queueType, String resumeMode, UUID targetCourseId,
            String targetCourseName, String previousBranch, UUID desiredBranchId, String desiredBranchName,
            String scheduleId, String scheduleLabel, String commitment, boolean canApprove, boolean canPlace,
            int version) {}

    public record QueuePage(List<QueueItem> items, long total, PaginationMeta pagination) {}

    public record UpdateCommitmentRequest(@NotNull QueueCommitment commitment, @NotNull @Min(1) Integer version) {}

    public record ResolveHoldRequest(@NotNull HoldDecision decision, String resolutionNote,
            @NotNull @Min(1) Integer version) {}

    public record HoldResult(String academicStatus) {}

    public record PlacementPreviewRequest(UUID queueId, UUID enrollmentId, @NotNull UUID targetClassId) {}

    public record PlacementPreview(String fullName, String email, String classCode, UUID fromClassId, String course,
            String branch, String schedule, int occupancy, String teacher, String commitment, long feeVnd,
            int version) {}

    public record PlacementConfirmRequest(@NotNull UUID queueId, @NotNull UUID targetClassId,
            @NotNull @Min(1) Integer version) {}

    public record ClassTransferRequest(@NotNull UUID enrollmentId, @NotNull UUID fromClassId, @NotNull UUID toClassId,
            String reason, @NotNull @Min(1) Integer version) {}
}
