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

// [Phụ trách: Anh Đoàn] Phase 11 · Soạn thảo, quản lý phiên bản và xuất bản ngân hàng đề thi TOEIC (API #79–87).
@RestController
@RequestMapping("/staff/learning/tests")
public class ToeicAuthoringController {
    private final ToeicAuthoringService tests;

    public ToeicAuthoringController(ToeicAuthoringService tests) {
        this.tests = tests;
    }

    // [#79 | Anh Đoàn] Xem danh sách đề thi TOEIC trong kho biên tập (lọc trạng thái, bộ sưu tập, từ khóa).
    @GetMapping
    List<TestSummary> list(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) TestStatus status,
            @RequestParam(required = false) String collectionGroup,
            @RequestParam(required = false) String q) {
        return tests.list(caller.user(), status, collectionGroup, q);
    }

    // [#80 | Anh Đoàn] Xem chi tiết cấu trúc 7 Part, nhóm câu hỏi, đáp án và phiên bản của đề thi.
    @GetMapping("/{id}")
    TestDetail detail(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.detail(caller.user(), id);
    }

    // [#81 | Anh Đoàn] Khởi tạo bản nháp đề thi TOEIC L&R mới (7 Part).
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    TestDetail createDraft(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateDraftTestRequest request) {
        return tests.createDraft(caller.user(), request);
    }

    // [#82 | Anh Đoàn] Lưu nội dung biên tập đề thi (có kiểm tra version).
    @PutMapping("/{id}")
    TestDetail update(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateTestRequest request) {
        return tests.update(caller.user(), id, request);
    }

    // [#83 | Anh Đoàn] Nhân bản một đề thi có sẵn thành bản nháp độc lập mới.
    @PostMapping("/{id}/clone")
    @ResponseStatus(HttpStatus.CREATED)
    TestDetail cloneTest(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.cloneTest(caller.user(), id);
    }

    // [#84 | Anh Đoàn] Mở bản nháp chỉnh sửa từ đề đã xuất bản mà không ảnh hưởng người đang thi.
    @PostMapping("/{id}/working-draft")
    @ResponseStatus(HttpStatus.CREATED)
    TestDetail openWorkingDraft(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.openWorkingDraft(caller.user(), id);
    }

    // [#85 | Anh Đoàn] Hủy bỏ bản nháp chỉnh sửa đang mở của đề thi.
    @DeleteMapping("/{id}/working-draft")
    TestDetail discardWorkingDraft(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return tests.discardWorkingDraft(caller.user(), id);
    }

    // [#86 | Anh Đoàn] Kiểm định và xuất bản phiên bản đề thi bất biến lên hệ thống thi online.
    @PostMapping("/{id}/publish")
    TestDetail publish(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @RequestBody(required = false) PublishTestRequest request) {
        return tests.publish(caller.user(), id, request);
    }

    // [#87 | Anh Đoàn] Chuyển trạng thái xuất bản / tạm ẩn / lưu trữ của đề thi.
    @PatchMapping("/{id}/status")
    TestSummary updateStatus(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateTestStatusRequest request) {
        return tests.updateStatus(caller.user(), id, request);
    }
}
