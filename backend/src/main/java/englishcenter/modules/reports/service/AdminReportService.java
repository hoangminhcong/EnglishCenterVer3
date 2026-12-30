package englishcenter.modules.reports.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.iam.dto.AuthUserSession;
import englishcenter.modules.reports.dto.AdminReportDtos.*;
import englishcenter.modules.reports.repository.AdminReportRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static org.springframework.http.HttpStatus.FORBIDDEN;

// [Phụ trách: Anh Đoàn] Phase 12 · Tổng hợp số liệu Dashboard và Báo cáo thống kê toàn trung tâm cho Admin (API #92–93).
@Service
@Transactional(readOnly = true)
public class AdminReportService {
    private static final List<String> COURSE_COLORS = List.of(
            "#75BDEB", "#2878B8", "#F26522", "#1F7A4C", "#0284C7", "#D97706");
    private static final List<String> COLLECTION_COLORS = List.of(
            "#2878B8", "#75BDEB", "#F26522", "#1F7A4C", "#0284C7");

    private final AdminReportRepository repo;
    private final Clock clock;

    public AdminReportService(AdminReportRepository repo, Clock clock) {
        this.repo = repo;
        this.clock = clock;
    }

    // [#92 | Anh Đoàn] Tổng hợp KPI, biểu đồ ghi danh/doanh thu 6 tháng, phân bổ học viên theo khóa và trạng thái lớp cho Dashboard Admin.
    public DashboardOverview dashboard(AuthUserSession user, String rawPeriod) {
        requireAdmin(user, "dashboard.view");
        String period = "3m".equals(rawPeriod) ? "3m" : "6m";
        YearMonth currentYm = YearMonth.from(LocalDate.now(clock));
        List<YearMonth> months6M = recentMonths(currentYm, 6);
        Set<String> activePeriodYms = new HashSet<>();
        int periodCount = "3m".equals(period) ? 3 : 6;
        for (int i = months6M.size() - periodCount; i < months6M.size(); i++) {
            activePeriodYms.add(months6M.get(i).toString());
        }

        var students = repo.studentCounts();
        var staff = repo.staffCounts();
        var courses = repo.courseCounts();
        var classes = repo.classCounts();
        var tests = repo.testCounts();
        Map<String, AdminReportRepository.MonthlyEnrollmentStat> byMonth = new HashMap<>();
        for (var stat : repo.monthlyEnrollments(months6M.getFirst().atDay(1), null)) {
            byMonth.put(stat.ym(), stat);
        }

        int enrollmentsInPeriod = 0;
        long revenueInPeriodVnd = 0L;
        List<ChartPoint> monthlyEnrollments = new ArrayList<>(6);
        List<ChartPoint> monthlyRevenueMln = new ArrayList<>(6);
        for (YearMonth ym : months6M) {
            String key = ym.toString();
            String label = "T%02d".formatted(ym.getMonthValue());
            var stat = byMonth.get(key);
            int count = stat == null ? 0 : stat.count();
            long revVnd = stat == null ? 0L : stat.revenueVnd();
            if (activePeriodYms.contains(key)) {
                enrollmentsInPeriod += count;
                revenueInPeriodVnd += revVnd;
            }
            monthlyEnrollments.add(ChartPoint.count(label, count));
            double mln = Math.round((revVnd / 1_000_000.0) * 10.0) / 10.0;
            monthlyRevenueMln.add(ChartPoint.formatted(label, mln, mln + "tr"));
        }

        var courseStats = repo.studentsByCourse();
        List<ChartPoint> studentsByCourse = new ArrayList<>(courseStats.size());
        for (int i = 0; i < courseStats.size(); i++) {
            var item = courseStats.get(i);
            studentsByCourse.add(ChartPoint.colored(item.courseCode(), item.enrolledCount(),
                    COURSE_COLORS.get(i % COURSE_COLORS.size())));
        }

        int activeNonTeacher = Math.max(0, staff.activeStaff() - staff.activeTeachers());
        int totalNonTeacher = Math.max(0, staff.totalStaff() - staff.totalTeachers());
        String periodText = "3m".equals(period) ? "3 tháng" : "6 tháng";

        List<KpiItem> kpis = List.of(
                new KpiItem("kpi-students", "Hồ sơ học viên hệ thống", students.total(), " HV", false, "sky",
                        students.studying() + " đang học • " + students.waiting() + " chờ xếp lớp",
                        "/training", "training.view"),
                new KpiItem("kpi-teachers", "Giảng viên TOEIC", staff.activeTeachers(),
                        "/" + staff.totalTeachers(), false, "sky",
                        "Tài khoản Giảng viên đang hoạt động (ACTIVE)", "/accounts", "accounts.view"),
                new KpiItem("kpi-staff", "Nhân sự vận hành", activeNonTeacher, "/" + totalNonTeacher, false, "sky",
                        "Admin, Sale, Giáo vụ và Kế toán đang hoạt động", "/accounts", "accounts.view"),
                new KpiItem("kpi-courses", "Khóa học niêm yết", courses.active(), "/" + courses.total(), false, "sky",
                        "Đang mở tuyển sinh trên Website", "/courses", "courses.view"),
                new KpiItem("kpi-classes", "Lớp đào tạo toàn trung tâm", classes.nonCancelled(), " lớp", false,
                        "indigo", classes.ongoing() + " đang học • " + classes.openOrUpcoming() + " đang tuyển / sắp mở",
                        "/training", "training.view"),
                new KpiItem("kpi-enrollment", "Ghi danh (" + periodText + ")", enrollmentsInPeriod, " lượt", false,
                        "indigo", "Học viên được ghi danh trong kỳ", "/reports?tab=admissions", "reports.view"),
                new KpiItem("kpi-revenue", "Doanh thu ghi danh (" + periodText + ")", revenueInPeriodVnd, null, true,
                        "emerald", "Tổng học phí đã chốt sau ưu đãi từ ghi danh trong kỳ", "/reports?tab=finance",
                        "reports.view"),
                new KpiItem("kpi-tests", "Đề thi TOEIC Online", tests.published(), "/" + tests.total(), false,
                        "amber", tests.totalAttempts() + " lượt làm bài tích lũy", "/learning/tests", "tests.view"));

        List<ClassStatusItem> classBreakdown = List.of(
                new ClassStatusItem("ongoing", "Đang giảng dạy", classes.ongoing(), "success"),
                new ClassStatusItem("upcoming", "Đang tuyển sinh / Sắp mở", classes.openOrUpcoming(), "info"),
                new ClassStatusItem("completed", "Đã hoàn thành khóa", classes.completed(), "neutral"));

        return new DashboardOverview(period, kpis, monthlyEnrollments, monthlyRevenueMln, studentsByCourse,
                classBreakdown);
    }

