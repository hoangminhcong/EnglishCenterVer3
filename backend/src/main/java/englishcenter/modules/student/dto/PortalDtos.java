package englishcenter.modules.student.dto;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.*;

public final class PortalDtos {
    private PortalDtos() {}

    public enum AcademicRequestType { REPEAT, HOLD, RETURN, CONTINUE }
    public enum ResumeMode { CONTINUE, REPEAT }

    public record SubmitAssignmentRequest(
            String submissionUrl,
            String studentNote,
            @Min(0) @Max(100) Integer lcCorrect,
            @Min(0) @Max(100) Integer rcCorrect,
            @Min(0) @Max(495) Integer demoLcScore,
            @Min(0) @Max(495) Integer demoRcScore,
            @Min(1) Integer version) {}

    public record CreateAcademicRequest(
            @NotNull UUID enrollmentId,
            @NotNull AcademicRequestType requestType,
            ResumeMode resumeMode,
            UUID desiredBranchId,
            @Pattern(regexp = "18h|20h") String desiredShift,
            @Pattern(regexp = "2-4-6|3-5-7") String desiredScheduleDays,
            String reason,
            String detailNote) {}

    public record Score(int lc, int rc, int total) {}

    public record Student(UUID id, UUID userId, String studentCode, String fullName, String email, String phone,
            LocalDate dateOfBirth, String schoolOrWork, String branchName, String learningStatus,
            Score entryScore, Score goalScore) {}

    public record Enrollment(UUID enrollmentId, String enrollmentCode, UUID classId, String classCode, UUID courseId,
            String courseName, UUID branchId, String branchName, String academicStatus, String commitment,
            LocalDate registeredAt, long agreedTuitionVnd, boolean studying) {}

    public record ClassInfo(UUID id, String classCode, UUID courseId, String courseName, String branchName,
            String teacherName, String scheduleLabel, String scheduleDays, String timeSlot, String roomLabel,
            LocalDate startDate, LocalDate endDate, int totalSessions) {}

    public record Lesson(UUID sessionId, int sessionNumber, LocalDate date, String topic, String content,
            String activityType, String sessionStatus) {}

    public record Attendance(UUID sessionId, int sessionNumber, LocalDate date, String status, String note) {}

    public record Submission(UUID assignmentId, boolean hasSubmission, String submissionUrl, String studentNote,
            Integer lcCorrect, Integer rcCorrect, Integer demoLcScore, Integer demoRcScore, String gradeStatus,
            String teacherComment, OffsetDateTime submittedAt, OffsetDateTime gradedAt, int version) {}

    public record Assignment(UUID assignmentId, int assignmentNumber, String code, String richContent,
            boolean isDemoTest, OffsetDateTime dueAt, boolean isClosed, Submission submission) {}

    public record Parts(int p1, int p2, int p3, int p4, int p5, int p6, int p7s, int p7d) {}
    public record Grade(UUID gradeId, String category, LocalDate examDate, Parts partBreakdown,
            int listeningRaw, int readingRaw, int listeningScore, int readingScore, int totalScore) {}

    public record AcademicRequest(UUID id, String requestCode, UUID enrollmentId, String requestType, String resumeMode,
            UUID desiredBranchId, String desiredShift, String desiredScheduleDays, String reason,
            String detailNote, String status, int version, OffsetDateTime createdAt) {}

    @JsonInclude(JsonInclude.Include.ALWAYS)
    public record Overview(boolean hasEnrollment, LocalDate referenceToday, Student student, UUID enrollmentId,
            ClassInfo classInfo, List<Enrollment> enrollments, List<Lesson> sessions, List<Attendance> attendance,
            List<Assignment> assignments, List<Grade> grades, List<AcademicRequest> academicRequests) {}
}
