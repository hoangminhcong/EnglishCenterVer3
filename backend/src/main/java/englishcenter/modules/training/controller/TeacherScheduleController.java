package englishcenter.modules.training.controller;

import java.time.LocalDate;
import java.util.UUID;

import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.service.AcademicService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff/teacher")
public class TeacherScheduleController {
    private final AcademicService academic;

    public TeacherScheduleController(AcademicService academic) {
        this.academic = academic;
    }

    @GetMapping("/dashboard")
    TeacherDashboard dashboard(@AuthenticationPrincipal SessionPrincipal caller,
                               @RequestParam(required = false) LocalDate today) {
        return academic.dashboard(caller.user(), today);
    }

    @GetMapping("/classes")
    TeacherItems<CenterClass> assigned(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) TeachingStatus teachingStatus, @RequestParam(required = false) String q) {
        return academic.assigned(caller.user(), teachingStatus, q);
    }

    @GetMapping("/teaching-plans")
    TeacherItems<TeacherSession> plans(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId,
            @RequestParam(required = false) TeachingStatus teachingStatus,
            @RequestParam(defaultValue = "false") boolean todayOnly, @RequestParam(required = false) String q) {
        return academic.plans(caller.user(), classId, teachingStatus, todayOnly, q);
    }

    @GetMapping("/schedule")
    TeacherSchedule schedule(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(defaultValue = "MINE") ScheduleTab tab,
            @RequestParam(required = false) @Min(1) @Max(12) Integer month,
            @RequestParam(required = false) @Min(1) @Max(9999) Integer year) {
        return academic.schedule(caller.user(), tab, month, year);
    }

    @PostMapping("/teaching-requests")
    @ResponseStatus(HttpStatus.CREATED)
    Application apply(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody TeachingRequest request) {
        return academic.apply(caller.user(), request);
    }
}
