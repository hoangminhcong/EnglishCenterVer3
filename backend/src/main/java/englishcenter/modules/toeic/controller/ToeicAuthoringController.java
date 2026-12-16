package englishcenter.modules.toeic.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;
import englishcenter.modules.toeic.service.ToeicAuthoringService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff/learning/tests")
public class ToeicAuthoringController {
    private final ToeicAuthoringService tests;

    public ToeicAuthoringController(ToeicAuthoringService tests) {
        this.tests = tests;
    }

    @GetMapping
    List<TestSummary> list(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) TestStatus status,
            @RequestParam(required = false) String collectionGroup,
            @RequestParam(required = false) String q) {
        return tests.list(caller.user(), status, collectionGroup, q);
    }

    @GetMapping("/{id}")
    TestDetail detail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.detail(caller.user(), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TestDetail createDraft(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateDraftTestRequest request) {
        return tests.createDraft(caller.user(), request);
    }

    @PutMapping("/{id}")
    TestDetail update(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateTestRequest request) {
        return tests.update(caller.user(), id, request);
    }

    @PostMapping("/{id}/clone")
    @ResponseStatus(HttpStatus.CREATED)
    TestDetail cloneTest(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.cloneTest(caller.user(), id);
    }

    @PostMapping("/{id}/working-draft")
    @ResponseStatus(HttpStatus.CREATED)
    TestDetail openWorkingDraft(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.openWorkingDraft(caller.user(), id);
    }

    @DeleteMapping("/{id}/working-draft")
    TestDetail discardWorkingDraft(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.discardWorkingDraft(caller.user(), id);
    }

    @PostMapping("/{id}/publish")
    TestDetail publish(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @RequestBody(required = false) PublishTestRequest request) {
        return tests.publish(caller.user(), id, request);
    }

    @PatchMapping("/{id}/status")
    TestSummary updateStatus(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateTestStatusRequest request) {
        return tests.updateStatus(caller.user(), id, request);
    }
}
