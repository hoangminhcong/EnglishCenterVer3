package englishcenter.modules.cms.repository;

import java.time.ZoneOffset;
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

    public void insert(UUID actor, String key, MediaAssetDto file) {
        jdbc.sql("""
                INSERT INTO media_assets(id, uploaded_by_user_id, category, original_filename, mime_type,
                    file_size_bytes, storage_key, public_url, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """).params(file.id(), actor, file.category(), file.originalFilename(), file.mimeType(),
                        file.fileSizeBytes(), key, file.publicUrl(), file.createdAt().atOffset(ZoneOffset.UTC)).update();
    }
}
