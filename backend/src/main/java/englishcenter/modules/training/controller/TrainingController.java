package englishcenter.modules.training.controller;

import java.util.List;

import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.service.TrainingService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff/training")
public class TrainingController {
    private final TrainingService training;

    public TrainingController(TrainingService training) {
        this.training = training;
    }

    @GetMapping("/classes")
    List<CenterClass> supervision(@AuthenticationPrincipal SessionPrincipal caller,
                                  @ModelAttribute SupervisionFilter filter) {
        return training.supervision(caller.user(), filter);
    }

    @GetMapping("/public-schedules")
    List<PublicSchedule> publicSchedules(@AuthenticationPrincipal SessionPrincipal caller) {
        return training.publicSchedules(caller.user());
    }

    @GetMapping("/center-classes")
    List<CenterClass> classes(@AuthenticationPrincipal SessionPrincipal caller, @Valid @ModelAttribute ClassFilter filter) {
        return training.classes(caller.user(), filter);
    }
}
