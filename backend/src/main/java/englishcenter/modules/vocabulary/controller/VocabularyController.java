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

// [Phụ trách: Anh Đoàn] Phase 13 · Vườn Từ — Học và ôn tập từ vựng cá nhân của học viên (API #36–49 & helper AI).
@RestController
@RequestMapping("/students/me/vocabulary")
public class VocabularyController {
    private final VocabularyService service;

    public VocabularyController(VocabularyService service) {
        this.service = service;
    }

    // [#36 | Anh Đoàn] Lấy toàn bộ thư viện Vườn Từ (vườn, chậu, lịch ôn, chuỗi ngày học).
    @GetMapping("/library")
    VocabularyLibraryDto getLibrary(@AuthenticationPrincipal SessionPrincipal caller) {
        return service.getLibrary(caller.user());
    }

    // [#37 | Anh Đoàn] Tạo vườn từ vựng mới.
    @PostMapping("/courses")
    @ResponseStatus(HttpStatus.CREATED)
    VocabCourseSummaryDto createCourse(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateCourseRequest request) {
        return service.createCourse(caller.user(), request);
    }

    // [#38 | Anh Đoàn] Đổi tên vườn từ vựng.
    @PatchMapping("/courses/{id}")
    VocabCourseSummaryDto renameCourse(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody RenameRequest request) {
        return service.renameCourse(caller.user(), id, request);
    }

    // [#39 | Anh Đoàn] Xóa vườn từ vựng cùng toàn bộ chậu bên trong.
    @DeleteMapping("/courses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteCourse(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id) {
        service.deleteCourse(caller.user(), id);
    }

    // [#40 | Anh Đoàn] Tạo chậu từ vựng mới kèm danh sách từ ban đầu.
    @PostMapping("/courses/{courseId}/pots")
    @ResponseStatus(HttpStatus.CREATED)
    VocabPotSummaryDto createPot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID courseId,
            @Valid @RequestBody CreatePotRequest request) {
        return service.createPot(caller.user(), courseId, request);
    }

    // [#41 | Anh Đoàn] Đổi tên chậu từ vựng.
    @PatchMapping("/pots/{id}")
    VocabPotSummaryDto renamePot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody RenameRequest request) {
        return service.renamePot(caller.user(), id, request);
    }

    // [#42 | Anh Đoàn] Xóa chậu từ vựng cùng các từ bên trong.
    @DeleteMapping("/pots/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deletePot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id) {
        service.deletePot(caller.user(), id);
    }

    // [#43 | Anh Đoàn] Lấy danh sách chi tiết từ vựng trong chậu.
    @GetMapping("/pots/{id}/words")
    List<VocabWordDto> listPotWords(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id) {
        return service.listPotWords(caller.user(), id);
    }

    // [#44 | Anh Đoàn] Thêm từ vựng mới vào chậu (lọc trùng, tối đa 500 từ/chậu).
    @PostMapping("/pots/{id}/words")
    @ResponseStatus(HttpStatus.CREATED)
    AppendWordsResponse appendPotWords(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody AppendWordsRequest request) {
        return service.appendPotWords(caller.user(), id, request);
    }

    // [#45 | Anh Đoàn] Sửa danh sách từ đồng nghĩa (synonyms) của 1 từ vựng.
    @PatchMapping("/words/{id}")
    VocabWordDto updateWordSynonyms(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateSynonymsRequest request) {
        return service.updateWordSynonyms(caller.user(), id, request);
    }

    // [#46 | Anh Đoàn] Lưu kết quả vòng học (Vòng 1/2), nâng level từ và cập nhật streak.
    @PostMapping("/pots/{id}/study-rounds")
    ProgressResponse saveStudyRound(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody StudyRoundRequest request) {
        return service.saveStudyRound(caller.user(), id, request);
    }

    // [#47 | Anh Đoàn] Lưu kết quả Speed Review, tính hạn ôn nextWitherAt và streak.
    @PostMapping("/pots/{id}/speed-reviews")
    ProgressResponse saveSpeedReview(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody SpeedReviewRequest request) {
        return service.saveSpeedReview(caller.user(), id, request);
    }

    // [#48 | Anh Đoàn] Đổi lịch ôn (nextWitherAt) cho chậu từ đã nở hoa.
    @PatchMapping("/pots/{id}/schedule")
    VocabPotSummaryDto reschedulePot(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody ReschedulePotRequest request) {
        return service.reschedulePot(caller.user(), id, request);
    }

    // [#49 | Anh Đoàn] Ghi nhận hoạt động học trong ngày (giờ VN) để duy trì chuỗi ngày học.
    @PostMapping("/activity")
    VocabActivityDto recordDailyActivity(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestBody(required = false) RecordActivityRequest request) {
        return service.recordDailyActivity(caller.user(), request);
    }

    // [Helper nội bộ | Anh Đoàn] Tra cứu tự động IPA và từ loại (POS) cho danh sách từ.
    @PostMapping("/lookup")
    LookupTermsResponse lookupTerms(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody LookupTermsRequest request) {
        return service.lookupTerms(caller.user(), request);
    }

    // [Helper nội bộ | Anh Đoàn] Tách danh sách từ vựng từ văn bản dán tự do/OCR.
    @PostMapping("/parse-text")
    ParseTextResponse parseRawText(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody ParseTextRequest request) {
        return service.parseRawText(caller.user(), request);
    }

    // [Helper nội bộ | Anh Đoàn] Quét ảnh trích xuất danh sách từ vựng.
    @PostMapping("/scan-image")
    ParseTextResponse scanVocabularyImage(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody ScanImageRequest request) {
        return service.scanVocabularyImage(caller.user(), request);
    }
}
