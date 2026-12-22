package englishcenter.modules.training.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public final class TeacherDtos {
    private TeacherDtos() {}

    public enum AttendanceStatus { Present, Late, Excused, Unexcused }
    public enum AssignmentGradeStatus { PASS, FAIL, COMPLETED, MISSING }
    public enum ExamCategory { MID, FINAL }
    public enum ProgressCommitment { VALID, AT_RISK, LOST, UNDETERMINED }

    public record ClassProgressSummary(UUID classId, String scheduleDays, String timeSlot,
            int completedSessions, int totalSessions, int assignmentCount, Integer passingScore) {}

    public record ClassProgressStudent(UUID enrollmentId, String fullName, String email,
            ProgressCommitment commitmentStatus, int passedAssignments, int missingAssignments,
            int attendedSessions, int absentSessions, Integer midScore, Integer finalScore) {}

    public record ClassProgress(ClassProgressSummary summary, List<ClassProgressStudent> students,
            int studentsToWatch) {}

    public record AttendanceEntry(UUID enrollmentId, UUID studentId, String studentCode, String fullName,
            String status, String note, Integer version) {}

    public record AttendanceSheet(List<AttendanceEntry> entries) {}

    public record SaveAttendanceItem(@NotNull UUID enrollmentId, UUID studentId, @NotNull AttendanceStatus status,
            String note, @Min(1) Integer version) {}

    public record SaveAttendanceRequest(@NotNull UUID sessionId,
            @NotEmpty List<@Valid SaveAttendanceItem> entries) {}

    public record SaveAttendanceResponse(UUID sessionId) {}

    public record ClassAssignment(UUID assignmentId, UUID classId, int assignmentNumber, String richContent,
            Integer assignedCount, int version) {}

    public record SubmissionRosterItem(UUID enrollmentId, UUID studentId, String fullName, boolean hasSubmission,
            String submissionUrl, String gradeStatus, String comment, int version) {}

    public record AssignmentBoard(List<ClassAssignment> assignments, int studentCount,
            List<SubmissionRosterItem> roster) {}

    public record CreateAssignmentRequest(@NotNull UUID classId, @NotNull @Min(1) Integer assignmentNumber,
            @NotBlank String richContent) {}

    public record UpdateAssignmentRequest(@NotNull @Min(1) Integer assignmentNumber, @NotBlank String richContent,
            @NotNull @Min(1) Integer version) {}

    public record GradeSubmissionRequest(@NotNull AssignmentGradeStatus gradeStatus, String comment,
            @NotNull @Min(1) Integer version) {}

    public record PartBreakdown(
            @NotNull @Min(0) @Max(6) Integer p1,
            @NotNull @Min(0) @Max(25) Integer p2,
            @NotNull @Min(0) @Max(39) Integer p3,
            @NotNull @Min(0) @Max(30) Integer p4,
            @NotNull @Min(0) @Max(30) Integer p5,
            @NotNull @Min(0) @Max(16) Integer p6,
            @NotNull @Min(0) @Max(29) Integer p7s,
            @NotNull @Min(0) @Max(25) Integer p7d) {
        public int listeningRaw() {
            return p1 + p2 + p3 + p4;
        }

        public int readingRaw() {
            return p5 + p6 + p7s + p7d;
        }
    }

    public record ExamGradeRow(UUID gradeId, UUID enrollmentId, String fullName, String category, LocalDate examDate,
            PartBreakdown partBreakdown, Integer listeningRaw, Integer readingRaw, Integer listeningScore,
            Integer readingScore, Integer totalScore, boolean canEdit, Integer version) {}

    public record Gradebook(List<ExamGradeRow> rows) {}

    public record CreateGradeEntry(@NotNull UUID enrollmentId, LocalDate examDate,
            @NotNull @Valid PartBreakdown partBreakdown) {}

    public record CreateGradesRequest(@NotNull UUID classId, @NotNull ExamCategory category, LocalDate examDate,
            @NotEmpty List<@Valid CreateGradeEntry> entries) {}

    public record UpdateGradeRequest(LocalDate examDate, @NotNull @Valid PartBreakdown partBreakdown,
            @NotBlank String changeReason, @NotNull @Min(1) Integer version) {}
}
