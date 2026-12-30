package englishcenter.modules.cms.controller;

import java.time.Duration;
import java.util.Arrays;
import java.util.UUID;

import englishcenter.modules.cms.service.MediaService;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRange;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// [Phụ trách: Anh Đoàn] Phase 03 / 05 · Phục vụ tệp media nhị phân công khai từ media_assets (API #137).
@RestController
@RequestMapping("/public/media")
public class PublicMediaController {
    private final MediaService media;

    public PublicMediaController(MediaService media) {
        this.media = media;
    }

    // [#137 | Anh Đoàn] Đọc nội dung nhị phân (ảnh/audio) theo UUID, hỗ trợ Range và ETag.
    @GetMapping("/{id}")
    ResponseEntity<byte[]> read(
            @PathVariable UUID id,
            @RequestHeader(value = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
            @RequestHeader(value = HttpHeaders.RANGE, required = false) String rangeHeader) {
        var found = media.findBinary(id);
        if (found.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        var asset = found.get();
        String etag = asset.sha256() != null && !asset.sha256().isBlank()
                ? "\"" + asset.sha256().strip() + "\""
                : null;
        if (etag != null && etag.equals(ifNoneMatch)) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED)
                    .eTag(etag)
                    .cacheControl(CacheControl.maxAge(Duration.ofDays(30)).cachePublic())
                    .build();
        }

        byte[] bytes = asset.content();
        MediaType mediaType = MediaType.parseMediaType(asset.mimeType());
        var cacheControl = CacheControl.maxAge(Duration.ofDays(30)).cachePublic();

        if (rangeHeader != null && !rangeHeader.isBlank()) {
            try {
                var ranges = HttpRange.parseRanges(rangeHeader);
                if (!ranges.isEmpty()) {
                    HttpRange range = ranges.getFirst();
                    long start = range.getRangeStart(bytes.length);
                    long end = range.getRangeEnd(bytes.length);
                    if (start >= 0 && start <= end && end < bytes.length) {
                        byte[] slice = Arrays.copyOfRange(bytes, (int) start, (int) end + 1);
                        var builder = ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                                .contentType(mediaType)
                                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                                .header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + bytes.length)
                                .contentLength(slice.length)
                                .cacheControl(cacheControl);
                        if (etag != null) builder.eTag(etag);
                        return builder.body(slice);
                    }
                }
            } catch (IllegalArgumentException ignored) {
                // Fall back to full payload on malformed range header
            }
        }

        var builder = ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .contentLength(bytes.length)
                .cacheControl(cacheControl);
        if (etag != null) builder.eTag(etag);
        return builder.body(bytes);
    }
}

