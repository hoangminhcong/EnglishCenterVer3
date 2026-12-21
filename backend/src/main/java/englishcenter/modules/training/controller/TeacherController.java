package englishcenter.modules.training.controller;

import java.util.UUID;

import englishcenter.modules.training.dto.TeacherDtos.*;
import englishcenter.modules.training.service.TeacherService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff/teacher")
public class TeacherController {
    private final TeacherService teacher;

    public TeacherController(TeacherService teacher) {
        this.teacher = teacher;
    }

    @GetMapping("/class-progress")
    ClassProgress classProgress(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId) {
        return teacher.classProgress(caller.user(), classId);
    }

    @GetMapping("/attendance/{sessionId}")
    AttendanceSheet attendance(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID sessionId) {
        return teacher.attendance(caller.user(), sessionId);
    }

    @PostMapping("/attendance")
    SaveAttendanceResponse saveAttendance(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody SaveAttendanceRequest input) {
        return teacher.saveAttendance(caller.user(), input);
    }

    @GetMapping("/assignments")
    AssignmentBoard assignments(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId,
            @RequestParam(required = false) UUID assignmentId) {
        return teacher.assignments(caller.user(), classId, assignmentId);
    }

    @PostMapping("/assignments")
    @ResponseStatus(HttpStatus.CREATED)
    ClassAssignment createAssignment(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateAssignmentRequest input) {
        return teacher.createAssignment(caller.user(), input);
    }

    @PutMapping("/assignments/{assignmentId}")
    ClassAssignment updateAssignment(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID assignmentId,
            @Valid @RequestBody UpdateAssignmentRequest input) {
        return teacher.updateAssignment(caller.user(), assignmentId, input);
    }

    @PutMapping("/assignments/{assignmentId}/grades/{enrollmentId}")
    SubmissionRosterItem gradeSubmission(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID assignmentId, @PathVariable UUID enrollmentId,
            @Valid @RequestBody GradeSubmissionRequest input) {
        return teacher.gradeSubmission(caller.user(), assignmentId, enrollmentId, input);
    }

    @GetMapping("/grades")
    Gradebook grades(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId,
            @RequestParam ExamCategory category) {
        return teacher.grades(caller.user(), classId, category);
    }

    @PostMapping("/grades")
    @ResponseStatus(HttpStatus.CREATED)
    ExamGradeRow createGrades(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateGradesRequest input) {
        return teacher.createGrades(caller.user(), input);
    }

    @PutMapping("/grades/{gradeId}")
    ExamGradeRow updateGrade(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID gradeId,
            @Valid @RequestBody UpdateGradeRequest input) {
        return teacher.updateGrade(caller.user(), gradeId, input);
    }
}
