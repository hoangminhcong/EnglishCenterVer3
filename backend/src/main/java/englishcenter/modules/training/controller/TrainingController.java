package englishcenter.modules.training.controller;

import java.util.List;

import englishcenter.modules.training.dto.TrainingDtos.*;
import englishcenter.modules.training.service.TrainingService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Anh Đoàn] Phase 07 · Giám sát đào tạo Admin (#89–90) và danh sách lớp đang mở cho Admin/Sale (#91).
@RestController
@RequestMapping("/staff/training")
public class TrainingController {
    private final TrainingService training;

    public TrainingController(TrainingService training) {
        this.training = training;
    }

    // [#89 | Anh Đoàn] Admin giám sát thực tế các lớp đang đào tạo (sĩ số, tiến độ, trạng thái).
    @GetMapping("/classes")
    List<CenterClass> supervision(@AuthenticationPrincipal SessionPrincipal caller,
                                  @ModelAttribute SupervisionFilter filter) {
        return training.supervision(caller.user(), filter);
    }

    // [#90 | Anh Đoàn] Admin xem danh sách lịch khai giảng công khai đang mở tuyển sinh.
    @GetMapping("/public-schedules")
    List<PublicSchedule> publicSchedules(@AuthenticationPrincipal SessionPrincipal caller) {
        return training.publicSchedules(caller.user());
    }

    // [#91 | Anh Đoàn · dùng chung cho Sale (Công)] Lấy danh sách lớp đang mở kèm sĩ số/chỗ trống.
    @GetMapping("/center-classes")
    List<CenterClass> classes(@AuthenticationPrincipal SessionPrincipal caller, @Valid @ModelAttribute ClassFilter filter) {
        return training.classes(caller.user(), filter);
    }
}
