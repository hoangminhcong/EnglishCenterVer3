package englishcenter.modules.training.controller;

import java.time.LocalDate;
import java.util.UUID;

import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.service.AcademicService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Công] Phase 07 / 09 · Portal Giảng viên: dashboard, lớp phụ trách, kế hoạch dạy, lịch dạy và nộp đơn nhận lớp (API #121–125).
@RestController
@RequestMapping("/staff/teacher")
public class TeacherScheduleController {
    private final AcademicService academic;

    public TeacherScheduleController(AcademicService academic) {
        this.academic = academic;
    }

    // [#121 | Công] Xem tổng quan buổi dạy hôm nay và danh sách lớp đang phụ trách của Giảng viên.
    @GetMapping("/dashboard")
    TeacherDashboard dashboard(@AuthenticationPrincipal SessionPrincipal caller,
                               @RequestParam(required = false) LocalDate today) {
        return academic.dashboard(caller.user(), today);
    }

    // [#122 | Công] Lấy danh sách các lớp được phân công cho Giảng viên hiện tại.
    @GetMapping("/classes")
    TeacherItems<CenterClass> assigned(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) TeachingStatus teachingStatus, @RequestParam(required = false) String q) {
        return academic.assigned(caller.user(), teachingStatus, q);
    }

    // [#125 | Công] Xem kế hoạch giảng dạy và nội dung chi tiết từng buổi của lớp.
    @GetMapping("/teaching-plans")
    TeacherItems<TeacherSession> plans(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam UUID classId,
            @RequestParam(required = false) TeachingStatus teachingStatus,
            @RequestParam(defaultValue = "false") boolean todayOnly, @RequestParam(required = false) String q) {
        return academic.plans(caller.user(), classId, teachingStatus, todayOnly, q);
    }

    // [#123 | Công] Xem lịch dạy theo tháng (MINE) hoặc lớp đang mở chưa có giảng viên kèm kiểm tra trùng lịch (OPEN).
    @GetMapping("/schedule")
    TeacherSchedule schedule(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(defaultValue = "MINE") ScheduleTab tab,
            @RequestParam(required = false) @Min(1) @Max(12) Integer month,
            @RequestParam(required = false) @Min(1) @Max(9999) Integer year) {
        return academic.schedule(caller.user(), tab, month, year);
    }

    // [#124 | Công] Giảng viên nộp đơn đăng ký nhận dạy lớp đang mở (kiểm tra trùng lịch).
    @PostMapping("/teaching-requests")
    @ResponseStatus(HttpStatus.CREATED)
    Application apply(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody TeachingRequest request) {
        return academic.apply(caller.user(), request);
    }
}