    // [#93 | Anh Đoàn] Tổng hợp báo cáo tuyển sinh, doanh thu ghi danh, tỷ lệ chuyên cần theo cơ sở và xếp hạng đề thi TOEIC theo kỳ/cơ sở.
    public ReportsSummary reportsSummary(AuthUserSession user, UUID branchId, String rawPeriod) {
        requireAdmin(user, "reports.view");
        String period = "3m".equals(rawPeriod) ? "3m" : "6m";
        int monthCount = "3m".equals(period) ? 3 : 6;
        YearMonth currentYm = YearMonth.from(LocalDate.now(clock));
        List<YearMonth> months = recentMonths(currentYm, monthCount);

        Map<String, AdminReportRepository.MonthlyEnrollmentStat> byMonth = new HashMap<>();
        for (var stat : repo.monthlyEnrollments(months.getFirst().atDay(1), branchId)) {
            byMonth.put(stat.ym(), stat);
        }

        List<ChartPoint> enrollmentTrend = new ArrayList<>(monthCount);
        List<ChartPoint> revenueByMonth = new ArrayList<>(monthCount);
        long netRevenueVnd = 0L;
        for (YearMonth ym : months) {
            String key = ym.toString();
            String label = "T%02d".formatted(ym.getMonthValue());
            var stat = byMonth.get(key);
            int count = stat == null ? 0 : stat.count();
            long revVnd = stat == null ? 0L : stat.revenueVnd();
            netRevenueVnd += revVnd;
            enrollmentTrend.add(ChartPoint.count(label, count));
            double mln = Math.round((revVnd / 1_000_000.0) * 10.0) / 10.0;
            revenueByMonth.add(ChartPoint.formatted(label, mln, mln + "tr"));
        }

        List<BranchAttendanceItem> attendanceByBranch = repo.attendanceByBranch(branchId).stream().map(row -> {
            int rate = row.markedCount() > 0
                    ? (int) Math.round((row.presentOrLateCount() * 100.0) / row.markedCount())
                    : 0;
            String formatted = row.markedCount() > 0 ? rate + "%" : "Chưa điểm danh";
            return new BranchAttendanceItem(row.label(), rate, formatted, row.markedCount());
        }).toList();

        var collections = repo.attemptsByCollection();
        List<ChartPoint> attemptsByCollection = new ArrayList<>(collections.size());
        for (int i = 0; i < collections.size(); i++) {
            var item = collections.get(i);
            attemptsByCollection.add(ChartPoint.colored(item.collectionGroup(), item.attempts(),
                    COLLECTION_COLORS.get(i % COLLECTION_COLORS.size())));
        }

        return new ReportsSummary(period, enrollmentTrend, revenueByMonth, netRevenueVnd,
                attendanceByBranch, attemptsByCollection, repo.topTests());
    }

    private static List<YearMonth> recentMonths(YearMonth endMonth, int count) {
        List<YearMonth> list = new ArrayList<>(count);
        for (int offset = count - 1; offset >= 0; offset--) {
            list.add(endMonth.minusMonths(offset));
        }
        return list;
    }

    private static void requireAdmin(AuthUserSession user, String permission) {
        if (!"STAFF".equals(user.portalType()) || !"ADMIN".equals(user.role()) || !"ALL".equals(user.scopeType())
                || !user.permissions().contains(permission)) {
            throw new ApiException(FORBIDDEN, "Tài khoản không có quyền xem bảng điều khiển hoặc báo cáo.");
        }
    }
}
