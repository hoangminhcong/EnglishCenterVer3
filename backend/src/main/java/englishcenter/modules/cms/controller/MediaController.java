package englishcenter.modules.cms.controller;

import englishcenter.modules.cms.dto.MediaAssetDto;
import englishcenter.modules.cms.service.MediaService;
import englishcenter.security.authentication.SessionPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/staff/media")
public class MediaController {
    private final MediaService media;

    public MediaController(MediaService media) {
        this.media = media;
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    MediaAssetDto upload(@AuthenticationPrincipal SessionPrincipal caller, @RequestParam String category,
                         @RequestParam MultipartFile file) {
        return media.upload(caller.user(), category, file);
    }
}
