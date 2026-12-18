package englishcenter.modules.vocabulary.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.vocabulary.dto.VocabularyDtos.*;
import englishcenter.modules.vocabulary.service.VocabularyService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/students/me/vocabulary")
public class VocabularyController {
    private final VocabularyService service;

    public VocabularyController(VocabularyService service) {
        this.service = service;
    }

    @GetMapping("/library")
    VocabularyLibraryDto getLibrary(@AuthenticationPrincipal SessionPrincipal caller) {
        return service.getLibrary(caller.user());
    }

    @PostMapping("/courses")
    @ResponseStatus(HttpStatus.CREATED)
    VocabCourseSummaryDto createCourse(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateCourseRequest request) {
        return service.createCourse(caller.user(), request);
    }

    @PatchMapping("/courses/{id}")
    VocabCourseSummaryDto renameCourse(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody RenameRequest request) {
        return service.renameCourse(caller.user(), id, request);
    }

    @DeleteMapping("/courses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteCourse(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id) {
        service.deleteCourse(caller.user(), id);
    }

    @PostMapping("/courses/{courseId}/pots")
    @ResponseStatus(HttpStatus.CREATED)
    VocabPotSummaryDto createPot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID courseId,
            @Valid @RequestBody CreatePotRequest request) {
        return service.createPot(caller.user(), courseId, request);
    }

    @PatchMapping("/pots/{id}")
    VocabPotSummaryDto renamePot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody RenameRequest request) {
        return service.renamePot(caller.user(), id, request);
    }

    @DeleteMapping("/pots/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deletePot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id) {
        service.deletePot(caller.user(), id);
    }

    @GetMapping("/pots/{id}/words")
    List<VocabWordDto> listPotWords(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id) {
        return service.listPotWords(caller.user(), id);
    }

    @PostMapping("/pots/{id}/words")
    @ResponseStatus(HttpStatus.CREATED)
    AppendWordsResponse appendPotWords(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody AppendWordsRequest request) {
        return service.appendPotWords(caller.user(), id, request);
    }

    @PatchMapping("/words/{id}")
    VocabWordDto updateWordSynonyms(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateSynonymsRequest request) {
        return service.updateWordSynonyms(caller.user(), id, request);
    }

    @PostMapping("/pots/{id}/study-rounds")
    ProgressResponse saveStudyRound(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody StudyRoundRequest request) {
        return service.saveStudyRound(caller.user(), id, request);
    }

    @PostMapping("/pots/{id}/speed-reviews")
    ProgressResponse saveSpeedReview(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody SpeedReviewRequest request) {
        return service.saveSpeedReview(caller.user(), id, request);
    }

    @PatchMapping("/pots/{id}/schedule")
    VocabPotSummaryDto reschedulePot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody ReschedulePotRequest request) {
        return service.reschedulePot(caller.user(), id, request);
    }

    @PostMapping("/activity")
    VocabActivityDto recordDailyActivity(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestBody(required = false) RecordActivityRequest request) {
        return service.recordDailyActivity(caller.user(), request);
    }

    @PostMapping("/lookup")
    LookupTermsResponse lookupTerms(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody LookupTermsRequest request) {
        return service.lookupTerms(caller.user(), request);
    }

    @PostMapping("/parse-text")
    ParseTextResponse parseRawText(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody ParseTextRequest request) {
        return service.parseRawText(caller.user(), request);
    }

    @PostMapping("/scan-image")
    ParseTextResponse scanVocabularyImage(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody ScanImageRequest request) {
        return service.scanVocabularyImage(caller.user(), request);
    }
}
