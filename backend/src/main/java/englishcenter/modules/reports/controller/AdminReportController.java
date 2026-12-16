package englishcenter.modules.reports.controller;

import java.util.UUID;

import englishcenter.modules.reports.dto.AdminReportDtos.*;
import englishcenter.modules.reports.service.AdminReportService;
import englishcenter.security.authentication.SessionPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/staff")
public class AdminReportController {
    private final AdminReportService reports;

    public AdminReportController(AdminReportService reports) {
        this.reports = reports;
    }

    @GetMapping("/dashboard/overview")
    DashboardOverview dashboard(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(defaultValue = "6m") String period) {
        return reports.dashboard(caller.user(), period);
    }

    @GetMapping("/reports/summary")
    ReportsSummary summary(@AuthenticationPrincipal SessionPrincipal caller,
            @RequestParam(required = false) UUID branchId,
            @RequestParam(defaultValue = "6m") String period) {
        return reports.reportsSummary(caller.user(), branchId, period);
    }
}
