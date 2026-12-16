package englishcenter.modules.training.controller;

import java.util.UUID;

import englishcenter.common.pagination.PageQuery;
import englishcenter.modules.training.dto.PlacementDtos.*;
import englishcenter.modules.training.service.PlacementService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@Validated
@RestController
@RequestMapping("/staff/academic")
public class PlacementController {
    private final PlacementService placement;

    public PlacementController(PlacementService placement) {
        this.placement = placement;
    }

    @GetMapping("/students")
    StudentPage students(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @ModelAttribute StudentFilter filter, @Valid @ModelAttribute PageQuery page) {
        return placement.students(caller.user(), filter, page);
    }

    @GetMapping("/placement-queue")
    QueuePage queue(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @ModelAttribute QueueFilter filter, @Valid @ModelAttribute PageQuery page) {
        return placement.queue(caller.user(), filter, page);
    }

    @PatchMapping("/placement-queue/{queueId}/commitment")
    QueueItem updateCommitment(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID queueId,
            @Valid @RequestBody UpdateCommitmentRequest input) {
        return placement.updateCommitment(caller.user(), queueId, input);
    }

    @PostMapping("/student-requests/{id}/status")
    HoldResult resolveHold(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
            @Valid @RequestBody ResolveHoldRequest input) {
        return placement.resolveHold(caller.user(), id, input);
    }

    @PostMapping("/placement-preview")
    PlacementPreview preview(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody PlacementPreviewRequest input) {
        return placement.preview(caller.user(), input);
    }

    @PostMapping("/placement-confirm")
    @ResponseStatus(HttpStatus.CREATED)
    StudentEnrollment confirm(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 8, max = 120) String key,
            @Valid @RequestBody PlacementConfirmRequest input) {
        return placement.confirmPlacement(caller.user(), input, key);
    }

    @PostMapping("/class-transfers")
    StudentEnrollment transfer(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody ClassTransferRequest input) {
        return placement.transfer(caller.user(), input);
    }
}
