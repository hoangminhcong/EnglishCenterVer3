package englishcenter.modules.training.service;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.training.dto.TeacherDtos.*;
import englishcenter.modules.training.repository.TeacherRepository;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.*;

// [Phụ trách: Công] Phase 09 · Nghiệp vụ Portal Giảng viên: theo dõi lớp, điểm danh, giao/chấm BTVN và bảng điểm MID/FINAL (API #126–134, #139).
@Service
@Transactional(readOnly = true)
public class TeacherService {
    private final TeacherRepository teacher;

    public TeacherService(TeacherRepository teacher) {
        this.teacher = teacher;
    }

    // [#139 | Công] Tổng hợp tiến độ lớp, chuyên cần, BTVN, trạng thái cam kết (AT_RISK/LOST) và điểm MID/FINAL.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ClassProgress classProgress(AuthUserSession user, UUID classId) {
        UUID teacherId = requireTeacher(user, "teacher.classes.view");
        if (!user.permissions().containsAll(List.of("attendance.view", "assignments.view", "grades.view"))) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền xem dữ liệu theo dõi lớp học.");
        }
        verifyClassOwner(teacherId, classId);
        var summary = teacher.classProgressSummary(classId);
        var students = teacher.classProgressStudents(classId);
        int studentsToWatch = (int) students.stream().filter(student ->
                student.commitmentStatus() == ProgressCommitment.AT_RISK
                        || student.commitmentStatus() == ProgressCommitment.LOST).count();
        return new ClassProgress(summary, students, studentsToWatch);
    }

    // [#126 | Công] Tải danh sách học viên cần điểm danh của 1 buổi học thuộc lớp Giảng viên phụ trách.
    public AttendanceSheet attendance(AuthUserSession user, UUID sessionId) {
        UUID teacherId = requireTeacher(user, "attendance.view");
        var session = teacher.findSessionOwner(sessionId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy buổi học."));
        if (!teacherId.equals(session.teacherId())) {
            throw new ApiException(FORBIDDEN, "Bạn không phụ trách buổi học của lớp này.");
        }
        return new AttendanceSheet(teacher.attendanceEntries(session.classId(), sessionId));
    }

    // [#127 | Công] Lưu điểm danh hàng loạt cả buổi học (kiểm tra trùng HV, version và tự ghi attendance_audit_logs).
    @Transactional
    public SaveAttendanceResponse saveAttendance(AuthUserSession user, SaveAttendanceRequest input) {
        UUID teacherId = requireTeacherAny(user, "attendance.create", "attendance.update");
        var session = teacher.findSessionOwner(input.sessionId())
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy buổi học."));
        if (!teacherId.equals(session.teacherId())) {
            throw new ApiException(FORBIDDEN, "Bạn không phụ trách buổi học của lớp này.");
        }
        var seen = new HashSet<UUID>();
        for (var entry : input.entries()) {
            if (!seen.add(entry.enrollmentId())) {
                throw new ApiException(BAD_REQUEST, "Danh sách điểm danh có học viên bị trùng.");
            }
            var enrollment = teacher.findClassEnrollment(session.classId(), entry.enrollmentId())
                    .orElseThrow(() -> new ApiException(BAD_REQUEST, "Học viên không thuộc lớp này."));
            String note = entry.note() == null ? "" : entry.note().strip();
            var existing = teacher.lockAttendance(input.sessionId(), entry.enrollmentId());
            if (existing.isPresent()) {
                var current = existing.get();
                if (!user.permissions().contains("attendance.update")) {
                    throw new ApiException(FORBIDDEN, "Bạn không có quyền chỉnh sửa điểm danh.");
                }
                if (entry.version() != null && current.version() != entry.version()) {
                    throw new ApiException(CONFLICT, "Điểm danh đã được cập nhật trước đó. Vui lòng tải lại.");
                }
                if (!current.status().equals(entry.status().name()) || !Objects.equals(current.note(), note)) {
                    teacher.updateAttendance(current.id(), entry.status().name(), note, teacherId);
                    teacher.logAttendanceChange(current.id(), input.sessionId(), entry.enrollmentId(),
                            current.status(), entry.status().name(), current.note(), note, user.userId());
                }
            } else {
                if (!user.permissions().contains("attendance.create")) {
                    throw new ApiException(FORBIDDEN, "Bạn không có quyền điểm danh buổi học.");
                }
                if (entry.version() != null) {
                    throw new ApiException(CONFLICT, "Điểm danh đã thay đổi. Vui lòng tải lại.");
                }
                UUID id = teacher.insertAttendance(session.classId(), input.sessionId(), entry.enrollmentId(),
                        enrollment.studentId(), entry.status().name(), note, teacherId);
                teacher.logAttendanceChange(id, input.sessionId(), entry.enrollmentId(),
                        null, entry.status().name(), "", note, user.userId());
            }
        }
        return new SaveAttendanceResponse(input.sessionId());
    }

    // [#128 | Công] Lấy danh sách bài tập đã giao của lớp và bảng bài nộp/chấm điểm theo assignmentId (nếu truyền).
    public AssignmentBoard assignments(AuthUserSession user, UUID classId, UUID assignmentId) {
        UUID teacherId = requireTeacher(user, "assignments.view");
        verifyClassOwner(teacherId, classId);
        var list = teacher.assignments(classId);
        int count = teacher.enrolledCount(classId);
        if (assignmentId == null) {
            return new AssignmentBoard(list, count, List.of());
        }
        if (!teacher.assignmentInClass(classId, assignmentId)) {
            throw new ApiException(NOT_FOUND, "Không tìm thấy bài tập trong lớp này.");
        }
        return new AssignmentBoard(list, count, teacher.submissionRoster(classId, assignmentId));
    }

    // [#129 | Công] Tạo BTVN mới (số thứ tự duy nhất theo lớp) và tự khởi tạo bản ghi bài nộp cho toàn bộ HV trong lớp.
    @Transactional
    public ClassAssignment createAssignment(AuthUserSession user, CreateAssignmentRequest input) {
        UUID teacherId = requireTeacher(user, "assignments.create");
        verifyClassOwner(teacherId, input.classId());
        String content = input.richContent().strip();
        if (content.isEmpty()) {
            throw new ApiException(BAD_REQUEST, "Nội dung bài tập không được để trống.");
        }
        UUID id;
        try {
            id = teacher.insertAssignment(input.classId(), input.assignmentNumber(), content, teacherId);
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Số thứ tự bài tập đã tồn tại trong lớp này.");
        }
        teacher.seedSubmissionsForClass(id, input.classId());
        return teacher.findAssignment(id).orElseThrow();
    }

    // [#130 | Công] Chỉnh sửa số thứ tự và nội dung BTVN đã giao (kiểm tra quyền chủ lớp, version và chống trùng số thứ tự).
    @Transactional
    public ClassAssignment updateAssignment(AuthUserSession user, UUID assignmentId, UpdateAssignmentRequest input) {
        UUID teacherId = requireTeacher(user, "assignments.update");
        var owner = teacher.lockAssignment(assignmentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy bài tập."));
        if (!teacherId.equals(owner.teacherId())) {
            throw new ApiException(FORBIDDEN, "Bạn không phụ trách lớp của bài tập này.");
        }
        if (owner.version() != input.version()) {
            throw new ApiException(CONFLICT, "Bài tập đã được cập nhật trước đó. Vui lòng tải lại.");
        }
        String content = input.richContent().strip();
        if (content.isEmpty()) {
            throw new ApiException(BAD_REQUEST, "Nội dung bài tập không được để trống.");
        }
        try {
            if (teacher.updateAssignment(assignmentId, input.assignmentNumber(), content, input.version()) != 1) {
                throw new ApiException(CONFLICT, "Bài tập đã thay đổi. Vui lòng tải lại.");
            }
        } catch (DuplicateKeyException ex) {
            throw new ApiException(CONFLICT, "Số thứ tự bài tập đã tồn tại trong lớp này.");
        }
        return teacher.findAssignment(assignmentId).orElseThrow();
    }

    // [#131 | Công] Chấm điểm & nhận xét BTVN cho từng học viên (PASS/FAIL/COMPLETED/MISSING, có kiểm tra version).
    @Transactional
    public SubmissionRosterItem gradeSubmission(AuthUserSession user, UUID assignmentId, UUID enrollmentId,
            GradeSubmissionRequest input) {
        UUID teacherId = requireTeacher(user, "assignments.grade");
        var owner = teacher.lockAssignment(assignmentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy bài tập."));
        if (!teacherId.equals(owner.teacherId())) {
            throw new ApiException(FORBIDDEN, "Bạn không phụ trách lớp của bài tập này.");
        }
        var enrollment = teacher.findClassEnrollment(owner.classId(), enrollmentId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Học viên không thuộc lớp này."));
        String comment = input.comment() == null ? "" : input.comment().strip();
        var existing = teacher.lockSubmission(assignmentId, enrollmentId);
        if (existing.isPresent()) {
            var current = existing.get();
            if (current.version() != input.version()
                    || teacher.updateGradedSubmission(current.id(), input.gradeStatus().name(), comment, teacherId,
                            input.version()) != 1) {
                throw new ApiException(CONFLICT, "Đánh giá bài tập đã thay đổi. Vui lòng tải lại.");
            }
        } else {
            if (input.version() != 1) {
                throw new ApiException(CONFLICT, "Đánh giá bài tập đã thay đổi. Vui lòng tải lại.");
            }
            teacher.insertGradedSubmission(assignmentId, enrollmentId, enrollment.studentId(),
                    input.gradeStatus().name(), comment, teacherId);
        }
        return teacher.findSubmissionItem(assignmentId, enrollmentId).orElseThrow();
    }

    // [#132 | Công] Xem bảng điểm kiểm tra chính thức (MID/FINAL) của lớp kèm quyền thêm/sửa.
    public Gradebook grades(AuthUserSession user, UUID classId, ExamCategory category) {
        UUID teacherId = requireTeacher(user, "grades.view");
        verifyClassOwner(teacherId, classId);
        return new Gradebook(teacher.gradebook(classId, category, user.permissions().contains("grades.create"),
                user.permissions().contains("grades.update")));
    }

    // [#133 | Công] Nhập điểm MID/FINAL 8 phần TOEIC, quy đổi LC/RC, ghi grade_audit_logs và tự đẩy vào placement_queue khi nhập FINAL.
    @Transactional
    public ExamGradeRow createGrades(AuthUserSession user, CreateGradesRequest input) {
        UUID teacherId = requireTeacher(user, "grades.create");
        verifyClassOwner(teacherId, input.classId());
        UUID firstCreatedId = null;
        for (var entry : input.entries()) {
            var enrollment = teacher.findClassEnrollment(input.classId(), entry.enrollmentId())
                    .orElseThrow(() -> new ApiException(BAD_REQUEST, "Học viên không thuộc lớp này."));
            var parts = entry.partBreakdown();
            int lc = scaleListening(parts.listeningRaw());
            int rc = scaleReading(parts.readingRaw());
            int total = lc + rc;
            UUID gradeId;
            try {
                gradeId = teacher.insertGrade(input.classId(), enrollment.enrollmentId(), enrollment.studentId(),
                        input.category(), parts, lc, rc, teacherId);
            } catch (DuplicateKeyException ex) {
                throw new ApiException(CONFLICT, "Học viên đã có bảng điểm cho kỳ kiểm tra này.");
            }
            teacher.logGradeChange(gradeId, user.userId(), "Nhập điểm ban đầu", null, parts, null, total);
            if (input.category() == ExamCategory.FINAL && !teacher.hasWaitingQueue(enrollment.enrollmentId())) {
                enqueueAfterFinal(enrollment, total);
            }
            if (firstCreatedId == null) firstCreatedId = gradeId;
        }
        return teacher.findGradeRow(firstCreatedId, user.permissions().contains("grades.update")).orElseThrow();
    }

    // [#134 | Công] Sửa điểm kiểm tra MID/FINAL (kiểm tra version, quy đổi lại điểm và ghi lịch sử grade_audit_logs).
    @Transactional
    public ExamGradeRow updateGrade(AuthUserSession user, UUID gradeId, UpdateGradeRequest input) {
        UUID teacherId = requireTeacher(user, "grades.update");
        var current = teacher.lockGrade(gradeId)
                .orElseThrow(() -> new ApiException(NOT_FOUND, "Không tìm thấy bảng điểm."));
        if (!teacherId.equals(current.teacherId())) {
            throw new ApiException(FORBIDDEN, "Bạn không phụ trách lớp của bảng điểm này.");
        }
        if (current.version() != input.version()) {
            throw new ApiException(CONFLICT, "Bảng điểm đã được cập nhật trước đó. Vui lòng tải lại.");
        }
        var parts = input.partBreakdown();
        int lc = scaleListening(parts.listeningRaw());
        int rc = scaleReading(parts.readingRaw());
        int total = lc + rc;
        if (teacher.updateGrade(gradeId, parts, lc, rc, teacherId, input.version()) != 1) {
            throw new ApiException(CONFLICT, "Bảng điểm đã thay đổi. Vui lòng tải lại.");
        }
        teacher.logGradeChange(gradeId, user.userId(), input.changeReason(), current.parts(), parts,
                current.totalScore(), total);
        return teacher.findGradeRow(gradeId, true).orElseThrow();
    }

    // Tự động đẩy học viên vào hàng đợi xếp lớp sau khi có điểm FINAL: RETAKE nếu chưa đạt passing_score, CONTINUE nếu đạt và thuộc combo.
    private void enqueueAfterFinal(TeacherRepository.EnrollmentRef enrollment, int totalScore) {
        int passing = teacher.coursePassingScore(enrollment.courseId()).orElse(0);
        boolean passed = totalScore >= passing;
        String queueCommitment = "LOST".equals(enrollment.commitment()) ? "LOST" : "VALID";
        if (!passed) {
            teacher.enqueueAfterFinal(enrollment.enrollmentId(), enrollment.studentId(), "RETAKE",
                    enrollment.courseId(), enrollment.branchId(), queueCommitment);
            return;
        }
        if (enrollment.comboId() != null) {
            teacher.nextComboCourse(enrollment.comboId(), enrollment.courseId())
                    .ifPresent(nextCourseId -> teacher.enqueueAfterFinal(enrollment.enrollmentId(),
                            enrollment.studentId(), "CONTINUE", nextCourseId, enrollment.branchId(), queueCommitment));
        }
    }

    private int scaleListening(int raw) {
        return teacher.scaleListeningFromActiveTable(raw).orElseGet(() -> {
            if (raw <= 0) return 5;
            if (raw <= 75) return (raw + 2) * 5;
            if (raw <= 95) return (raw + 3) * 5;
            return 495;
        });
    }

    private int scaleReading(int raw) {
        return teacher.scaleReadingFromActiveTable(raw).orElseGet(() -> {
            if (raw <= 2) return 5;
            return Math.min(495, (raw - 1) * 5);
        });
    }

    private void verifyClassOwner(UUID teacherId, UUID classId) {
        if (!teacher.ownsClass(teacherId, classId)) {
            if (!teacher.classExists(classId)) {
                throw new ApiException(NOT_FOUND, "Không tìm thấy lớp học.");
            }
            throw new ApiException(FORBIDDEN, "Bạn không phụ trách lớp này.");
        }
    }

    private static UUID requireTeacher(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"TEACHER".equals(user.role()) || !"OWN".equals(user.scopeType())
                || user.employeeId() == null || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác giảng dạy này.");
        }
        return user.employeeId();
    }

    private static UUID requireTeacherAny(AuthUserSession user, String first, String second) {
        if (!"STAFF".equals(user.portalType()) || !"TEACHER".equals(user.role()) || !"OWN".equals(user.scopeType())
                || user.employeeId() == null
                || (!user.permissions().contains(first) && !user.permissions().contains(second))) {
            throw new ApiException(FORBIDDEN, "Bạn không có quyền thực hiện thao tác giảng dạy này.");
        }
        return user.employeeId();
    }
}
