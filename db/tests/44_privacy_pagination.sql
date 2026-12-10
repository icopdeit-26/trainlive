BEGIN;
DO $$
DECLARE c uuid; org uuid; maker uuid; checker uuid; learner uuid; a jsonb; b jsonb; n integer;
BEGIN
 SELECT s.id,p.organization_id INTO c,org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.batch_no='A' LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph55-maker@example.invalid','Pagination maker',true) RETURNING id INTO maker;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph55-checker@example.invalid','Pagination checker',true) RETURNING id INTO checker;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,maker,'facilitator');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'Pagination learner','CI',now()) RETURNING id INTO learner;
 INSERT INTO trainlive.privacy_retention_version(organization_id,category,version_no,retention_days,justification,proposed_by,status,decided_by,decided_at,decision_note)
 SELECT org,'audit',i,365,'CI historical version',maker,'superseded',checker,now(),'CI independent decision' FROM generate_series(1,30) i;
 INSERT INTO trainlive.privacy_retention_version(organization_id,category,version_no,retention_days,justification,proposed_by) VALUES(org,'audit',31,730,'CI pending version',maker);
 INSERT INTO trainlive.privacy_subject_request(organization_id,class_id,participant_id,kind,reference,due_at,created_by)
 SELECT org,c,learner,'access','CI-PAGE-'||i,now()+i*interval '1 hour',maker FROM generate_series(1,31) i;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',maker::text,true),set_config('trainlive.participant_id','',true);
 a:=trainlive.privacy_retention_register_page(c,1,25); b:=trainlive.privacy_retention_register_page(c,2,25);
 IF (a->>'total')::int<31 OR jsonb_array_length(a->'versions')<>25 OR jsonb_array_length(b->'versions')<6 OR a->'versions'->0->>'status' IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'retention pagination failure'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(a->'versions') x JOIN jsonb_array_elements(b->'versions') y ON x->>'id'=y->>'id') THEN RAISE EXCEPTION 'duplicate retention row'; END IF;
 a:=trainlive.privacy_subject_request_register_page(c,1,25); b:=trainlive.privacy_subject_request_register_page(c,2,25);
 IF (a->>'total')::int<31 OR jsonb_array_length(a->'requests')<>25 OR jsonb_array_length(b->'requests')<6 OR a->'totals' IS DISTINCT FROM b->'totals' THEN RAISE EXCEPTION 'request pagination failure'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(a->'requests') x JOIN jsonb_array_elements(b->'requests') y ON x->>'id'=y->>'id') THEN RAISE EXCEPTION 'duplicate request row'; END IF;
 BEGIN PERFORM trainlive.privacy_retention_register_page(c,0,25); RAISE EXCEPTION 'invalid page accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM trainlive.privacy_subject_request_register_page(c,1,101); RAISE EXCEPTION 'oversized page accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM trainlive.privacy_subject_request_register_page(gen_random_uuid(),1,25); RAISE EXCEPTION 'foreign scope accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
