-- Đơn vị tiền là đồng. Khoảng hiệu lực bao gồm thời điểm bắt đầu, loại trừ thời điểm kết thúc.
CREATE TABLE promotions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(180) NOT NULL CHECK (btrim(name) <> ''),
    code VARCHAR(48) UNIQUE,
    description VARCHAR(1500) NOT NULL DEFAULT '',
    apply_mode VARCHAR(10) NOT NULL CHECK (apply_mode IN ('AUTO','VOUCHER')),
    priority INTEGER NOT NULL DEFAULT 0 CHECK (priority >= 0),
    discount_type VARCHAR(16) NOT NULL CHECK (discount_type IN ('PERCENT','FIXED_AMOUNT','GIFT')),
    discount_value NUMERIC(18,2) NOT NULL,
    max_discount_amount NUMERIC(16,0) CHECK (max_discount_amount > 0),
    gift_note VARCHAR(300),
    min_order_amount NUMERIC(16,0) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
    target_audience VARCHAR(16) NOT NULL DEFAULT 'ALL'
        CHECK (target_audience IN ('ALL','NEW','RETURNING','EARLY_BIRD','GROUP')),
    min_group_size INTEGER NOT NULL DEFAULT 2 CHECK (min_group_size BETWEEN 2 AND 100),
    early_days INTEGER NOT NULL DEFAULT 1 CHECK (early_days BETWEEN 1 AND 365),
    campus_id UUID REFERENCES branches(id),
    scope VARCHAR(10) NOT NULL CHECK (scope IN ('ALL','COURSE','COMBO','BOTH')),
    stackable BOOLEAN NOT NULL DEFAULT FALSE,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL CHECK (end_at > start_at),
    usage_limit INTEGER CHECK (usage_limit > 0),
    per_student_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_student_limit > 0),
    used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0 AND (usage_limit IS NULL OR used_count <= usage_limit)),
    status VARCHAR(10) NOT NULL CHECK (status IN ('DRAFT','ACTIVE','PAUSED')),
    created_by UUID NOT NULL REFERENCES user_accounts(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
    CHECK ((apply_mode='AUTO' AND code IS NULL) OR
           (apply_mode='VOUCHER' AND code IS NOT NULL AND code ~ '^[A-Z0-9_-]{1,48}$')),
    CHECK (discount_type='PERCENT' OR max_discount_amount IS NULL),
    CHECK ((discount_type='PERCENT' AND discount_value > 0 AND discount_value <= 100) OR
           (discount_type='FIXED_AMOUNT' AND discount_value > 0 AND trunc(discount_value)=discount_value) OR
           (discount_type='GIFT' AND discount_value=0 AND coalesce(btrim(gift_note),'') <> ''))
);
CREATE INDEX idx_promotions_active ON promotions (apply_mode, end_at, start_at) WHERE status='ACTIVE';
CREATE TRIGGER trg_promotions_updated_at BEFORE UPDATE ON promotions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE promotion_courses (
    promotion_id UUID NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id),
    PRIMARY KEY (promotion_id,course_id)
);
CREATE TABLE promotion_combos (
    promotion_id UUID NOT NULL REFERENCES promotions(id) ON DELETE CASCADE,
    combo_id UUID NOT NULL REFERENCES course_combos(id),
    PRIMARY KEY (promotion_id,combo_id)
);

-- Học viên có thể xác minh email sau khi Sale chốt. Giữ cả lead và định danh tại lúc dùng.
CREATE TABLE promotion_usages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    promotion_id UUID NOT NULL REFERENCES promotions(id),
    promotion_version INTEGER NOT NULL,
    promotion_name VARCHAR(180) NOT NULL,
    promotion_code VARCHAR(48),
    gift_note VARCHAR(300),
    badge VARCHAR(80) NOT NULL,
    enrollment_id UUID NOT NULL REFERENCES enrollments(id),
    lead_id UUID NOT NULL REFERENCES leads(id),
    student_id UUID REFERENCES student_profiles(id),
    student_email VARCHAR(160) NOT NULL,
    group_size INTEGER NOT NULL CHECK (group_size BETWEEN 1 AND 100),
    original_price NUMERIC(19,0) NOT NULL CHECK (original_price >= 0),
    discount_amount NUMERIC(19,0) NOT NULL CHECK (discount_amount BETWEEN 0 AND original_price),
    final_price NUMERIC(19,0) NOT NULL CHECK (final_price=original_price-discount_amount),
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    cancelled_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_promotion_usage_enrollment ON promotion_usages(enrollment_id) WHERE cancelled_at IS NULL;
CREATE INDEX idx_usage_history ON promotion_usages(promotion_id,applied_at DESC);
CREATE INDEX idx_usage_student ON promotion_usages(student_id,promotion_id) WHERE cancelled_at IS NULL;
CREATE INDEX idx_usage_email ON promotion_usages(student_email,promotion_id) WHERE cancelled_at IS NULL;

-- Bao gồm cả luồng xác minh email, hủy ghi danh và xếp lại lớp từ Giáo vụ.
CREATE FUNCTION sync_enrollment_promotion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE released UUID;
BEGIN
    IF OLD.student_id IS NULL AND NEW.student_id IS NOT NULL THEN
        UPDATE promotion_usages SET student_id=NEW.student_id
        WHERE enrollment_id=NEW.id AND student_id IS NULL AND cancelled_at IS NULL;
    END IF;
    IF OLD.registration_status='ENROLLED' AND NEW.registration_status='CANCELLED' THEN
        UPDATE promotion_usages SET cancelled_at=now() WHERE enrollment_id=NEW.id AND cancelled_at IS NULL
        RETURNING promotion_id INTO released;
        IF released IS NOT NULL THEN
            UPDATE promotions SET used_count=used_count-1 WHERE id=released;
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER trg_sync_enrollment_promotion AFTER UPDATE OF student_id,registration_status ON enrollments
    FOR EACH ROW EXECUTE FUNCTION sync_enrollment_promotion();
