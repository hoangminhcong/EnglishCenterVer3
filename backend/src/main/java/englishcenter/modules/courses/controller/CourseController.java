package englishcenter.modules.courses.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.courses.dto.CourseDtos.*;
import englishcenter.modules.courses.service.CourseService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff")
public class CourseController {
    private final CourseService courses;

    public CourseController(CourseService courses) {
        this.courses = courses;
    }

    @GetMapping("/courses")
    List<CourseRecord> list(@AuthenticationPrincipal SessionPrincipal caller,
                            @RequestParam(required = false) CourseContext context,
                            @RequestParam(required = false) CourseStatus status) {
        return courses.list(caller.user(), context, status);
    }

    @PostMapping("/courses")
    @ResponseStatus(HttpStatus.CREATED)
    CourseRecord create(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody UpsertCourseRequest body) {
        return courses.save(caller.user(), null, body);
    }

    @PutMapping("/courses/{id}")
    CourseRecord update(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                        @Valid @RequestBody UpsertCourseRequest body) {
        return courses.save(caller.user(), id, body);
    }

    @GetMapping("/course-combos")
    List<CourseComboRecord> combos(@AuthenticationPrincipal SessionPrincipal caller) {
        return courses.combos(caller.user());
    }

    @PostMapping("/course-combos")
    @ResponseStatus(HttpStatus.CREATED)
    CourseComboRecord createCombo(@AuthenticationPrincipal SessionPrincipal caller,
                                  @Valid @RequestBody UpsertCourseComboRequest body) {
        return courses.saveCombo(caller.user(), null, body);
    }

    @PutMapping("/course-combos/{id}")
    CourseComboRecord updateCombo(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                  @Valid @RequestBody UpsertCourseComboRequest body) {
        return courses.saveCombo(caller.user(), id, body);
    }
}
