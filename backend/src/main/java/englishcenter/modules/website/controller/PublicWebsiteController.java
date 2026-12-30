package englishcenter.modules.website.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.cms.dto.CmsDtos.*;
import englishcenter.modules.cms.service.CmsService;
import englishcenter.modules.courses.dto.CourseDtos.CourseRecord;
import englishcenter.modules.courses.service.CourseService;
import englishcenter.modules.website.dto.WebsiteDtos.*;
import englishcenter.modules.website.service.WebsiteService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

// [Phụ trách: Anh Đoàn] Phase 05 · Website công khai và biểu mẫu đăng ký tư vấn (API #11–20, #136).
@RestController
@RequestMapping("/public")
public class PublicWebsiteController {
    private final CmsService cms;
    private final CourseService courses;
    private final WebsiteService website;

    public PublicWebsiteController(CmsService cms, CourseService courses, WebsiteService website) {
        this.cms = cms;
        this.courses = courses;
        this.website = website;
    }

    // [#136 | Anh Đoàn] Lấy URL ảnh theo vị trí hiển thị và thông tin đề thi trang chủ.
    @GetMapping("/site-media")
    SiteMedia siteMedia() {
        return website.siteMedia();
    }

    // [#11 | Anh Đoàn] Lấy thông tin chung của trung tâm hiển thị trên website công khai.
    @GetMapping("/center-info")
    CenterInfoSettings center() {
        return cms.publicCenter();
    }

    // [#12 | Anh Đoàn] Lấy danh sách cơ sở đang hoạt động (scope=all-active|map|schedule).
    @GetMapping("/branches")
    List<BranchRecord> branches(@RequestParam(defaultValue = "all-active")
                                @Pattern(regexp = "all-active|map|schedule") String scope) {
        return cms.publicBranches(scope);
    }

    // [#13 | Anh Đoàn] Lấy danh sách khóa học ACTIVE hiển thị trên website công khai.
    @GetMapping("/courses")
    List<CourseRecord> courses(@RequestParam(required = false) Boolean featured) {
        return courses.publicCourses(featured);
    }

    // [#14 | Anh Đoàn] Xem chi tiết 1 khóa học ACTIVE theo slug (kèm details).
    @GetMapping("/courses/{slug}")
    CourseRecord course(@PathVariable String slug) {
        return courses.publicCourse(slug);
    }

    // [#15 | Anh Đoàn] Xem lịch khai giảng công khai đang mở tuyển sinh theo cơ sở/khóa/tháng.
    @GetMapping("/schedules")
    List<PublicScheduleClassDto> schedules(@RequestParam(required = false) UUID branchId,
            @RequestParam(required = false) UUID courseId,
            @RequestParam(required = false) @Min(1) @Max(12) Integer month,
            @RequestParam(required = false) @Min(2020) Integer year) {
        return website.schedules(branchId, courseId, month, year);
    }

    // [#16 | Anh Đoàn] Lấy danh mục khung ca học chuẩn (246-18, 357-20...).
    @GetMapping("/schedules/references")
    List<ScheduleSlotDto> slots() {
        return website.slots();
    }

    // [#17 | Anh Đoàn] Lấy danh sách học viên điểm cao/vinh danh đã xuất bản.
    @GetMapping("/achievements")
    List<AchievementRecord> achievements() {
        return cms.publishedAchievements();
    }

    // [#18 | Anh Đoàn] Lấy danh sách tin tức & thông báo đã xuất bản.
    @GetMapping("/news")
    List<NewsRecord> news() {
        return cms.publishedNews();
    }

    // [#19 | Anh Đoàn] Xem chi tiết một bài tin tức đã xuất bản.
    @GetMapping("/news/{id}")
    NewsRecord news(@PathVariable String id) {
        return cms.publishedNews(id);
    }

    // [#20 | Anh Đoàn] Khách gửi form đăng ký tư vấn (đẩy vào bucket WEB_UNASSIGNED cho Sale/Công tiếp nhận).
    @PostMapping(value = "/consultations", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    ConsultationResponse submit(@AuthenticationPrincipal SessionPrincipal caller,
                                @Valid @RequestBody PublicConsultationRequest request) {
        return website.submit(caller == null ? null : caller.user().studentId(), request);
    }
}
