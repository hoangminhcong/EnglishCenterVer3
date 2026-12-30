package englishcenter.modules.training.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.service.AcademicService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Công] Phase 07 · Giáo vụ mở lớp, duyệt phân công giảng viên và quản lý giáo trình buổi học (API #108–113).
@RestController
@RequestMapping("/staff/academic")
public class AcademicController {
    private final AcademicService academic;

    public AcademicController(AcademicService academic) {
        this.academic = academic;
    }

    // [#108 | Công] Xem danh sách lớp học (CLASSES) hoặc lớp có đơn nhận dạy chờ duyệt (APPROVAL).
    @GetMapping("/classes")
    List<CenterClass> classes(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(defaultValue = "CLASSES") AcademicTab tab, @Valid @ModelAttribute ClassFilter filter) {
        return academic.classes(caller.user(), tab, filter);
    }

    // [#109 | Công] Giáo vụ tạo lớp học mới theo khóa, cơ sở, ca học và ngày khai giảng.
    @PostMapping("/classes")
    @ResponseStatus(HttpStatus.CREATED)
    CenterClass create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody CreateClass input) {
        return academic.create(caller.user(), input);
    }

    // [#110 | Công] Duyệt mở lớp, chốt đơn nhận dạy giảng viên và tự sinh lịch buổi học.
    @PostMapping("/classes/{id}/approve")
    CenterClass approve(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody ApproveClass input) {
        return academic.approve(caller.user(), id, input);
    }

    // [#111 | Công] Xem danh sách nội dung các buổi học trong khung giáo trình theo khóa.
    @GetMapping("/course-syllabi")
    Syllabus lessons(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID courseId) {
        return academic.lessons(caller.user(), courseId);
    }

    // [#112 | Công] Thêm buổi học mới vào khung giáo trình của khóa.
    @PostMapping("/courses/{courseId}/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    Lesson createLesson(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID courseId,
                        @Valid @RequestBody LessonInput input) {
        return academic.saveLesson(caller.user(), courseId, null, input);
    }

    // [#113 | Công] Cập nhật nội dung buổi học trong khung giáo trình (có kiểm tra version).
    @PatchMapping("/courses/{courseId}/sessions/{sessionId}")
    Lesson updateLesson(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID courseId,
                        @PathVariable UUID sessionId, @Valid @RequestBody LessonInput input) {
        return academic.saveLesson(caller.user(), courseId, sessionId, input);
    }
}
