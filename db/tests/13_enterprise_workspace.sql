BEGIN;
DO $$
DECLARE c uuid; other uuid; a uuid; b uuid; org uuid; payload jsonb;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' ORDER BY created_at DESC LIMIT 1;
 SELECT id INTO other FROM trainlive.class_session WHERE batch_no='B' ORDER BY created_at DESC LIMIT 1;
 IF c IS NULL OR other IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=c;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('enterprise-ci-admin@example.invalid','Enterprise Admin',true) RETURNING id INTO a;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('enterprise-ci-staff@example.invalid','Enterprise Staff') RETURNING id INTO b;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,a,'facilitator'),(c,b,'observer');
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',a::text,true);
 payload:=trainlive.enterprise_workspace(c);
 IF jsonb_array_length(payload->'roles')<>15 OR jsonb_array_length(payload->'staff')<1 THEN RAISE EXCEPTION 'workspace invalid'; END IF;
 PERFORM trainlive.enterprise_change_assignment(c,b,'hrd','assign');
 PERFORM trainlive.enterprise_change_assignment(c,b,'hrd','assign');
 IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(trainlive.enterprise_workspace(c)->'staff') s WHERE s->>'id'=b::text AND s->'roles' ? 'hrd') THEN RAISE EXCEPTION 'assignment missing'; END IF;
 BEGIN PERFORM trainlive.enterprise_workspace(other); RAISE EXCEPTION 'cross-class read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM trainlive.enterprise_change_assignment(c,b,'platform_admin','assign'); RAISE EXCEPTION 'platform elevation allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('trainlive.staff_id',b::text,true);
 BEGIN PERFORM trainlive.enterprise_change_assignment(c,b,'hrd','revoke'); RAISE EXCEPTION 'observer write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id',a::text,true);
 PERFORM trainlive.enterprise_change_assignment(c,b,'hrd','revoke');
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(trainlive.enterprise_workspace(c)->'staff') s WHERE s->>'id'=b::text AND s->'roles' ? 'hrd') THEN RAISE EXCEPTION 'revoke failed'; END IF;
END $$;
ROLLBACK;
