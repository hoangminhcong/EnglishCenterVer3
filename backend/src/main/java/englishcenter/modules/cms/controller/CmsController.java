package englishcenter.modules.cms.controller;

import java.util.List;
import java.util.UUID;

import englishcenter.modules.cms.dto.CmsDtos.*;
import englishcenter.modules.cms.service.CmsService;
import englishcenter.security.authentication.SessionPrincipal;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import static org.springframework.http.HttpStatus.CREATED;

// [Phụ trách: Anh Đoàn] Phase 03 · Quản trị nội dung Website (CMS): cơ sở, thông tin trung tâm, tin tức, vinh danh (API #57–67).
@RestController
@RequestMapping("/staff/cms")
public class CmsController {
    private final CmsService cms;

    public CmsController(CmsService cms) {
        this.cms = cms;
    }

    // [#57 | Anh Đoàn] Xem danh sách quản trị tất cả cơ sở/chi nhánh.
    @GetMapping("/branches")
    List<BranchRecord> branches(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.branches(caller.user());
    }

    // [#58 | Anh Đoàn] Thêm cơ sở đào tạo mới.
    @PostMapping("/branches")
    @ResponseStatus(CREATED)
    BranchRecord createBranch(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody BranchInput input) {
        return cms.saveBranch(caller.user(), null, input);
    }

    // [#59 | Anh Đoàn] Cập nhật thông tin, địa chỉ và trạng thái cơ sở.
    @PutMapping("/branches/{id}")
    BranchRecord updateBranch(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                              @Valid @RequestBody BranchInput input) {
        return cms.saveBranch(caller.user(), id, input);
    }

    // [#60 | Anh Đoàn] Xem cấu hình thông tin chung của trung tâm.
    @GetMapping("/center-info")
    CenterInfoSettings center(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.center(caller.user());
    }

    // [#61 | Anh Đoàn] Lưu cấu hình thương hiệu, hotline, giờ làm việc, mạng xã hội.
    @PutMapping("/center-info")
    CenterInfoSettings saveCenter(@AuthenticationPrincipal SessionPrincipal caller,
                                  @Valid @RequestBody CenterInfoSettings input) {
        return cms.saveCenter(caller.user(), input);
    }

    // [#62 | Anh Đoàn] Xem danh sách toàn bộ bài tin tức (nháp, xuất bản, lưu trữ).
    @GetMapping("/news")
    List<NewsRecord> news(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.news(caller.user());
    }

    // [#63 | Anh Đoàn] Tạo bài tin tức/thông báo mới.
    @PostMapping("/news")
    @ResponseStatus(CREATED)
    NewsRecord createNews(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody NewsInput input) {
        return cms.saveNews(caller.user(), null, input);
    }

    // [#64 | Anh Đoàn] Biên tập nội dung hoặc đổi trạng thái xuất bản/lưu trữ bài tin tức.
    @PutMapping("/news/{id}")
    NewsRecord updateNews(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                          @Valid @RequestBody NewsInput input) {
        return cms.saveNews(caller.user(), id, input);
    }

    // [#65 | Anh Đoàn] Xem danh sách hồ sơ thành tích/vinh danh học viên.
    @GetMapping("/achievements")
    List<AchievementRecord> achievements(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.achievements(caller.user());
    }

    // [#66 | Anh Đoàn] Thêm hồ sơ vinh danh TOEIC (tổng điểm tự tính từ Listening + Reading).
    @PostMapping("/achievements")
    @ResponseStatus(CREATED)
    AchievementRecord createAchievement(@AuthenticationPrincipal SessionPrincipal caller,
                                         @Valid @RequestBody AchievementInput input) {
        return cms.saveAchievement(caller.user(), null, input);
    }

    // [#67 | Anh Đoàn] Sửa hồ sơ vinh danh hoặc đổi trạng thái xuất bản/lưu trữ.
    @PutMapping("/achievements/{id}")
    AchievementRecord updateAchievement(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                         @Valid @RequestBody AchievementInput input) {
        return cms.saveAchievement(caller.user(), id, input);
    }
}
