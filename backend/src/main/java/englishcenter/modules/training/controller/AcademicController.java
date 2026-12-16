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

@RestController
@RequestMapping("/staff/academic")
public class AcademicController {
    private final AcademicService academic;

    public AcademicController(AcademicService academic) {
        this.academic = academic;
    }

    @GetMapping("/classes")
    List<CenterClass> classes(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(defaultValue = "CLASSES") AcademicTab tab, @Valid @ModelAttribute ClassFilter filter) {
        return academic.classes(caller.user(), tab, filter);
    }

    @PostMapping("/classes")
    @ResponseStatus(HttpStatus.CREATED)
    CenterClass create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody CreateClass input) {
        return academic.create(caller.user(), input);
    }

    @PostMapping("/classes/{id}/approve")
    CenterClass approve(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody ApproveClass input) {
        return academic.approve(caller.user(), id, input);
    }

    @GetMapping("/course-syllabi")
    Syllabus lessons(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID courseId) {
        return academic.lessons(caller.user(), courseId);
    }

    @PostMapping("/courses/{courseId}/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    Lesson createLesson(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID courseId,
                        @Valid @RequestBody LessonInput input) {
        return academic.saveLesson(caller.user(), courseId, null, input);
    }

    @PatchMapping("/courses/{courseId}/sessions/{sessionId}")
    Lesson updateLesson(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID courseId,
                        @PathVariable UUID sessionId, @Valid @RequestBody LessonInput input) {
        return academic.saveLesson(caller.user(), courseId, sessionId, input);
    }
}
