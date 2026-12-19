ALTER TABLE user_accounts ADD password_hash VARCHAR;
ALTER TABLE user_accounts ADD version INTEGER DEFAULT 1;
ALTER TABLE user_accounts ADD last_login_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE user_accounts ADD created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE student_profiles ADD student_code VARCHAR;
ALTER TABLE student_profiles ADD full_name VARCHAR;
ALTER TABLE student_profiles ADD phone VARCHAR;
ALTER TABLE student_profiles ADD email VARCHAR;
ALTER TABLE student_profiles ADD created_by_user_id UUID;
ALTER TABLE employee_profiles ADD employee_code VARCHAR;
ALTER TABLE employee_profiles ADD department_id UUID;
ALTER TABLE employee_profiles ADD job_title VARCHAR;
ALTER TABLE employee_profiles ADD version INTEGER DEFAULT 1;
ALTER TABLE auth_sessions ADD user_agent VARCHAR;
CREATE TABLE branches (id UUID, name VARCHAR);
CREATE TABLE departments (id UUID, name VARCHAR);
CREATE TABLE account_audit_logs (actor_user_id UUID, target_user_id UUID, action VARCHAR);
CREATE TABLE password_reset_tokens (user_id UUID, token_hash VARCHAR UNIQUE, expires_at TIMESTAMP WITH TIME ZONE,
    used_at TIMESTAMP WITH TIME ZONE);

ALTER TABLE student_profiles ADD learning_status VARCHAR DEFAULT 'WAITING_PLACEMENT';
CREATE TABLE leads (id UUID PRIMARY KEY, email VARCHAR, linked_student_id UUID);
CREATE TABLE enrollments (id UUID PRIMARY KEY, lead_id UUID, student_id UUID, registration_status VARCHAR,
    academic_status VARCHAR, registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE placement_queue (enrollment_id UUID, student_id UUID);
CREATE TABLE pending_student_registrations (id UUID DEFAULT RANDOM_UUID() PRIMARY KEY, username VARCHAR, email VARCHAR,
    password_hash VARCHAR, full_name VARCHAR, phone VARCHAR, token_hash VARCHAR UNIQUE, expires_at TIMESTAMP WITH TIME ZONE,
    used_at TIMESTAMP WITH TIME ZONE, created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP);
