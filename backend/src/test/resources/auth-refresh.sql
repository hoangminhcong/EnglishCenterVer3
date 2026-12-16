-- Minimal H2 fixture for the columns used from migration 002.
CREATE TABLE auth_sessions (id UUID PRIMARY KEY, user_id UUID, portal_type VARCHAR, refresh_token_hash VARCHAR UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE, revoked_at TIMESTAMP WITH TIME ZONE);
CREATE TABLE user_accounts (id UUID PRIMARY KEY, username VARCHAR, email VARCHAR, full_name VARCHAR, phone VARCHAR,
    account_type VARCHAR, portal_type VARCHAR, status VARCHAR DEFAULT 'ACTIVE', must_change_password BOOLEAN DEFAULT FALSE);
CREATE TABLE employee_profiles (id UUID, user_id UUID, branch_id UUID, scope_type VARCHAR);
CREATE TABLE student_profiles (id UUID, user_id UUID, branch_id UUID);
CREATE TABLE roles (id UUID, code VARCHAR, portal_type VARCHAR, default_scope_type VARCHAR, default_landing_route VARCHAR);
CREATE TABLE user_role_assignments (user_id UUID, role_id UUID);
CREATE TABLE role_permissions (role_id UUID, permission_id UUID);
CREATE TABLE permissions (id UUID, code VARCHAR);
INSERT INTO roles VALUES (RANDOM_UUID(), 'STUDENT','CLIENT','CLIENT','/student'), (RANDOM_UUID(),'TEACHER','STAFF','OWN','/teacher/dashboard');
INSERT INTO permissions VALUES (RANDOM_UUID(),'grades.view');
INSERT INTO role_permissions SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.code = 'TEACHER';
