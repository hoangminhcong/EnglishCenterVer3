CREATE DOMAIN JSONB AS VARCHAR;
ALTER TABLE account_audit_logs ADD detail JSONB;
ALTER TABLE roles ADD label VARCHAR DEFAULT 'Label';
ALTER TABLE roles ADD short_badge VARCHAR DEFAULT 'Badge';
ALTER TABLE roles ADD description VARCHAR DEFAULT '';
ALTER TABLE permissions ADD module_group VARCHAR DEFAULT 'Accounts';
ALTER TABLE permissions ADD label VARCHAR DEFAULT 'Permission';
ALTER TABLE user_role_assignments ADD assigned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE user_role_assignments ADD assigned_by_user_id UUID;
ALTER TABLE branches ADD is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE branches ADD display_order INTEGER DEFAULT 1;
ALTER TABLE departments ADD is_active BOOLEAN DEFAULT TRUE;
INSERT INTO roles(id, code, portal_type, default_scope_type, default_landing_route) VALUES
    (RANDOM_UUID(), 'ADMIN','STAFF','ALL','/dashboard'),
    (RANDOM_UUID(), 'SALES','STAFF','OWN','/sales/dashboard'),
    (RANDOM_UUID(), 'ACADEMIC','STAFF','ALL','/academic/students'),
    (RANDOM_UUID(), 'ACCOUNTANT','STAFF','ALL','/accounting/overview');
INSERT INTO permissions(id, code) VALUES
    (RANDOM_UUID(), 'accounts.create'), (RANDOM_UUID(), 'accounts.update'), (RANDOM_UUID(), 'accounts.view'),
    (RANDOM_UUID(), 'accounts.lock'), (RANDOM_UUID(), 'accounts.grant_admin'), (RANDOM_UUID(), 'accounts.reset_password'),
    (RANDOM_UUID(), 'roles.view');
INSERT INTO role_permissions SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.code = 'ADMIN';
INSERT INTO permissions(id, code, module_group) VALUES (RANDOM_UUID(), 'finance.dashboard.view', 'Accounting');
INSERT INTO role_permissions SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
    WHERE r.code='ACCOUNTANT' AND p.code='finance.dashboard.view';
INSERT INTO branches(id, name) VALUES (RANDOM_UUID(), 'Central');
INSERT INTO departments(id, name) VALUES (RANDOM_UUID(), 'Sales');
