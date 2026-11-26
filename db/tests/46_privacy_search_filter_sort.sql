BEGIN;
DO $$
DECLARE
 c uuid; org uuid; other_org uuid; other_program uuid; other_cv uuid; other_class uuid;
 maker uuid; checker uuid; learner uuid;
 r jsonb;
BEGIN
 SELECT s.id,p.organization_id INTO c,org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.batch_no='A' LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.organization(name,slug) VALUES('PH57 Foreign Tenant','ph57-foreign-tenant') RETURNING id INTO other_org;
 INSERT INTO trainlive.program(organization_id,code,title) VALUES(other_org,'PH57-FOREIGN','PH57 Foreign Program') RETURNING id INTO other_program;
 INSERT INTO trainlive.content_version(program_id,version_no,status,published_at) VALUES(other_program,1,'published',now()) RETURNING id INTO other_cv;
 INSERT INTO trainlive.class_session(program_id,content_version_id,name,batch_no,start_at,end_at,join_code,join_open_from,join_open_until,status)
 VALUES(other_program,other_cv,'PH57 Foreign Class','PH57',now(),now()+interval '4 hours','P57FOR',now()-interval '1 hour',now()+interval '4 hours','live')
 RETURNING id INTO other_class;

 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph57-maker@example.invalid','PH57 Maker',true) RETURNING id INTO maker;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph57-checker@example.invalid','PH57 Checker',true) RETURNING id INTO checker;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,maker,'facilitator'),(c,checker,'facilitator');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'PH57 Learner','CI',now()) RETURNING id INTO learner;

 -- Seed retention versions across categories and statuses.
 INSERT INTO trainlive.privacy_retention_version(organization_id,category,version_no,retention_days,justification,proposed_by,status,decided_by,decided_at,decision_note)
 VALUES
  (org,'audit',1,365,'Baseline audit retention approved policy',maker,'approved',checker,now(),'Approved baseline per policy'),
  (org,'certificate',1,1825,'Certificate retention rejected draft',maker,'rejected',checker,now(),'Rejected pending legal review'),
  (other_org,'audit',1,999,'Foreign tenant secret retention policy',maker,'approved',checker,now(),'Foreign approval');
 INSERT INTO trainlive.privacy_retention_version(organization_id,category,version_no,retention_days,justification,proposed_by)
 VALUES (org,'audit',2,730,'Proposed audit extension for OJK review',maker);

 -- Seed subject requests across kinds, statuses, and overdue state.
 INSERT INTO trainlive.privacy_subject_request(organization_id,class_id,participant_id,kind,reference,received_at,due_at,created_by,status)
 VALUES
  (org,c,learner,'erasure','DSR-ERASURE-OVERDUE-01',now()-interval '10 days',now()-interval '2 days',maker,'received'),
  (org,c,learner,'access','DSR-ACCESS-FUTURE-02',now(),now()+interval '7 days',maker,'received');

 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',maker::text,true),set_config('trainlive.participant_id','',true);

 -- Global status filtering across entire tenant register.
 r:=trainlive.privacy_retention_register_query(c,1,25,'rejected','all','','priority');
 IF (r->>'total')::int<>1 OR r->'versions'->0->>'status' IS DISTINCT FROM 'rejected' THEN
  RAISE EXCEPTION 'global status filter failed';
 END IF;

 -- Category + search + approvedByCategory version comparison snapshot.
 r:=trainlive.privacy_retention_register_query(c,1,25,'pending','audit','OJK','days_desc');
 IF (r->>'total')::int<>1 OR (r->'approvedByCategory'->'audit'->>'retentionDays')::int<>365 THEN
  RAISE EXCEPTION 'category/search/comparison snapshot failed';
 END IF;

 -- Tenant isolation: foreign tenant's 'secret' policy must never appear.
 r:=trainlive.privacy_retention_register_query(c,1,25,'all','all','Foreign tenant secret','newest');
 IF (r->>'total')::int<>0 THEN RAISE EXCEPTION 'cross-tenant retention leak'; END IF;

 -- DSR kind + overdue filtering + search.
 r:=trainlive.privacy_subject_request_register_query(c,1,25,'received','erasure','OVERDUE-01',true);
 IF (r->>'total')::int<>1 OR r->'requests'->0->>'reference' IS DISTINCT FROM 'DSR-ERASURE-OVERDUE-01' THEN
  RAISE EXCEPTION 'DSR filter/search/overdue failed';
 END IF;

 -- Invalid filter/sort values fail closed.
 BEGIN PERFORM trainlive.privacy_retention_register_query(c,1,25,'invalid','all','','priority'); RAISE EXCEPTION 'invalid status accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM trainlive.privacy_retention_register_query(c,1,25,'all','all','','drop_table'); RAISE EXCEPTION 'invalid sort accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM trainlive.privacy_subject_request_register_query(c,1,25,'all','invalid','',false); RAISE EXCEPTION 'invalid kind accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM trainlive.privacy_retention_register_query(other_class,1,25,'all','all','','priority'); RAISE EXCEPTION 'foreign class accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
