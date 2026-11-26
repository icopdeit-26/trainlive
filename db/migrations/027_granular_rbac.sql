BEGIN;
CREATE TABLE trainlive.enterprise_permission(code text PRIMARY KEY);
INSERT INTO trainlive.enterprise_permission VALUES
('dashboard.read'),('dashboard.drilldown'),('tenant.read'),('tenant.profile.update'),('organization.read'),('organization.unit.create'),('organization.unit.update'),('organization.unit.deactivate'),('employee.read'),('employee.create'),('employee.update'),('employee.deactivate'),('role.read'),('role.assign'),('role.revoke'),('permission.read');
CREATE TABLE trainlive.enterprise_role_permission(
 role_code text NOT NULL REFERENCES trainlive.enterprise_role(code),
 permission_code text NOT NULL REFERENCES trainlive.enterprise_permission(code),
 PRIMARY KEY(role_code,permission_code)
);
INSERT INTO trainlive.enterprise_role_permission
 SELECT 'platform_super_admin',code FROM trainlive.enterprise_permission;
INSERT INTO trainlive.enterprise_role_permission VALUES
('tenant_admin','dashboard.read'),('tenant_admin','dashboard.drilldown'),('tenant_admin','tenant.read'),('tenant_admin','tenant.profile.update'),('tenant_admin','organization.read'),('tenant_admin','organization.unit.create'),('tenant_admin','organization.unit.update'),('tenant_admin','organization.unit.deactivate'),('tenant_admin','employee.read'),('tenant_admin','employee.create'),('tenant_admin','employee.update'),('tenant_admin','employee.deactivate'),('tenant_admin','permission.read'),
('hrd','dashboard.read'),('hrd','dashboard.drilldown'),('hrd','tenant.read'),('hrd','organization.read'),('hrd','employee.read'),('hrd','employee.create'),('hrd','employee.update'),('hrd','employee.deactivate'),
('corporate_university','dashboard.read'),('corporate_university','dashboard.drilldown'),('corporate_university','organization.read'),('corporate_university','employee.read'),
('executive','dashboard.read'),('executive','dashboard.drilldown'),
('auditor','dashboard.read'),('auditor','dashboard.drilldown'),('auditor','tenant.read'),('auditor','organization.read'),('auditor','permission.read');
ALTER TABLE trainlive.enterprise_permission ENABLE ROW LEVEL SECURITY;
ALTER TABLE trainlive.enterprise_role_permission ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.enterprise_permission,trainlive.enterprise_role_permission FROM PUBLIC,trainlive_app;
-- Existing class-bound staff authentication remains mandatory. Program/class/self roles
-- receive no new tenant-wide permission until their narrower scopes are implemented.
CREATE FUNCTION trainlive.has_enterprise_permission(p_class uuid,p_permission text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
 SELECT COALESCE(
 p_class IS NOT NULL AND p_class=trainlive.claim_class()
 AND trainlive.claim_staff() IS NOT NULL
 AND EXISTS(SELECT 1 FROM trainlive.enterprise_permission WHERE code=p_permission)
 AND EXISTS(SELECT 1 FROM trainlive.class_staff WHERE class_id=p_class AND user_id=trainlive.claim_staff())
 AND (trainlive.can_create_class() OR EXISTS(
 SELECT 1 FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id
 JOIN trainlive.enterprise_tenant_staff_role a ON a.organization_id=p.organization_id AND a.staff_id=trainlive.claim_staff()
 JOIN trainlive.enterprise_role_permission r ON r.role_code=a.role_code
 WHERE c.id=p_class AND r.permission_code=p_permission)),false)
$$;
CREATE FUNCTION trainlive.enterprise_capabilities(p_class uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
 SELECT COALESCE(jsonb_agg(code ORDER BY code),'[]'::jsonb) FROM trainlive.enterprise_permission WHERE trainlive.has_enterprise_permission(p_class,code)
$$;
REVOKE ALL ON FUNCTION trainlive.has_enterprise_permission(uuid,text),trainlive.enterprise_capabilities(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.has_enterprise_permission(uuid,text),trainlive.enterprise_capabilities(uuid) TO trainlive_app;
COMMIT;
