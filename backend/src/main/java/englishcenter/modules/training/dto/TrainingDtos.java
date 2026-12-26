package englishcenter.modules.training.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.*;

public final class TrainingDtos {
    private TrainingDtos() {}

    public enum AcademicTab { CLASSES, APPROVAL }
    public enum TeachingStatus { UPCOMING, TEACHING, COMPLETED }
    public enum ScheduleTab { MINE, OPEN }
    public enum StudyMode { Offline, Online }
    public enum ClassStatus { upcoming, open, full, ongoing, completed, cancelled }
    public enum Recruitment { OPEN, CLOSED }

    public record ClassFilter(UUID courseId, UUID branchId, String scheduleId, Recruitment recruitmentStatus,
            @Min(1) @Max(12) Integer month, Integer year, Boolean availableOnly, String q) {}

    public record SupervisionFilter(UUID courseId, UUID branchId, StudyMode studyMode, ClassStatus status, String q) {}

    public record CreateClass(@NotNull UUID courseId, @NotNull UUID branchId, @NotBlank String scheduleId,
            @NotNull LocalDate startDate, @Size(max = 80) String roomLabel, @Min(1) Integer capacity) {}

    public record ApproveClass(@NotNull @Min(1) Integer version,
            @NotNull(message = "Vui lòng chọn đơn nhận dạy của giảng viên.") UUID applicationId) {}

    public record TeachingRequest(@NotNull UUID classId, String note) {}
    public record Application(UUID id, UUID classId, String status) {}
    public record TeacherSession(UUID sessionId, UUID classId, String classCode, String courseName, int sessionNumber,
            LocalDate date, String time, String scheduleLabel, String roomLabel, String topic, String content) {}
    public record TeacherDashboard(List<TeacherSession> todaySessions, List<CenterClass> activeClasses) {}
    public record TeacherItems<T>(List<T> items, int total) {
        public TeacherItems(List<T> items) {
            this(items, items.size());
        }
    }
    public record TeacherSchedule(List<TeacherSession> sessions, List<CenterClass> classes) {}

    public record Syllabus(List<Lesson> sessions) {}
    public record Lesson(UUID id, UUID courseId, int sessionNumber, String title, String content,
            String activityType, int version) {}
    public record LessonInput(@NotNull @Min(1) Integer sessionNumber, @NotBlank @Size(max = 200) String title,
            @NotBlank String content, @Pattern(regexp = "class|review|demo|mid|final") String activityType,
            @Min(1) Integer version) {}

    public record PublicSchedule(UUID id, String classCode, UUID courseId, String courseName, String courseSubtitle,
            UUID branchId, String branchName, String branchShortLabel, String studyMode, LocalDate startDate,
            String scheduleSlotId, String scheduleLabel, String studyDays, String startTime, String endTime,
            String roomLabel, int capacity, int enrolledCount, String status, String timeSlot, boolean isPublished,
            String classTypeLabel) {}

    public record CenterClass(UUID id, UUID classId, String classCode, UUID courseId, String courseName,
            UUID branchId, String branchName, String studyMode, String scheduleId, String scheduleLabel,
            String scheduleDays, String timeSlot, String roomLabel, UUID teacherId, String teacherCode,
            String teacherName, LocalDate startDate, LocalDate endDate, int capacity, int enrolledCount,
            int completedSessions, int totalSessions, int attendanceCount, double attendanceRatePercent, double homeworkCompletionPercent,
            String status, String approvalStatus, String recruitmentStatus, String teachingStatus,
            UUID applicationId, String requestStatus, String conflictClassCode, LocalDate conflictDate,
            boolean canApply, boolean canApprove, boolean isPublished, int version) {}

    public record RegistrationClass(UUID classId, String classCode, UUID courseId, UUID branchId,
            String branch, String schedule, String teacher, int occupancy, int capacity, boolean recruiting) {}
}
