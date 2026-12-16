package englishcenter.modules.cms.dto;

import java.time.Instant;
import java.util.UUID;

public record MediaAssetDto(UUID id, String category, String originalFilename, String mimeType,
                            long fileSizeBytes, String publicUrl, Instant createdAt) {}
