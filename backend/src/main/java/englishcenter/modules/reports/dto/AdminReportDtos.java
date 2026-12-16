package englishcenter.modules.reports.dto;

import java.util.List;
import java.util.UUID;

public final class AdminReportDtos {
    private AdminReportDtos() {}

    public record ChartPoint(String label, double value, String formattedValue, String color) {
        public static ChartPoint count(String label, double value) {
            return new ChartPoint(label, value, null, null);
        }

        public static ChartPoint formatted(String label, double value, String formattedValue) {
            return new ChartPoint(label, value, formattedValue, null);
        }

        public static ChartPoint colored(String label, double value, String color) {
            return new ChartPoint(label, value, null, color);
        }
    }

    public record KpiItem(String id, String label, double value, String suffix, boolean formatCurrency,
            String accentColor, String subLabel, String targetPath, String requiredPermission) {}

    public record ClassStatusItem(String status, String statusLabel, int count, String tone) {}

    public record DashboardOverview(String period, List<KpiItem> kpis, List<ChartPoint> monthlyEnrollments6M,
            List<ChartPoint> monthlyRevenueMln6M, List<ChartPoint> studentsByCourse,
            List<ClassStatusItem> classStatusBreakdown) {}

    public record BranchAttendanceItem(String label, double value, String formattedValue, int markedCount) {}

    public record TopTestRow(UUID id, String code, String title, int attempts, int totalQuestions,
            int versionNumber, String status) {}

    public record ReportsSummary(String period, List<ChartPoint> enrollmentTrend6M,
            List<ChartPoint> revenueByMonth6M, long netRevenueVnd,
            List<BranchAttendanceItem> attendanceByBranch,
            List<ChartPoint> testOnlineAttemptsByCollection, List<TopTestRow> topTestsTable) {}
}
