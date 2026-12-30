package englishcenter.modules.student.service;

import java.net.URI;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.student.dto.PortalDtos.*;
import englishcenter.modules.student.repository.StudentPortalRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Công] Phase 10 · Nghiệp vụ Cổng học viên (Student Portal): tổng quan khóa học, nộp BTVN và gửi yêu cầu học vụ (API #33–35).
@Service
public class StudentPortalService {
    private static final DateTimeFormatter CODE_DATE = DateTimeFormatter.BASIC_ISO_DATE;

    private final StudentPortalRepository portal;
    private final Clock clock;

    public StudentPortalService(StudentPortalRepository portal, Clock clock) {
        this.portal = portal;
        this.clock = clock;
    }

    // Chọn lượt ghi danh hiện hành: ưu tiên đang học (STUDYING), sau đó đến bản ghi gần nhất chưa chuyển lớp.
    private static Enrollment currentEnrollment(List<Enrollment> history) {
        return history.stream().filter(e -> "STUDYING".equals(e.academicStatus())).findFirst()
                .orElseGet(() -> history.stream().filter(e -> !"TRANSFERRED".equals(e.academicStatus()))
                        .findFirst().orElse(null));
    }

    // [#33 | Công] Tổng hợp dữ liệu cổng học viên (hasEnrollment, lớp hiện tại, lịch học, điểm danh, BTVN, bảng điểm, đơn học vụ).
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Overview overview(AuthUserSession user) {
        UUID studentId = requireStudent(user);
        var history = portal.enrollments(studentId);
        var current = currentEnrollment(history);
        var student = portal.profile(studentId, user.userId(), current);
        var requests = portal.requests(studentId);
        LocalDate today = LocalDate.now(clock);
        if (current == null || "STOPPED".equals(current.academicStatus())) {
            return new Overview(false, today, student, null, null, history, List.of(), List.of(),
                    List.of(), List.of(), requests);
        }
        return new Overview(true, today, student, current.enrollmentId(), portal.classInfo(current.classId()), history,
                portal.sessions(current.classId()), portal.attendance(current), portal.assignments(current),
                portal.grades(current), requests);
    }

    // [#34 | Công] Học viên nộp mới/sửa BTVN hoặc tự nhập điểm luyện tập (chặn khi bài đã đóng/đã đạt, kiểm tra version & URL HTTP(S)).
    @Transactional
    public Submission submitAssignment(AuthUserSession user, UUID assignmentId, SubmitAssignmentRequest input) {
        UUID studentId = requireStudent(user);
        var assignment = portal.findAssignment(assignmentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy bài tập về nhà."));
        var enrollment = portal.findEligibleEnrollmentForClass(studentId, assignment.classId())
                .orElseThrow(() -> new ApiException(FORBIDDEN, "Bạn không thuộc lớp của bài tập này."));
        if (assignment.isClosed()) {
            throw new ApiException(CONFLICT, "Bài tập đã đóng nhận bài.");
        }

        String url = normalizeHttpUrl(input.submissionUrl());
        String note = input.studentNote() == null ? "" : input.studentNote().strip();
        if (assignment.isDemoTest()) {
            boolean hasDemoScores = input.demoLcScore() != null && input.demoRcScore() != null;
            if (!hasDemoScores && url == null) {
                throw new ApiException(BAD_REQUEST, "Vui lòng nhập đầy đủ điểm LC và RC (0–495).");
            }
        } else {
            boolean hasPartScores = input.lcCorrect() != null && input.rcCorrect() != null;
            if (url == null && note.isEmpty() && !hasPartScores) {
                throw new ApiException(BAD_REQUEST, "Vui lòng nhập liên kết bài nộp hoặc nội dung bài làm.");
            }
        }

        var existing = portal.lockSubmission(assignmentId, enrollment.id());
        if (existing.isPresent()) {
            var current = existing.get();
            if ("PASS".equals(current.gradeStatus()) || "COMPLETED".equals(current.gradeStatus())) {
                throw new ApiException(CONFLICT, "Bài tập đã được giảng viên xác nhận đạt, không thể chỉnh sửa.");
            }
            if (input.version() != null && current.version() != input.version()) {
                throw new ApiException(CONFLICT, "Bài nộp đã thay đổi. Vui lòng tải lại trang.");
            }
            boolean resetMissing = "MISSING".equals(current.gradeStatus());
            if (portal.updateSubmission(current.id(), url, note, input.lcCorrect(), input.rcCorrect(),
                    input.demoLcScore(), input.demoRcScore(), resetMissing, current.version()) != 1) {
                throw new ApiException(CONFLICT, "Bài nộp đã thay đổi. Vui lòng tải lại trang.");
            }
        } else {
            if (input.version() != null && input.version() != 1) {
                throw new ApiException(CONFLICT, "Bài nộp đã thay đổi. Vui lòng tải lại trang.");
            }
            try {
                portal.insertSubmission(assignmentId, enrollment.id(), studentId, url, note,
                        input.lcCorrect(), input.rcCorrect(), input.demoLcScore(), input.demoRcScore());
            } catch (DuplicateKeyException ex) {
                throw new ApiException(CONFLICT, "Bài nộp đã được tạo đồng thời. Vui lòng thử lại.");
            }
        }
        return portal.findSubmission(assignmentId, enrollment.id()).orElseThrow();
    }

    // [#35 | Công] Học viên gửi yêu cầu học vụ sau Final Test (REPEAT/HOLD/RETURN/CONTINUE), chống trùng đơn PENDING và đồng bộ vào placement_queue.
    @Transactional
    public AcademicRequest createAcademicRequest(AuthUserSession user, CreateAcademicRequest input) {
        UUID studentId = requireStudent(user);
        var enrollment = portal.lockStudentEnrollment(input.enrollmentId(), studentId)
                .orElseThrow(() -> new ApiException(FORBIDDEN, "Không tìm thấy lượt ghi danh của bạn."));
        if (!"ENROLLED".equals(enrollment.registrationStatus())
                || "STOPPED".equals(enrollment.academicStatus())
                || "TRANSFERRED".equals(enrollment.academicStatus())) {
            throw new ApiException(BAD_REQUEST, "Lượt ghi danh hiện tại không thể gửi yêu cầu học vụ.");
        }

        var current = currentEnrollment(portal.enrollments(studentId));
        if (current == null || !current.enrollmentId().equals(enrollment.id())) {
            throw new ApiException(CONFLICT, "Lớp hiện tại đã thay đổi. Vui lòng tải lại bảng điểm.");
        }
        if (!portal.hasFinalGrade(enrollment.id(), enrollment.classId())) {
            throw new ApiException(CONFLICT, "Bạn chỉ có thể gửi nguyện vọng sau khi giảng viên nhập điểm Final Test của lớp này.");
        }

        var type = input.requestType();
        if (type == AcademicRequestType.HOLD && !"STUDYING".equals(enrollment.academicStatus())) {
            throw new ApiException(BAD_REQUEST, "Chỉ có thể gửi yêu cầu bảo lưu khi đang theo học.");
        }

        UUID desiredBranchId = null;
        String desiredShift = null;
        String desiredScheduleDays = null;
        String resumeMode = null;

        if (type != AcademicRequestType.HOLD) {
            if (input.desiredBranchId() == null || !portal.isActiveBranch(input.desiredBranchId())) {
                throw new ApiException(BAD_REQUEST, "Vui lòng chọn cơ sở nguyện vọng hợp lệ.");
            }
            if (input.desiredShift() == null || input.desiredScheduleDays() == null) {
                throw new ApiException(BAD_REQUEST, "Vui lòng chọn đầy đủ ca học và lịch học nguyện vọng.");
            }
            desiredBranchId = input.desiredBranchId();
            desiredShift = input.desiredShift();
            desiredScheduleDays = input.desiredScheduleDays();
            if (type == AcademicRequestType.RETURN && input.resumeMode() != null) {
                resumeMode = input.resumeMode().name();
            }
        }

        if (portal.hasPendingRequest(enrollment.id(), type.name())) {
            throw new ApiException(CONFLICT, "Bạn đã có yêu cầu loại này đang chờ Giáo vụ xử lý.");
        }

        String reason = input.reason() == null ? "" : input.reason().strip();
        String detailNote = input.detailNote() == null ? "" : input.detailNote().strip();
        boolean withResumeMode = portal.hasResumeModeColumn();
        String requestCode = "REQ-" + LocalDate.now(clock).format(CODE_DATE) + "-"
                + UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase(Locale.ROOT);

        UUID requestId = portal.insertAcademicRequest(requestCode, studentId, enrollment.id(), enrollment.classId(),
                enrollment.courseId(), type.name(), resumeMode, desiredBranchId, desiredShift, desiredScheduleDays,
                reason, detailNote, withResumeMode);

        String queueType = type == AcademicRequestType.REPEAT ? "RETAKE" : type.name();
        UUID targetCourseId = resolveTargetCourse(enrollment, type);
        UUID queueBranchId = desiredBranchId != null ? desiredBranchId : enrollment.branchId();
        String queueCommitment = "LOST".equals(enrollment.commitmentStatus()) ? "LOST" : "VALID";

        var existingAutoQueue = portal.findAutoWaitingQueue(enrollment.id(), queueType);
        if (existingAutoQueue.isPresent()) {
            portal.attachRequestToWaitingQueue(existingAutoQueue.get(), requestId, targetCourseId, queueBranchId);
        } else {
            portal.insertPlacementQueue(enrollment.id(), studentId, requestId, queueType,
                    targetCourseId, queueBranchId, queueCommitment);
        }

        var saved = portal.findAcademicRequest(requestId).orElseThrow();
        if (!withResumeMode && resumeMode != null) {
            return new AcademicRequest(saved.id(), saved.requestCode(), saved.enrollmentId(), saved.requestType(),
                    resumeMode, saved.desiredBranchId(), saved.desiredShift(), saved.desiredScheduleDays(),
                    saved.reason(), saved.detailNote(), saved.status(), saved.version(), saved.createdAt());
        }
        return saved;
    }

    private UUID resolveTargetCourse(StudentPortalRepository.StudentEnrollmentRef enrollment, AcademicRequestType type) {
        if (type != AcademicRequestType.CONTINUE) {
            return enrollment.courseId();
        }
        if (enrollment.comboId() != null) {
            var next = portal.nextComboCourse(enrollment.comboId(), enrollment.courseId());
            if (next.isPresent()) return next.get();
        }
        return portal.nextOrderedCourse(enrollment.courseId()).orElse(enrollment.courseId());
    }

    private static UUID requireStudent(AuthUserSession user) {
        if (!"CLIENT".equals(user.portalType()) || !"STUDENT".equals(user.role())
                || !"CLIENT".equals(user.scopeType()) || user.studentId() == null) {
            throw new ApiException(FORBIDDEN, "Chỉ học viên được thực hiện thao tác này.");
        }
        return user.studentId();
    }

    private static String normalizeHttpUrl(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String trimmed = raw.strip();
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme();
            if (scheme == null || (!scheme.equalsIgnoreCase("https") && !scheme.equalsIgnoreCase("http"))
                    || uri.getHost() == null || uri.getHost().isBlank()) {
                throw new ApiException(BAD_REQUEST, "Liên kết bài nộp phải bắt đầu bằng http:// hoặc https://.");
            }
            return trimmed;
        } catch (IllegalArgumentException ex) {
            throw new ApiException(BAD_REQUEST, "Liên kết bài nộp không hợp lệ.");
        }
    }
}
