-- ============================================================================
-- 012_media_assets_db_binary.sql
-- Lưu trực tiếp dữ liệu nhị phân ảnh/audio (BYTEA + SHA-256) trong PostgreSQL
-- Không cần lưu tệp trên ổ đĩa cục bộ hay Supabase Storage khi chạy local.
-- ============================================================================

ALTER TABLE media_assets
    ADD COLUMN IF NOT EXISTS content_bytes  BYTEA,
    ADD COLUMN IF NOT EXISTS content_sha256 CHAR(64);

CREATE INDEX IF NOT EXISTS idx_media_assets_sha256
    ON media_assets (content_sha256)
    WHERE content_sha256 IS NOT NULL;
