BEGIN;
DO $$
DECLARE
 c uuid; other_class uuid; maker uuid; checker uuid; observer uuid; learner uuid;
 l3_id uuid; l4_id uuid; reg jsonb;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO other_class FROM trainlive.class_session WHERE batch_no='B' LIMIT 1;
 IF c IS NULL OR other_class IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph60-maker@example.invalid','PH60 Maker',true) RETURNING id INTO maker;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph60-checker@example.invalid','PH60 Checker',true) RETURNING id INTO checker;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('ph60-observer@example.invalid','PH60 Observer') RETURNING id INTO observer;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,maker,'facilitator'),(c,checker,'facilitator'),(c,observer,'observer');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'PH60 Eval Learner','Cabang Utama',now()) RETURNING id INTO learner;

 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',maker::text,true),set_config('trainlive.participant_id','',true);

 -- Record L3 behavior evidence & block self-verification
 l3_id:=trainlive.record_behavior_evidence(c,learner,'Implement proactive escalation checklist for high-risk complaints','Observed 15 branch calls with 100% SLA adherence in 30-day review','Kepala Cabang Utama',4);
 BEGIN PERFORM trainlive.verify_behavior_evidence(c,l3_id,'Maker self verification attempt'); RAISE EXCEPTION 'L3 self verification allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Record L4 business result & block self-verification
 l4_id:=trainlive.record_business_result(c,'Customer Complaint Resolution SLA',72.5,90.0,91.2,'%','Q4 2026 (H+30)','FIN-QA-REPORT-2026-Q4');
 BEGIN PERFORM trainlive.verify_business_result(c,l4_id,'Maker self verification attempt'); RAISE EXCEPTION 'L4 self verification allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Before verification, verified counts must stay 0.
 reg:=trainlive.evaluation_l3_l4_register(c);
 IF (reg->'behaviorSummary'->>'verified')::int<>0 OR (reg->'resultSummary'->>'verified')::int<>0 THEN
  RAISE EXCEPTION 'unverified L3/L4 counted as verified';
 END IF;

 -- Independent checker verifies L3 and L4
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.verify_behavior_evidence(c,l3_id,'Supervisor attestation letter and QA logs verified');
 PERFORM trainlive.verify_business_result(c,l4_id,'Independent Finance & QA KPI report reconciled');

 reg:=trainlive.evaluation_l3_l4_register(c);
 IF (reg->'behaviorSummary'->>'verified')::int<>1 OR (reg->'resultSummary'->>'verified')::int<>1 THEN
  RAISE EXCEPTION 'verified L3/L4 counts mismatch';
 END IF;

 -- Observer is read-only; cross-class denied
 PERFORM set_config('trainlive.staff_id',observer::text,true);
 BEGIN PERFORM trainlive.record_business_result(c,'Unauthorized KPI',1,2,3,'%','Q4','REF-UNAUTH-01'); RAISE EXCEPTION 'observer write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM trainlive.evaluation_l3_l4_register(other_class); RAISE EXCEPTION 'cross-class L3/L4 allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
