BEGIN;
DO $$
DECLARE
 c uuid; other_class uuid; maker uuid; checker uuid; observer uuid; learner uuid; post_id uuid; cert uuid;
 hash1 text:=repeat('a',64);
 hash2 text:=repeat('b',64);
 hash3 text:=repeat('c',64);
 issued jsonb; redeemed jsonb; audit_count integer;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO other_class FROM trainlive.class_session WHERE batch_no='B' LIMIT 1;
 SELECT id INTO post_id FROM trainlive.class_item WHERE class_id=c AND item_key='POST';
 IF c IS NULL OR other_class IS NULL OR post_id IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph56-maker@example.invalid','Recovery Maker',true) RETURNING id INTO maker;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph56-checker@example.invalid','Recovery Checker',true) RETURNING id INTO checker;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('ph56-observer@example.invalid','Recovery Observer') RETURNING id INTO observer;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,maker,'facilitator'),(c,checker,'facilitator'),(c,observer,'observer');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'PH56 Recovery Learner','CI',now()) RETURNING id INTO learner;
 UPDATE trainlive.class_item SET state='closed' WHERE id=post_id;
 UPDATE trainlive.class_session SET status='closed' WHERE id=c;
 INSERT INTO trainlive.response(class_id,class_item_id,participant_id,answer_json)
 SELECT c,i.id,learner,jsonb_build_object('answers',(SELECT jsonb_agg(q.value->>'correct' ORDER BY q.ordinality) FROM jsonb_array_elements(i.payload->'questions') WITH ORDINALITY q(value,ordinality)))
 FROM trainlive.class_item i WHERE i.id=post_id;

 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',maker::text,true),set_config('trainlive.participant_id','',true);
 PERFORM trainlive.submit_attendance_approval(c,learner,'PH56 formal attendance evidence');
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.decide_attendance_approval(c,learner,'approved','PH56 independent attendance confirmation');
 PERFORM set_config('trainlive.staff_id',maker::text,true);
 cert:=trainlive.request_completion_certificate(c,learner,'PH56 verified attendance evidence');

 -- Pending certificate cannot receive a recovery claim token.
 BEGIN
  PERFORM trainlive.issue_certificate_claim_token(c,cert,hash1,30);
  RAISE EXCEPTION 'pending certificate claim token allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Issue certificate via independent checker.
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.transition_completion_certificate(c,cert,'issue','');

 -- Observer cannot issue recovery claim tokens.
 PERFORM set_config('trainlive.staff_id',observer::text,true);
 BEGIN
  PERFORM trainlive.issue_certificate_claim_token(c,cert,hash1,30);
  RAISE EXCEPTION 'observer claim token issuance allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Invalid TTL (>60m) rejected.
 PERFORM set_config('trainlive.staff_id',maker::text,true);
 BEGIN
  PERFORM trainlive.issue_certificate_claim_token(c,cert,hash1,120);
  RAISE EXCEPTION 'excessive ttl allowed';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

 -- Issue token 1, then rotate to token 2 (token 1 must be auto-revoked).
 issued:=trainlive.issue_certificate_claim_token(c,cert,hash1,30);
 IF issued->>'certificateId' IS DISTINCT FROM cert::text THEN RAISE EXCEPTION 'issue metadata invalid'; END IF;
 PERFORM trainlive.issue_certificate_claim_token(c,cert,hash2,30);

 -- Anonymous / expired participant attempts redemption.
 PERFORM set_config('trainlive.class_id','',true),set_config('trainlive.staff_id','',true),set_config('trainlive.participant_id','',true);
 BEGIN
  PERFORM trainlive.redeem_certificate_claim_token(c,hash1);
  RAISE EXCEPTION 'superseded recovery token accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Cross-class redemption rejected.
 BEGIN
  PERFORM trainlive.redeem_certificate_claim_token(other_class,hash2);
  RAISE EXCEPTION 'cross-class recovery token accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Valid single-use redemption succeeds.
 redeemed:=trainlive.redeem_certificate_claim_token(c,hash2);
 IF redeemed->>'participantId' IS DISTINCT FROM learner::text OR redeemed->>'certificateId' IS DISTINCT FROM cert::text THEN
  RAISE EXCEPTION 'redeemed identity mismatch';
 END IF;

 -- Replay of already-used token rejected.
 BEGIN
  PERFORM trainlive.redeem_certificate_claim_token(c,hash2);
  RAISE EXCEPTION 'replayed recovery token accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 -- Issue token 3, then revoke the certificate: token 3 must be rejected.
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',maker::text,true);
 PERFORM trainlive.issue_certificate_claim_token(c,cert,hash3,30);
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.transition_completion_certificate(c,cert,'revoke','PH56 verified certificate revocation');
 PERFORM set_config('trainlive.class_id','',true),set_config('trainlive.staff_id','',true);
 BEGIN
  PERFORM trainlive.redeem_certificate_claim_token(c,hash3);
  RAISE EXCEPTION 'revoked certificate recovery token accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 EXECUTE 'RESET ROLE';
 SELECT count(*) INTO audit_count FROM trainlive.audit_log
 WHERE class_id=c AND target=cert::text AND action IN ('certificate.recovery.issue','certificate.recovery.redeem');
 IF audit_count<>4 THEN RAISE EXCEPTION 'expected 4 recovery audit entries, got %', audit_count; END IF;
END $$;
ROLLBACK;
