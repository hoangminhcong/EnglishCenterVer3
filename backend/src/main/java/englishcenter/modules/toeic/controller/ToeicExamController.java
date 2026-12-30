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

// [Phụ trách: Anh Đoàn] Phase 12 · Phòng thi TOEIC trực tuyến, lưu tiến độ, chấm điểm và lịch sử thi (API #21–32).
@RestController
@RequestMapping("/public")
public class ToeicExamController {
    private final ToeicExamService exam;

    public ToeicExamController(ToeicExamService exam) {
        this.exam = exam;
    }

    // [#21 | Anh Đoàn] Lấy danh sách các đề thi TOEIC Online đã xuất bản.
    @GetMapping("/tests")
    List<PublicTestCatalogItem> listPublished(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) String collectionGroup,
            @RequestParam(required = false) String q) {
        return exam.listPublished(caller.user(), collectionGroup, q);
    }

    // [#23 | Anh Đoàn] Lấy chi tiết phiên bản đề thi theo ID (tải lại đề đang thi hoặc xem lại lịch sử).
    @GetMapping("/tests/id/{id}")
    PublicTestDetail getById(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @RequestParam(required = false) UUID versionId) {
        return exam.getById(caller.user(), id, versionId);
    }

    // [#22 | Anh Đoàn] Xem thông tin cấu trúc đề thi TOEIC theo slug (không lộ đáp án).
    @GetMapping("/tests/{slug}")
    PublicTestDetail getBySlug(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable String slug) {
        return exam.getBySlug(caller.user(), slug);
    }

    // [#24 | Anh Đoàn] Kiểm tra lượt thi đang làm dở theo testSlug.
    @GetMapping("/test-attempts/in-progress")
    InProgressAttemptResponse inProgress(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam String testSlug) {
        return exam.getInProgressBySlug(caller.user(), testSlug);
    }

    // [#25 | Anh Đoàn] Khởi tạo lượt thi TOEIC mới (Full Test hoặc chọn Part & thời lượng).
    @PostMapping("/test-attempts/start")
    @ResponseStatus(HttpStatus.CREATED)
    TestAttemptDto start(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody StartAttemptRequest request) {
        return exam.startAttempt(caller.user(), request);
    }

    // [#26 | Anh Đoàn] Lấy trạng thái, đáp án đã chọn, câu gắn cờ và trạng thái audio của lượt thi.
    @GetMapping("/test-attempts/{id}")
    TestAttemptDto getAttempt(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.getAttempt(caller.user(), id);
    }

    // [#27 | Anh Đoàn] Lưu tiến độ đáp án, cờ xem lại, trạng thái audio và tạm dừng đồng hồ.
    @PatchMapping("/test-attempts/{id}/progress")
    TestAttemptDto saveProgress(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody SaveAttemptProgressRequest request) {
        return exam.saveProgress(caller.user(), id, request);
    }

    // [#28 | Anh Đoàn] Nộp bài thi TOEIC và chấm điểm, quy đổi điểm trên server.
    @PostMapping("/test-attempts/{id}/submit")
    TestAttemptResultDto submit(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @RequestBody(required = false) SubmitAttemptRequest request) {
        return exam.submitAttempt(caller.user(), id, request);
    }

    // [#29 | Anh Đoàn] Hủy bỏ lượt thi đang làm dở.
    @PostMapping("/test-attempts/{id}/discard")
    MessageResponse discard(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.discardAttempt(caller.user(), id);
    }

    // [#30 | Anh Đoàn] Xem kết quả chi tiết sau khi nộp bài thi TOEIC.
    @GetMapping("/test-attempts/{id}/result")
    TestAttemptResultDto getResult(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.getResult(caller.user(), id);
    }

    // [#31 | Anh Đoàn] Xem danh sách lịch sử các lượt thi TOEIC của học viên.
    @GetMapping("/test-history")
    List<TestHistoryRecordDto> listHistory(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) String testSlug,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @RequestParam(required = false) HistorySortOrder sortOrder) {
        return exam.listHistory(caller.user(), testSlug, status, fromDate, toDate, sortOrder);
    }

    // [#32 | Anh Đoàn] Xem chi tiết đáp án, lời giải và bài làm của 1 lượt thi trong lịch sử.
    @GetMapping("/test-history/{id}")
    TestHistoryDetailDto historyDetail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return exam.getHistoryDetail(caller.user(), id);
    }
}
