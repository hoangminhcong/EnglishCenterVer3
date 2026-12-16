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

@RestController
@RequestMapping("/staff/cms")
public class CmsController {
    private final CmsService cms;

    public CmsController(CmsService cms) {
        this.cms = cms;
    }

    @GetMapping("/branches")
    List<BranchRecord> branches(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.branches(caller.user());
    }

    @PostMapping("/branches")
    @ResponseStatus(CREATED)
    BranchRecord createBranch(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody BranchInput input) {
        return cms.saveBranch(caller.user(), null, input);
    }

    @PutMapping("/branches/{id}")
    BranchRecord updateBranch(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                              @Valid @RequestBody BranchInput input) {
        return cms.saveBranch(caller.user(), id, input);
    }

    @GetMapping("/center-info")
    CenterInfoSettings center(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.center(caller.user());
    }

    @PutMapping("/center-info")
    CenterInfoSettings saveCenter(@AuthenticationPrincipal SessionPrincipal caller,
                                  @Valid @RequestBody CenterInfoSettings input) {
        return cms.saveCenter(caller.user(), input);
    }

    @GetMapping("/news")
    List<NewsRecord> news(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.news(caller.user());
    }

    @PostMapping("/news")
    @ResponseStatus(CREATED)
    NewsRecord createNews(@AuthenticationPrincipal SessionPrincipal caller, @Valid @RequestBody NewsInput input) {
        return cms.saveNews(caller.user(), null, input);
    }

    @PutMapping("/news/{id}")
    NewsRecord updateNews(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                          @Valid @RequestBody NewsInput input) {
        return cms.saveNews(caller.user(), id, input);
    }

    @GetMapping("/achievements")
    List<AchievementRecord> achievements(@AuthenticationPrincipal SessionPrincipal caller) {
        return cms.achievements(caller.user());
    }

    @PostMapping("/achievements")
    @ResponseStatus(CREATED)
    AchievementRecord createAchievement(@AuthenticationPrincipal SessionPrincipal caller,
                                         @Valid @RequestBody AchievementInput input) {
        return cms.saveAchievement(caller.user(), null, input);
    }

    @PutMapping("/achievements/{id}")
    AchievementRecord updateAchievement(@AuthenticationPrincipal SessionPrincipal caller, @PathVariable UUID id,
                                         @Valid @RequestBody AchievementInput input) {
        return cms.saveAchievement(caller.user(), id, input);
    }
}
