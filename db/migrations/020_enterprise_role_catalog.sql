-- Additive enterprise role catalog; does not change existing authorization.
-- No runtime grants or automatic role elevation. Assignments are operator-only until reviewed APIs exist.
BEGIN;
CREATE TABLE trainlive.enterprise_role (
 code text PRIMARY KEY,
 scope text NOT NULL CHECK(scope IN ('platform','tenant','class','self'))
);
INSERT INTO trainlive.enterprise_role(code,scope) VALUES
 ('platform_super_admin','platform'),
 ('platform_admin','platform'),
 ('tenant_admin','tenant'),
 ('program_admin','tenant'),
 ('training_coordinator','tenant'),
 ('hrd','tenant'),
 ('corporate_university','tenant'),
 ('content_developer','tenant'),
 ('content_reviewer','tenant'),
 ('trainer','class'),
 ('cohost','class'),
 ('observer','class'),
 ('participant','self'),
 ('executive','tenant'),
 ('auditor','tenant');
CREATE TABLE trainlive.enterprise_tenant_staff_role (
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 staff_id uuid NOT NULL REFERENCES trainlive.staff_user(id),
 role_code text NOT NULL REFERENCES trainlive.enterprise_role(code),
 granted_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 granted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,staff_id,role_code),
 CHECK(role_code IN ('tenant_admin','program_admin','training_coordinator','hrd','corporate_university','content_developer','content_reviewer','executive','auditor')),
 CHECK(staff_id <> granted_by)
);
ALTER TABLE trainlive.enterprise_role ENABLE ROW LEVEL SECURITY;
ALTER TABLE trainlive.enterprise_tenant_staff_role ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.enterprise_role,trainlive.enterprise_tenant_staff_role FROM PUBLIC,trainlive_app;
COMMIT;
