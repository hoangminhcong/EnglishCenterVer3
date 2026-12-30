package englishcenter.modules.training.controller;

import java.util.UUID;

import englishcenter.modules.training.dto.TeacherDtos.*;
import englishcenter.modules.training.service.TeacherService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Công] Phase 09 · Portal Giảng viên: điểm danh, bài tập về nhà, bảng điểm MID/FINAL và theo dõi lớp (API #126–134, #139).
@RestController
@RequestMapping("/staff/teacher")
public class TeacherController {
    private final TeacherService teacher;

    public TeacherController(TeacherService teacher) {
        this.teacher = teacher;
    }

    // [#139 | Công] Tổng hợp tiến độ lớp, chuyên cần, BTVN, cam kết (AT_RISK) và điểm MID/FINAL.
    @GetMapping("/class-progress")
    ClassProgress classProgress(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId) {
        return teacher.classProgress(caller.user(), classId);
    }

    // [#126 | Công] Lấy bảng danh sách học viên cần điểm danh của 1 buổi học.
    @GetMapping("/attendance/{sessionId}")
    AttendanceSheet attendance(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID sessionId) {
        return teacher.attendance(caller.user(), sessionId);
    }

    // [#127 | Công] Lưu điểm danh hàng loạt cả buổi học (có version và ghi attendance_audit_logs).
    @PostMapping("/attendance")
    SaveAttendanceResponse saveAttendance(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody SaveAttendanceRequest input) {
        return teacher.saveAttendance(caller.user(), input);
    }

    // [#128 | Công] Xem danh sách bài tập đã giao và tình trạng nộp/chấm bài của từng học viên.
    @GetMapping("/assignments")
    AssignmentBoard assignments(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId,
            @RequestParam(required = false) UUID assignmentId) {
        return teacher.assignments(caller.user(), classId, assignmentId);
    }

    // [#129 | Công] Giao bài tập về nhà mới cho toàn bộ học viên đang học trong lớp.
    @PostMapping("/assignments")
    @ResponseStatus(HttpStatus.CREATED)
    ClassAssignment createAssignment(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateAssignmentRequest input) {
        return teacher.createAssignment(caller.user(), input);
    }

    // [#130 | Công] Chỉnh sửa số thứ tự và nội dung bài tập đã giao (có kiểm tra version).
    @PutMapping("/assignments/{assignmentId}")
    ClassAssignment updateAssignment(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID assignmentId,
            @Valid @RequestBody UpdateAssignmentRequest input) {
        return teacher.updateAssignment(caller.user(), assignmentId, input);
    }

    // [#131 | Công] Chấm và nhận xét bài tập của từng học viên (PASS/FAIL/COMPLETED/MISSING).
    @PutMapping("/assignments/{assignmentId}/grades/{enrollmentId}")
    SubmissionRosterItem gradeSubmission(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID assignmentId, @PathVariable UUID enrollmentId,
            @Valid @RequestBody GradeSubmissionRequest input) {
        return teacher.gradeSubmission(caller.user(), assignmentId, enrollmentId, input);
    }

    // [#132 | Công] Xem bảng điểm kiểm tra chính thức (MID/FINAL) chi tiết 8 phần TOEIC của lớp.
    @GetMapping("/grades")
    Gradebook grades(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId,
            @RequestParam ExamCategory category) {
        return teacher.grades(caller.user(), classId, category);
    }

    // [#133 | Công] Nhập điểm MID/FINAL (quy đổi Nghe/Đọc; nhập FINAL tự đẩy vào placement_queue).
    @PostMapping("/grades")
    @ResponseStatus(HttpStatus.CREATED)
    ExamGradeRow createGrades(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateGradesRequest input) {
        return teacher.createGrades(caller.user(), input);
    }

    // [#134 | Công] Sửa bảng điểm kiểm tra (có kiểm tra version và ghi grade_audit_logs).
    @PutMapping("/grades/{gradeId}")
    ExamGradeRow updateGrade(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID gradeId,
            @Valid @RequestBody UpdateGradeRequest input) {
        return teacher.updateGrade(caller.user(), gradeId, input);
    }
}
