INSERT INTO permissions(id, code) VALUES
    (RANDOM_UUID(), 'courses.view'), (RANDOM_UUID(), 'courses.create'), (RANDOM_UUID(), 'courses.update'),
    (RANDOM_UUID(), 'classes.view');
INSERT INTO role_permissions SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
    WHERE (r.code = 'ADMIN' AND p.code LIKE 'courses.%') OR (r.code = 'ACADEMIC' AND p.code = 'classes.view');

CREATE TABLE courses (
    id                  UUID DEFAULT RANDOM_UUID() PRIMARY KEY,
    code                VARCHAR(40) NOT NULL UNIQUE,
    slug                VARCHAR(160) NOT NULL UNIQUE,
    name                VARCHAR(180) NOT NULL,
    schedule_title      VARCHAR(180) DEFAULT '' NOT NULL,
    schedule_subtitle   VARCHAR(240) DEFAULT '' NOT NULL,
    target_score_label  VARCHAR(120) DEFAULT '' NOT NULL,
    min_entry_score     INTEGER CHECK (min_entry_score IS NULL OR (min_entry_score BETWEEN 0 AND 990)),
    passing_score       INTEGER CHECK (passing_score IS NULL OR (passing_score BETWEEN 10 AND 990)),
    level_label         VARCHAR(120) DEFAULT '' NOT NULL,
    duration_label      VARCHAR(80) DEFAULT '' NOT NULL,
    sessions_count      INTEGER NOT NULL CHECK (sessions_count > 0),
    listed_tuition_vnd  BIGINT NOT NULL CHECK (listed_tuition_vnd >= 0),
    short_description   TEXT DEFAULT '' NOT NULL,
    description         TEXT DEFAULT '' NOT NULL,
    details             JSONB,
    highlights          JSONB DEFAULT '[]' NOT NULL,
    thumbnail_url       TEXT DEFAULT '' NOT NULL,
    status              VARCHAR(16) DEFAULT 'DRAFT' NOT NULL
                        CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED')),
    is_featured         BOOLEAN DEFAULT FALSE NOT NULL,
    display_order       INTEGER DEFAULT 1 NOT NULL CHECK (display_order >= 0),
    version             INTEGER DEFAULT 1 NOT NULL CHECK (version >= 1),
    created_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    updated_at          TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    CHECK (min_entry_score IS NULL OR passing_score IS NULL OR passing_score >= min_entry_score)
);

CREATE TABLE course_combos (
    id          UUID DEFAULT RANDOM_UUID() PRIMARY KEY,
    code        VARCHAR(60) NOT NULL UNIQUE,
    name        VARCHAR(200) NOT NULL,
    price_vnd   BIGINT NOT NULL CHECK (price_vnd >= 0),
    status      VARCHAR(16) DEFAULT 'ACTIVE' NOT NULL
                CHECK (status IN ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED')),
    version     INTEGER DEFAULT 1 NOT NULL CHECK (version >= 1),
    created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
    updated_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

CREATE TABLE course_combo_items (
    id          UUID DEFAULT RANDOM_UUID() PRIMARY KEY,
    combo_id    UUID NOT NULL REFERENCES course_combos(id) ON DELETE CASCADE,
    course_id   UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    step_order  INTEGER NOT NULL CHECK (step_order >= 1),
    UNIQUE (combo_id, step_order),
    UNIQUE (combo_id, course_id)
);
