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

// [Phụ trách: Công] Phase 08 · Giáo vụ quản lý học viên, hàng đợi xếp lớp, cam kết, bảo lưu và chuyển lớp (API #114–120).
@Validated
@RestController
@RequestMapping("/staff/academic")
public class PlacementController {
    private final PlacementService placement;

    public PlacementController(PlacementService placement) {
        this.placement = placement;
    }

    // [#114 | Công] Tra cứu danh sách học viên theo trạng thái (ASSIGNED/STUDYING/ON_HOLD/STOPPED).
    @GetMapping("/students")
    StudentPage students(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @ModelAttribute StudentFilter filter, @Valid @ModelAttribute PageQuery page) {
        return placement.students(caller.user(), filter, page);
    }

    // [#115 | Công] Xem hàng đợi xếp lớp (NEW/CONTINUE/RETAKE/RETURN/HOLD) và yêu cầu bảo lưu chờ duyệt.
    @GetMapping("/placement-queue")
    QueuePage queue(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @ModelAttribute QueueFilter filter, @Valid @ModelAttribute PageQuery page) {
        return placement.queue(caller.user(), filter, page);
    }

    // [#116 | Công] Cập nhật trạng thái cam kết đầu ra (VALID/LOST, có kiểm tra version).
    @PatchMapping("/placement-queue/{queueId}/commitment")
    QueueItem updateCommitment(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID queueId,
            @Valid @RequestBody UpdateCommitmentRequest input) {
        return placement.updateCommitment(caller.user(), queueId, input);
    }

    // [#117 | Công] Duyệt yêu cầu bảo lưu (APPROVE_HOLD) và đồng bộ trạng thái lớp.
    @PostMapping("/student-requests/{id}/status")
    HoldResult resolveHold(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
            @Valid @RequestBody ResolveHoldRequest input) {
        return placement.resolveHold(caller.user(), id, input);
    }

    // [#118 | Công] Xem trước thông tin xếp lớp / chuyển lớp kèm tính phí học lại nếu mất cam kết.
    @PostMapping("/placement-preview")
    PlacementPreview preview(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody PlacementPreviewRequest input) {
        return placement.preview(caller.user(), input);
    }

    // [#119 | Công] Xác nhận xếp lớp từ hàng đợi (hỗ trợ Idempotency-Key, khóa dòng kiểm tra sĩ số).
    @PostMapping("/placement-confirm")
    @ResponseStatus(HttpStatus.CREATED)
    StudentEnrollment confirm(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestHeader(value = "Idempotency-Key", required = false) @Size(min = 8, max = 120) String key,
            @Valid @RequestBody PlacementConfirmRequest input) {
        return placement.confirmPlacement(caller.user(), input, key);
    }

    // [#120 | Công] Xếp lại/chuyển lớp trước ngày khai giảng và ghi lịch sử class_transfer_history.
    @PostMapping("/class-transfers")
    StudentEnrollment transfer(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody ClassTransferRequest input) {
        return placement.transfer(caller.user(), input);
    }
}
