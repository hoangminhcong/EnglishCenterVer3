package englishcenter.modules.student.controller;

import java.util.UUID;

import englishcenter.modules.student.dto.PortalDtos.*;
import englishcenter.modules.student.service.StudentPortalService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Công] Phase 10 · Cổng học viên (Student Portal): tổng quan lớp, nộp BTVN và gửi yêu cầu học vụ (API #33–35).
@RestController
public class StudentPortalController {
    private final StudentPortalService portal;

    public StudentPortalController(StudentPortalService portal) {
        this.portal = portal;
    }

    // [#33 | Công] Tổng quan cổng học viên (trạng thái ghi danh, lớp hiện tại, lịch, điểm danh, BTVN, điểm).
    @GetMapping("/students/me/portal-overview")
    Overview overview(@AuthenticationPrincipal SessionPrincipal caller) {
        return portal.overview(caller.user());
    }

    // [#34 | Công] Học viên nộp mới/sửa bài tập về nhà hoặc điền điểm luyện tập LC/RC.
    @PostMapping("/assignments/{id}/submissions")
    Submission submitAssignment(@AuthenticationPrincipal SessionPrincipal caller,
            @PathVariable UUID id,
            @Valid @RequestBody SubmitAssignmentRequest request) {
        return portal.submitAssignment(caller.user(), id, request);
    }

    // [#35 | Công] Học viên gửi nguyện vọng sau Final Test (REPEAT/HOLD/RETURN/CONTINUE) tới Giáo vụ.
    @PostMapping("/support-requests")
    @ResponseStatus(HttpStatus.CREATED)
    AcademicRequest createAcademicRequest(@AuthenticationPrincipal SessionPrincipal caller,
            @Valid @RequestBody CreateAcademicRequest request) {
        return portal.createAcademicRequest(caller.user(), request);
    }
}
