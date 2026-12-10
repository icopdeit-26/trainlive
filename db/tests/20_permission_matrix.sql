BEGIN;
DO $$
DECLARE c uuid; org uuid; admin_id uuid; reviewer_id uuid; role_row record; result jsonb; expected text[]; actual text[];
BEGIN
 SELECT s.id,p.organization_id INTO c,org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.batch_no='A' LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('matrix-admin@example.invalid','Matrix Admin',true) RETURNING id INTO admin_id;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('matrix-reviewer@example.invalid','Matrix Reviewer') RETURNING id INTO reviewer_id;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,admin_id,'facilitator'),(c,reviewer_id,'observer');
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',admin_id::text,true);
 result:=trainlive.enterprise_permission_matrix(c);
 IF jsonb_array_length(result->'roles')<>15 OR jsonb_array_length(result->'permissions')<16 THEN RAISE EXCEPTION 'matrix catalog incomplete'; END IF;
 IF result->'effective' IS DISTINCT FROM trainlive.enterprise_capabilities(c) THEN RAISE EXCEPTION 'effective capabilities mismatch'; END IF;
 IF NOT (result->'effective' ? 'role.assign') THEN RAISE EXCEPTION 'admin grant missing'; END IF;
 BEGIN PERFORM trainlive.enterprise_permission_matrix(gen_random_uuid()); RAISE EXCEPTION 'foreign class matrix allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id',reviewer_id::text,true);
 BEGIN PERFORM trainlive.enterprise_permission_matrix(c); RAISE EXCEPTION 'unassigned role matrix allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 FOR role_row IN SELECT code FROM trainlive.enterprise_role WHERE scope='tenant' ORDER BY code LOOP
  DELETE FROM trainlive.enterprise_tenant_staff_role WHERE organization_id=org AND staff_id=reviewer_id;
  INSERT INTO trainlive.enterprise_tenant_staff_role(organization_id,staff_id,role_code,granted_by) VALUES(org,reviewer_id,role_row.code,admin_id);
  SELECT COALESCE(array_agg(permission_code ORDER BY permission_code),ARRAY[]::text[]) INTO expected FROM trainlive.enterprise_role_permission WHERE role_code=role_row.code;
  EXECUTE 'SET LOCAL ROLE trainlive_app';
  PERFORM set_config('trainlive.staff_id',reviewer_id::text,true);
  SELECT ARRAY(SELECT jsonb_array_elements_text(trainlive.enterprise_capabilities(c))) INTO actual;
  IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'effective permission mismatch for %',role_row.code; END IF;
  IF trainlive.has_enterprise_permission(c,'role.assign') OR trainlive.has_enterprise_permission(c,'role.revoke') THEN RAISE EXCEPTION 'delegated role administration allowed'; END IF;
  IF 'permission.read'=ANY(expected) THEN
   result:=trainlive.enterprise_permission_matrix(c);
   IF result->'effective' IS DISTINCT FROM trainlive.enterprise_capabilities(c) THEN RAISE EXCEPTION 'matrix effective mismatch'; END IF;
  ELSE
   BEGIN PERFORM trainlive.enterprise_permission_matrix(c); RAISE EXCEPTION 'matrix disclosure without grant'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
  EXECUTE 'RESET ROLE';
 END LOOP;
 DELETE FROM trainlive.enterprise_tenant_staff_role a WHERE a.organization_id=org AND a.staff_id=reviewer_id;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.staff_id',reviewer_id::text,true);
 IF trainlive.enterprise_capabilities(c)<>'[]'::jsonb THEN RAISE EXCEPTION 'revoked grant persisted'; END IF;
END $$;
ROLLBACK;
