BEGIN;
DO $$
DECLARE c uuid; other uuid; a uuid; b uuid; org uuid; other_org uuid; other_program uuid; d date; result jsonb;
BEGIN
 SELECT id,(start_at AT TIME ZONE 'Asia/Jakarta')::date INTO c,d FROM trainlive.class_session WHERE batch_no='A' ORDER BY created_at DESC LIMIT 1;
 SELECT id INTO other FROM trainlive.class_session WHERE batch_no='B' ORDER BY created_at DESC LIMIT 1;
 IF c IS NULL OR other IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=c;
 INSERT INTO trainlive.organization(name,slug) VALUES('M01 Other Tenant','m01-other-tenant-ci') RETURNING id INTO other_org;
 INSERT INTO trainlive.program(organization_id,code,title) VALUES(other_org,'M01-OTHER-CI','Other tenant confidential program') RETURNING id INTO other_program;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('m01-ci-admin@example.invalid','M01 Admin',true) RETURNING id INTO a;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('m01-ci-observer@example.invalid','M01 Observer') RETURNING id INTO b;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,a,'facilitator'),(c,b,'observer');
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',a::text,true);
 result:=trainlive.executive_dashboard(c,d,d,NULL);
 IF (result->'kpi'->>'classes')::int<1 THEN RAISE EXCEPTION 'expected class missing'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(result->'programs') x WHERE x->>'id'=other_program::text) THEN RAISE EXCEPTION 'tenant leak'; END IF;
 BEGIN PERFORM trainlive.executive_dashboard(c,d,d,other_program); RAISE EXCEPTION 'cross-tenant filter allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM trainlive.executive_dashboard(other,d,d,NULL); RAISE EXCEPTION 'cross-class request allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM trainlive.executive_dashboard(c,d,d+367,NULL); RAISE EXCEPTION 'invalid period allowed'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('trainlive.staff_id',b::text,true);
 BEGIN PERFORM trainlive.executive_dashboard(c,d,d,NULL); RAISE EXCEPTION 'observer access allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
