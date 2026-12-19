-- Additional columns from 002-004 for the isolated H2 test profile.
ALTER TABLE branches ADD code VARCHAR UNIQUE;
ALTER TABLE branches ADD short_label VARCHAR;
ALTER TABLE branches ADD study_mode VARCHAR;
ALTER TABLE branches ADD city VARCHAR;
ALTER TABLE branches ADD district VARCHAR;
ALTER TABLE branches ADD address VARCHAR;
ALTER TABLE branches ADD phone VARCHAR;
ALTER TABLE branches ADD email VARCHAR;
ALTER TABLE branches ADD working_hours VARCHAR;
ALTER TABLE branches ADD lat DOUBLE;
ALTER TABLE branches ADD lng DOUBLE;
ALTER TABLE branches ADD image_url VARCHAR;
ALTER TABLE branches ADD google_maps_url VARCHAR;
ALTER TABLE branches ADD show_on_map BOOLEAN DEFAULT TRUE;
ALTER TABLE branches ADD show_in_schedule BOOLEAN DEFAULT TRUE;
CREATE TABLE center_info(singleton_key VARCHAR DEFAULT 'DEFAULT' UNIQUE, name VARCHAR, slogan VARCHAR, intro VARCHAR,
    hotline VARCHAR, email VARCHAR, address VARCHAR, working_hours JSONB, social_links JSONB, copyright_text VARCHAR,
    updated_by_user_id UUID, updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE news_posts(id UUID PRIMARY KEY, slug VARCHAR UNIQUE, title VARCHAR, excerpt VARCHAR, category VARCHAR,
    thumbnail_url VARCHAR, blocks JSONB, status VARCHAR, published_date DATE, author_name VARCHAR, created_by_user_id UUID,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE courses(id UUID PRIMARY KEY, name VARCHAR);
CREATE TABLE student_achievements(id UUID PRIMARY KEY, slug VARCHAR UNIQUE, student_full_name VARCHAR,
    anonymize_name BOOLEAN, course_id UUID, course_name VARCHAR, exam_year INTEGER, listening_score INTEGER,
    reading_score INTEGER, total_score INTEGER GENERATED ALWAYS AS (listening_score + reading_score),
    certificate_image_url VARCHAR, share_quote VARCHAR, public_consent_granted BOOLEAN, status VARCHAR,
    published_date DATE, created_by_user_id UUID, updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE media_assets(id UUID PRIMARY KEY, uploaded_by_user_id UUID, category VARCHAR, original_filename VARCHAR,
    mime_type VARCHAR, file_size_bytes BIGINT, storage_key VARCHAR UNIQUE, public_url VARCHAR,
    content_bytes VARBINARY, content_sha256 CHAR(64),
    created_at TIMESTAMP WITH TIME ZONE);
INSERT INTO permissions(id,code) VALUES
    (RANDOM_UUID(),'branches.view'),(RANDOM_UUID(),'branches.create'),(RANDOM_UUID(),'branches.update'),
    (RANDOM_UUID(),'news.view'),(RANDOM_UUID(),'news.create'),(RANDOM_UUID(),'news.update'),(RANDOM_UUID(),'news.publish'),
    (RANDOM_UUID(),'achievements.view'),(RANDOM_UUID(),'achievements.create'),(RANDOM_UUID(),'achievements.update'),
    (RANDOM_UUID(),'achievements.publish'),(RANDOM_UUID(),'center_info.view'),(RANDOM_UUID(),'center_info.update'),
    (RANDOM_UUID(),'tests.update');
INSERT INTO role_permissions SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
    WHERE r.code='ADMIN' AND p.id NOT IN (SELECT permission_id FROM role_permissions);
