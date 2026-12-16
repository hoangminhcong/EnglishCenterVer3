-- ============================================================================
-- 010_student_vocabulary_garden.sql
-- Hệ thống Học từ vựng cá nhân — Vườn Từ (Vocabulary Garden) của Học viên
-- Phục vụ API #36–49 (14 endpoints đồng bộ thay thế localStorage ở gardenRepository.ts)
-- ============================================================================

-- 1. Vườn từ vựng cá nhân của từng học viên (Courses trong Vườn Từ)
CREATE TABLE vocab_courses (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id     UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    title          VARCHAR(120) NOT NULL CHECK (CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 120),
    cover_image    VARCHAR(32) NOT NULL DEFAULT 'flower-bed'
                   CHECK (cover_image IN ('flower-bed', 'flower-shelf', 'seedling')),
    display_order  INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 0),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_vocab_courses_student ON vocab_courses (student_id, display_order, created_at);

CREATE TRIGGER trg_vocab_courses_updated_at
    BEFORE UPDATE ON vocab_courses
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Chậu từ vựng trong mỗi Vườn Từ (Pots)
CREATE TABLE vocab_pots (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vocab_course_id   UUID NOT NULL REFERENCES vocab_courses(id) ON DELETE CASCADE,
    student_id        UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    title             VARCHAR(120) NOT NULL CHECK (CHAR_LENGTH(TRIM(title)) BETWEEN 1 AND 120),
    plant_design      VARCHAR(32) NOT NULL DEFAULT 'tulip-amber'
                      CHECK (plant_design IN ('tulip-amber', 'tulip-coral', 'bluebell', 'lavender', 'cactus')),
    best_speed_score  INTEGER NOT NULL DEFAULT 0 CHECK (best_speed_score >= 0),
    review_wins       INTEGER NOT NULL DEFAULT 0 CHECK (review_wins >= 0),
    -- Hạn tưới / ngày héo tính theo 07:00 giờ Việt Nam (00:00 UTC)
    next_wither_at    TIMESTAMPTZ,
    display_order     INTEGER NOT NULL DEFAULT 1 CHECK (display_order >= 0),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_vocab_pots_course  ON vocab_pots (vocab_course_id, display_order, created_at);
CREATE INDEX idx_vocab_pots_student ON vocab_pots (student_id, next_wither_at);

CREATE TRIGGER trg_vocab_pots_updated_at
    BEFORE UPDATE ON vocab_pots
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Từ vựng trong mỗi chậu (nhóm tối đa 5 từ / batch, tối đa 500 từ / chậu, mốc level 0 / 3 / 6)
CREATE TABLE vocab_words (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pot_id      UUID NOT NULL REFERENCES vocab_pots(id) ON DELETE CASCADE,
    student_id  UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    en          VARCHAR(160) NOT NULL CHECK (CHAR_LENGTH(TRIM(en)) > 0),
    vi          VARCHAR(240) NOT NULL CHECK (CHAR_LENGTH(TRIM(vi)) > 0),
    pos         VARCHAR(40) NOT NULL DEFAULT '',
    ipa         VARCHAR(120) NOT NULL DEFAULT '',
    synonyms    TEXT NOT NULL DEFAULT '',
    clue        TEXT NOT NULL DEFAULT '',
    batch_index INTEGER NOT NULL DEFAULT 0 CHECK (batch_index >= 0),
    word_order  INTEGER NOT NULL DEFAULT 0 CHECK (word_order >= 0),
    level       INTEGER NOT NULL DEFAULT 0 CHECK (level IN (0, 3, 6)),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tự động chặn từ trùng (en + vi không phân biệt hoa thường) trong cùng 1 chậu
CREATE UNIQUE INDEX uq_vocab_words_pot_en_vi
    ON vocab_words (pot_id, LOWER(TRIM(en)), LOWER(TRIM(vi)));

CREATE INDEX idx_vocab_words_pot_batch ON vocab_words (pot_id, batch_index, word_order);

CREATE TRIGGER trg_vocab_words_updated_at
    BEFORE UPDATE ON vocab_words
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Lịch sử chiến thắng Speed Review (chống gửi trùng bằng UNIQUE (pot_id, attempt_id))
CREATE TABLE vocab_speed_review_wins (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pot_id          UUID NOT NULL REFERENCES vocab_pots(id) ON DELETE CASCADE,
    student_id      UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
    attempt_id      VARCHAR(100) NOT NULL,
    score           INTEGER NOT NULL CHECK (score >= 0),
    answered_count  INTEGER NOT NULL CHECK (answered_count > 0),
    completed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (pot_id, attempt_id)
);

CREATE INDEX idx_vocab_speed_review_wins_student ON vocab_speed_review_wins (student_id, completed_at DESC);

-- 5. Chuỗi ngày học từ vựng (Streak) theo ngày Việt Nam (Asia/Ho_Chi_Minh)
CREATE TABLE vocab_student_activity (
    student_id       UUID PRIMARY KEY REFERENCES student_profiles(id) ON DELETE CASCADE,
    last_active_day  DATE NOT NULL,
    current_streak   INTEGER NOT NULL DEFAULT 1 CHECK (current_streak >= 0),
    longest_streak   INTEGER NOT NULL DEFAULT 1 CHECK (longest_streak >= 0),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_vocab_student_activity_updated_at
    BEFORE UPDATE ON vocab_student_activity
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
