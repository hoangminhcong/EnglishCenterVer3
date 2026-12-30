package englishcenter.modules.cms.service;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import englishcenter.common.exception.ApiException;
import englishcenter.modules.cms.dto.MediaAssetDto;
import englishcenter.modules.cms.repository.MediaRepository;
import englishcenter.modules.iam.dto.AuthUserSession;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import static englishcenter.modules.cms.service.CmsAccess.requireAny;
import static java.nio.charset.StandardCharsets.ISO_8859_1;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

// [Phụ trách: Anh Đoàn] Phase 03 · Quản lý tải lên (#88) và đọc nội dung nhị phân (#137) ảnh/âm thanh trong media_assets.
@Service
public class MediaService {
    private final MediaRepository media;
    private final Clock clock;

    public MediaService(MediaRepository media, Clock clock) {
        this.media = media;
        this.clock = clock;
    }

    // [#88 | Anh Đoàn] Xác thực loại tệp theo magic bytes, giới hạn dung lượng (ảnh <= 5 MiB, tổng <= 25 MiB), băm SHA-256 và lưu vào media_assets.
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
        String sha256 = sha256Hex(bytes);
        String key = "db/" + category.toLowerCase(Locale.ROOT) + "/" + id + "." + format.extension();
        String url = "/api/v1/public/media/" + id;
        var asset = new MediaAssetDto(id, category, name, format.mime(), bytes.length, url, clock.instant());
        media.insert(user.userId(), key, asset, bytes, sha256);
        return asset;
    }

    // [#137 | Anh Đoàn] Đọc dữ liệu nhị phân, MIME và SHA-256 của tệp media theo UUID.
    public Optional<MediaRepository.BinaryAsset> findBinary(UUID id) {
        return media.findBinaryById(id);
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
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
