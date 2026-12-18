package englishcenter.modules.cms.repository;

import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import englishcenter.modules.cms.dto.MediaAssetDto;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class MediaRepository {
    private final JdbcClient jdbc;

    public MediaRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record BinaryAsset(UUID id, String mimeType, String sha256, byte[] content) {}

    public void insert(UUID actor, String key, MediaAssetDto file, byte[] contentBytes, String contentSha256) {
        jdbc.sql("""
                INSERT INTO media_assets(id, uploaded_by_user_id, category, original_filename, mime_type,
                    file_size_bytes, storage_key, public_url, content_bytes, content_sha256, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """).params(file.id(), actor, file.category(), file.originalFilename(), file.mimeType(),
                        file.fileSizeBytes(), key, file.publicUrl(), contentBytes, contentSha256,
                        file.createdAt().atOffset(ZoneOffset.UTC)).update();
    }

    public Optional<BinaryAsset> findBinaryById(UUID id) {
        return jdbc.sql("""
                SELECT id, mime_type, content_sha256 AS sha256, content_bytes AS content
                FROM media_assets
                WHERE id=? AND content_bytes IS NOT NULL
                """).param(id).query((rs, row) -> new BinaryAsset(
                        rs.getObject("id", UUID.class),
                        rs.getString("mime_type"),
                        rs.getString("sha256"),
                        rs.getBytes("content")))
                .optional();
    }
}
