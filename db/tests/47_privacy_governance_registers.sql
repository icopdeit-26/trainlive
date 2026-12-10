BEGIN;
DO $$
DECLARE
 c uuid; org uuid; other_org uuid; other_program uuid; other_cv uuid; other_class uuid;
 maker uuid; checker uuid; auditor uuid;
 hold_id uuid; n1 uuid; n2 uuid; basis_id uuid; inc_id uuid;
 gov jsonb;
BEGIN
 SELECT s.id,p.organization_id INTO c,org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.batch_no='A' LIMIT 1;
 IF c IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.organization(name,slug) VALUES('PH58 Foreign Tenant','ph58-foreign-tenant') RETURNING id INTO other_org;
 INSERT INTO trainlive.program(organization_id,code,title) VALUES(other_org,'PH58-FOREIGN','PH58 Foreign Program') RETURNING id INTO other_program;
 INSERT INTO trainlive.content_version(program_id,version_no,status,published_at) VALUES(other_program,1,'published',now()) RETURNING id INTO other_cv;
 INSERT INTO trainlive.class_session(program_id,content_version_id,name,batch_no,start_at,end_at,join_code,join_open_from,join_open_until,status)
 VALUES(other_program,other_cv,'PH58 Foreign Class','PH58',now(),now()+interval '4 hours','P58FOR',now()-interval '1 hour',now()+interval '4 hours','live')
 RETURNING id INTO other_class;

 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph58-maker@example.invalid','PH58 Maker',true) RETURNING id INTO maker;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph58-checker@example.invalid','PH58 Checker',true) RETURNING id INTO checker;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('ph58-auditor@example.invalid','PH58 Auditor') RETURNING id INTO auditor;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,maker,'facilitator'),(c,checker,'facilitator'),(c,auditor,'observer');
 INSERT INTO trainlive.enterprise_tenant_staff_role(organization_id,staff_id,role_code,granted_by) VALUES(org,auditor,'auditor',maker);

 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',maker::text,true),set_config('trainlive.participant_id','',true);

 -- 1. Legal hold place & maker-checker release
 hold_id:=trainlive.create_privacy_legal_hold(c,'LH-2026-001','certificate','Regulatory audit freeze on all bank training records','OJK Examination Letter 2026');
 BEGIN PERFORM trainlive.release_privacy_legal_hold(c,hold_id,'Maker attempting self release'); RAISE EXCEPTION 'self release allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.release_privacy_legal_hold(c,hold_id,'Audit examination closed and legal counsel approved release');

 -- 2. Privacy notice versioning & single active published notice
 PERFORM set_config('trainlive.staff_id',maker::text,true);
 n1:=trainlive.create_privacy_notice_draft(c,'v1.0','Pemberitahuan Privasi TrainLive v1.0','Pemberitahuan pemrosesan data pribadi peserta pelatihan sesuai UU PDP.');
 BEGIN PERFORM trainlive.publish_privacy_notice(c,n1); RAISE EXCEPTION 'self publish allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.publish_privacy_notice(c,n1);
 PERFORM set_config('trainlive.staff_id',maker::text,true);
 n2:=trainlive.create_privacy_notice_draft(c,'v2.0','Pemberitahuan Privasi TrainLive v2.0','Pembaruan pemberitahuan privasi dengan detail hak subjek data dan retensi.');
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.publish_privacy_notice(c,n2);

 -- 3. Consent & Lawful Basis Register
 PERFORM set_config('trainlive.staff_id',maker::text,true);
 basis_id:=trainlive.upsert_privacy_consent_basis(c,'Live Training Enrollment','participant_profile','consent','Pelaksanaan pelatihan interaktif dan penerbitan sertifikat kehadiran.',n2);
 IF basis_id IS NULL THEN RAISE EXCEPTION 'consent basis failed'; END IF;

 -- 4. Privacy Incident Register & 72h UU PDP SLA + independent closure
 inc_id:=trainlive.create_privacy_incident(c,'INC-2026-001','Suspected Misdirected Export','high','participant_profile,attendance',12,now()-interval '80 hours','Access revoked immediately and audit trail preserved for investigation.');
 PERFORM trainlive.transition_privacy_incident(c,inc_id,'contained','Containment completed; recipient confirmed deletion of file.');
 BEGIN PERFORM trainlive.transition_privacy_incident(c,inc_id,'closed','Reporter attempting self closure'); RAISE EXCEPTION 'self closure allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Verify overdue 72h SLA flag & single published notice
 gov:=trainlive.privacy_governance_center(c);
 IF (gov->'summary'->>'publishedNotices')::int<>1 OR (gov->'summary'->>'overdueIncidents')::int<>1 OR (gov->'summary'->>'activeConsentBases')::int<>1 THEN
  RAISE EXCEPTION 'governance center summary mismatch: %', gov->'summary';
 END IF;

 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.transition_privacy_incident(c,inc_id,'closed','Independent privacy officer verified containment and DPO sign-off.');

 -- Auditor has read-only access
 PERFORM set_config('trainlive.staff_id',auditor::text,true);
 gov:=trainlive.privacy_governance_center(c);
 IF (gov->>'canWrite')::boolean OR (gov->>'canApprove')::boolean THEN RAISE EXCEPTION 'auditor write privilege leak'; END IF;
 BEGIN PERFORM trainlive.create_privacy_legal_hold(c,'LH-AUD-002','audit','Auditor write attempt should fail','Invalid'); RAISE EXCEPTION 'auditor write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Cross-tenant denial
 BEGIN PERFORM trainlive.privacy_governance_center(other_class); RAISE EXCEPTION 'foreign tenant allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
