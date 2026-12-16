package englishcenter.modules.toeic.controller;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import englishcenter.common.response.MessageResponse;
import englishcenter.modules.toeic.dto.ToeicExamDtos.*;
import englishcenter.modules.toeic.service.ToeicExamService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/public")
public class ToeicExamController {
    private final ToeicExamService exam;

    public ToeicExamController(ToeicExamService exam) {
        this.exam = exam;
    }

    @GetMapping("/tests")
    List<PublicTestCatalogItem> listPublished(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) String collectionGroup,
            @RequestParam(required = false) String q) {
        return exam.listPublished(caller.user(), collectionGroup, q);
    }

    @GetMapping("/tests/id/{id}")
    PublicTestDetail getById(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @RequestParam(required = false) UUID versionId) {
        return exam.getById(caller.user(), id, versionId);
    }

    @GetMapping("/tests/{slug}")
    PublicTestDetail getBySlug(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable String slug) {
        return exam.getBySlug(caller.user(), slug);
    }

    @GetMapping("/test-attempts/in-progress")
    InProgressAttemptResponse inProgress(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String testSlug) {
        return exam.getInProgressBySlug(caller.user(), testSlug);
    }

    @PostMapping("/test-attempts/start")
    @ResponseStatus(HttpStatus.CREATED)
    TestAttemptDto start(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody StartAttemptRequest request) {
        return exam.startAttempt(caller.user(), request);
    }

    @GetMapping("/test-attempts/{id}")
    TestAttemptDto getAttempt(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.getAttempt(caller.user(), id);
    }

    @PatchMapping("/test-attempts/{id}/progress")
    TestAttemptDto saveProgress(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody SaveAttemptProgressRequest request) {
        return exam.saveProgress(caller.user(), id, request);
    }

    @PostMapping("/test-attempts/{id}/submit")
    TestAttemptResultDto submit(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @RequestBody(required = false) SubmitAttemptRequest request) {
        return exam.submitAttempt(caller.user(), id, request);
    }

    @PostMapping("/test-attempts/{id}/discard")
    MessageResponse discard(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.discardAttempt(caller.user(), id);
    }

    @GetMapping("/test-attempts/{id}/result")
    TestAttemptResultDto getResult(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.getResult(caller.user(), id);
    }

    @GetMapping("/test-history")
    List<TestHistoryRecordDto> listHistory(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) String testSlug,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @RequestParam(required = false) HistorySortOrder sortOrder) {
        return exam.listHistory(caller.user(), testSlug, status, fromDate, toDate, sortOrder);
    }

    @GetMapping("/test-history/{id}")
    TestHistoryDetailDto historyDetail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.getHistoryDetail(caller.user(), id);
    }
}
