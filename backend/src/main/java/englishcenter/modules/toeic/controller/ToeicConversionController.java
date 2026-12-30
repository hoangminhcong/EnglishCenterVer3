package englishcenter.modules.toeic.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.toeic.dto.ToeicAuthoringDtos.*;
import englishcenter.modules.toeic.service.ToeicConversionService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Anh Đoàn] Phase 11 · Cấu hình bảng quy đổi điểm TOEIC 0–100 câu đúng (API #74–78).
@RestController
@RequestMapping("/staff/config/toeic/conversions")
public class ToeicConversionController {
    private final ToeicConversionService conversions;

    public ToeicConversionController(ToeicConversionService conversions) {
        this.conversions = conversions;
    }

    // [#74 | Anh Đoàn] Xem danh sách và chi tiết các bảng quy đổi điểm TOEIC Listening & Reading.
    @GetMapping
    List<ConversionTable> list(@AuthenticationPrincipal SessionPrincipal caller) {
        return conversions.list(caller.user());
    }

    // [#75 | Anh Đoàn] Tạo bảng quy đổi điểm TOEIC mới (101 dòng 0–100 câu đúng).
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ConversionTable create(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody UpsertConversionRequest request) {
        return conversions.create(caller.user(), request);
    }

    // [#76 | Anh Đoàn] Cập nhật tên, ngày hiệu lực và các mức điểm quy đổi.
    @PutMapping("/{id}")
    ConversionTable update(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody UpsertConversionRequest request) {
        return conversions.update(caller.user(), id, request);
    }

    // [#77 | Anh Đoàn] Xóa bảng quy đổi điểm không ở trạng thái đang áp dụng.
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        conversions.delete(caller.user(), id);
    }

    // [#78 | Anh Đoàn] Kích hoạt bảng quy đổi chính thức (lưu trữ bảng active cũ).
    @PostMapping("/{id}/activate")
    ConversionTable activate(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id) {
        return conversions.activate(caller.user(), id);
    }
}
