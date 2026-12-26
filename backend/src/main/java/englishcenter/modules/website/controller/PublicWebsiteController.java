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

    @GetMapping("/site-media")
    SiteMedia siteMedia() {
        return website.siteMedia();
    }

    @GetMapping("/center-info")
    CenterInfoSettings center() {
        return cms.publicCenter();
    }

    @GetMapping("/branches")
    List<BranchRecord> branches(@RequestParam(defaultValue = "all-active")
                                @Pattern(regexp = "all-active|map|schedule") String scope) {
        return cms.publicBranches(scope);
    }

    @GetMapping("/courses")
    List<CourseRecord> courses(@RequestParam(required = false) Boolean featured) {
        return courses.publicCourses(featured);
    }

    @GetMapping("/courses/{slug}")
    CourseRecord course(@PathVariable String slug) {
        return courses.publicCourse(slug);
    }

    @GetMapping("/schedules")
    List<PublicScheduleClassDto> schedules(@RequestParam(required = false) UUID branchId,
            @RequestParam(required = false) UUID courseId,
            @RequestParam(required = false) @Min(1) @Max(12) Integer month,
            @RequestParam(required = false) @Min(2020) Integer year) {
        return website.schedules(branchId, courseId, month, year);
    }

    @GetMapping("/schedules/references")
    List<ScheduleSlotDto> slots() {
        return website.slots();
    }

    @GetMapping("/achievements")
    List<AchievementRecord> achievements() {
        return cms.publishedAchievements();
    }

    @GetMapping("/news")
    List<NewsRecord> news() {
        return cms.publishedNews();
    }

    @GetMapping("/news/{id}")
    NewsRecord news(@PathVariable String id) {
        return cms.publishedNews(id);
    }

    @PostMapping(value = "/consultations", consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    ConsultationResponse submit(@AuthenticationPrincipal SessionPrincipal caller,
                                @Valid @RequestBody PublicConsultationRequest request) {
        return website.submit(caller == null ? null : caller.user().studentId(), request);
    }
}
