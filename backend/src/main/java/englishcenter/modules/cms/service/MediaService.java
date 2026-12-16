package englishcenter.modules.cms.service;

import java.io.IOException;
import java.time.Clock;
import java.util.Locale;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.infrastructure.storage.SupabaseStorage;
import englishcenter.modules.cms.dto.MediaAssetDto;
import englishcenter.modules.cms.repository.MediaRepository;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import static englishcenter.modules.cms.service.CmsAccess.requireAny;
import static java.nio.charset.StandardCharsets.ISO_8859_1;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

@Service
public class MediaService {
    private static final Logger LOG = LoggerFactory.getLogger(MediaService.class);
    private final SupabaseStorage storage;
    private final MediaRepository media;
    private final Clock clock;

    public MediaService(SupabaseStorage storage, MediaRepository media, Clock clock) {
        this.storage = storage;
        this.media = media;
        this.clock = clock;
    }

    public MediaAssetDto upload(AuthUserSession user, String category, MultipartFile file) {
        switch (category) {
            case "COURSE" -> requireAny(user, "courses.create", "courses.update");
            case "NEWS" -> requireAny(user, "news.create", "news.update");
            case "ACHIEVEMENT" -> requireAny(user, "achievements.create", "achievements.update");
            case "TEST_AUDIO", "TEST_IMAGE" -> requireAny(user, "tests.update");
            case "GENERAL" -> requireAny(user, "courses.create", "courses.update", "news.create", "news.update",
                    "achievements.create", "achievements.update", "tests.update");
            default -> throw invalid();
        }
        String original = file.getOriginalFilename();
        if (original == null || file.isEmpty() || file.getSize() > 25L * 1024 * 1024) throw invalid();
        String name = original.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).strip();
        if (name.isBlank() || name.codePointCount(0, name.length()) > 255
                || name.chars().anyMatch(Character::isISOControl)) throw invalid();

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException failure) {
            throw invalid();
        }
        Format format = detect(bytes);
        boolean audio = format.mime().startsWith("audio/");
        if (!"GENERAL".equals(category) && audio != "TEST_AUDIO".equals(category)) throw invalid();
        if (!audio && file.getSize() > 5L * 1024 * 1024) {
            throw new ApiException(BAD_REQUEST, "Ảnh vượt quá giới hạn 5 MiB.");
        }
        String declared = file.getContentType();
        if (declared != null && !declared.equals(format.mime()) && !declared.equals("application/octet-stream")
                && !(declared.equals("audio/x-wav") && format.extension().equals("wav"))
                && !(declared.equals("audio/x-m4a") && format.extension().equals("m4a"))) throw invalid();

        UUID id = UUID.randomUUID();
        String key = category.toLowerCase(Locale.ROOT) + "/" + id + "." + format.extension();
        String url = storage.upload(key, format.mime(), bytes);
        var asset = new MediaAssetDto(id, category, name, format.mime(), file.getSize(), url, clock.instant());
        // Never hold a database connection while waiting for storage. Only compensate our own new object.
        try {
            media.insert(user.userId(), key, asset);
        } catch (RuntimeException failure) {
            try {
                storage.remove(key);
            } catch (RuntimeException cleanupFailure) {
                LOG.warn("Could not remove orphan media asset {}", id);
            }
            throw failure;
        }
        return asset;
    }

    private record Format(String mime, String extension) {}

    private static Format detect(byte[] bytes) {
        if (bytes.length < 12) throw invalid();
        String signature = new String(bytes, 0, 12, ISO_8859_1);
        if (signature.startsWith("\211PNG\r\n\032\n")) return new Format("image/png", "png");
        if (signature.startsWith("\377\330\377")) return new Format("image/jpeg", "jpg");
        if (signature.startsWith("GIF87a") || signature.startsWith("GIF89a")) return new Format("image/gif", "gif");
        if (signature.startsWith("RIFF") && signature.endsWith("WEBP")) return new Format("image/webp", "webp");
        if (signature.startsWith("RIFF") && signature.endsWith("WAVE")) return new Format("audio/wav", "wav");
        if (signature.startsWith("OggS")) return new Format("audio/ogg", "ogg");
        if (signature.startsWith("ftyp", 4)) return new Format("audio/mp4", "m4a");
        if (signature.startsWith("ID3") || (bytes[0] == -1 && (bytes[1] & 0xe0) == 0xe0)) {
            return new Format("audio/mpeg", "mp3");
        }
        throw invalid();
    }

    private static ApiException invalid() {
        return new ApiException(BAD_REQUEST, "Tệp không hợp lệ hoặc không phù hợp với loại nội dung.");
    }
}
