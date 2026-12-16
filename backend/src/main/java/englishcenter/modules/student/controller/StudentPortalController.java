package englishcenter.modules.student.controller;

import java.util.UUID;

import englishcenter.modules.student.dto.PortalDtos.*;
import englishcenter.modules.student.service.StudentPortalService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class StudentPortalController {
    private final StudentPortalService portal;

    public StudentPortalController(StudentPortalService portal) {
        this.portal = portal;
    }

    @GetMapping("/students/me/portal-overview")
    Overview overview(@AuthenticationPrincipal SessionPrincipal caller) {
        return portal.overview(caller.user());
    }

    @PostMapping("/assignments/{id}/submissions")
    Submission submitAssignment(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody SubmitAssignmentRequest request) {
        return portal.submitAssignment(caller.user(), id, request);
    }

    @PostMapping("/support-requests")
    @ResponseStatus(HttpStatus.CREATED)
    AcademicRequest createAcademicRequest(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateAcademicRequest request) {
        return portal.createAcademicRequest(caller.user(), request);
    }
}
