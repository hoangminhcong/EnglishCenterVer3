package englishcenter.modules.reports.controller;

import java.util.UUID;

import englishcenter.modules.reports.dto.AdminReportDtos.*;
import englishcenter.modules.reports.service.AdminReportService;
import englishcenter.security.authentication.SessionPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Anh Đoàn] Phase 12 · Dashboard tổng quan và báo cáo thống kê Admin (API #92–93).
@RestController
@RequestMapping("/staff")
public class AdminReportController {
    private final AdminReportService reports;

    public AdminReportController(AdminReportService reports) {
        this.reports = reports;
    }

    // [#92 | Anh Đoàn] Xem bảng điều khiển tổng quan toàn trung tâm theo kỳ (3m/6m).
    @GetMapping("/dashboard/overview")
    DashboardOverview dashboard(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(defaultValue = "6m") String period) {
        return reports.dashboard(caller.user(), period);
    }

    // [#93 | Anh Đoàn] Xem báo cáo thống kê tổng hợp theo cơ sở và kỳ (tuyển sinh, đào tạo, chuyên cần, TOEIC).
    @GetMapping("/reports/summary")
    ReportsSummary summary(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) UUID branchId,
            @RequestParam(defaultValue = "6m") String period) {
        return reports.reportsSummary(caller.user(), branchId, period);
    }
}
