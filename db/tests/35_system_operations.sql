BEGIN;
DO $$
DECLARE c uuid; org uuid; admin_id uuid; tenant_id uuid; observer_id uuid; learner uuid;
BEGIN
 SELECT s.id,p.organization_id INTO c,org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.batch_no='A' LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('m20-admin@example.invalid','Operations admin',true) RETURNING id INTO admin_id;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('m20-tenant@example.invalid','Tenant admin') RETURNING id INTO tenant_id;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('m20-observer@example.invalid','Operations observer',true) RETURNING id INTO observer_id;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,admin_id,'facilitator'),(c,tenant_id,'facilitator'),(c,observer_id,'observer');
 INSERT INTO trainlive.enterprise_tenant_staff_role(organization_id,staff_id,role_code,granted_by) VALUES(org,tenant_id,'tenant_admin',admin_id);
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'M20 synthetic learner','CI',now()) RETURNING id INTO learner;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',admin_id::text,true);
 IF trainlive.authorize_system_operations(c) IS DISTINCT FROM true THEN RAISE EXCEPTION 'platform admin denied'; END IF;
 IF trainlive.authorize_system_operations(gen_random_uuid()) IS DISTINCT FROM false OR trainlive.authorize_system_operations(NULL) IS DISTINCT FROM false THEN RAISE EXCEPTION 'invalid class authorized'; END IF;
 PERFORM set_config('trainlive.staff_id',tenant_id::text,true);
 IF trainlive.authorize_system_operations(c) IS DISTINCT FROM false THEN RAISE EXCEPTION 'tenant admin authorized for global metrics'; END IF;
 PERFORM set_config('trainlive.staff_id',observer_id::text,true);
 IF trainlive.authorize_system_operations(c) IS DISTINCT FROM false THEN RAISE EXCEPTION 'observer authorized for global metrics'; END IF;
 PERFORM set_config('trainlive.staff_id','',true),set_config('trainlive.participant_id',learner::text,true);
 IF trainlive.authorize_system_operations(c) IS DISTINCT FROM false THEN RAISE EXCEPTION 'participant authorized'; END IF;
END $$;
ROLLBACK;
