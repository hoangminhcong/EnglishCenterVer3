-- ============================================================================
-- 001_extensions_and_helpers.sql
-- English Center V3 — PostgreSQL Base Extensions, Migration Ledger & Triggers
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Bảng theo dõi lịch sử chạy migration
CREATE TABLE IF NOT EXISTS _migrations (
    id          BIGSERIAL PRIMARY KEY,
    filename    TEXT NOT NULL UNIQUE,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Hàm trigger tự động cập nhật cột updated_at trước mỗi lệnh UPDATE
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
