BEGIN;
DO $$
DECLARE c uuid; w uuid; learner uuid; reviewer uuid; s uuid; affected integer;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO w FROM trainlive.class_worksheet WHERE class_id=c AND ws_key<>'LK2' ORDER BY ws_key LIMIT 1;
 IF c IS NULL OR w IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'PH worksheet learner','CI',now()) RETURNING id INTO learner;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('ph-worksheet@example.invalid','PH reviewer') RETURNING id INTO reviewer;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,reviewer,'facilitator');
 INSERT INTO trainlive.worksheet_submission(class_id,class_worksheet_id,participant_id,data_json,status) VALUES(c,w,learner,'{}','draft') RETURNING id INTO s;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.participant_id',learner::text,true),set_config('trainlive.staff_id','',true);
 -- The optimized API first reads the existing submission through scoped RLS.
 IF (SELECT sub.status FROM trainlive.class_worksheet ws
  LEFT JOIN trainlive.worksheet_submission sub ON sub.class_id=ws.class_id
   AND sub.class_worksheet_id=ws.id AND sub.participant_id=learner
  WHERE ws.class_id=c AND ws.id=w) IS DISTINCT FROM 'draft'
 THEN RAISE EXCEPTION 'draft fast-path status is not visible'; END IF;
 UPDATE trainlive.worksheet_submission SET data_json='{"answer":"final"}',status='submitted',submitted_at=now() WHERE id=s;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION 'valid draft submission rejected'; END IF;
 IF (SELECT sub.status FROM trainlive.class_worksheet ws
  LEFT JOIN trainlive.worksheet_submission sub ON sub.class_id=ws.class_id
   AND sub.class_worksheet_id=ws.id AND sub.participant_id=learner
  WHERE ws.class_id=c AND ws.id=w) IS DISTINCT FROM 'submitted'
 THEN RAISE EXCEPTION 'locked submission fast-path status is not visible'; END IF;
 IF NOT trainlive.award_worksheet(w) THEN RAISE EXCEPTION 'initial award missing'; END IF;
 IF trainlive.award_worksheet(w) THEN RAISE EXCEPTION 'duplicate award accepted'; END IF;
 -- Exercise the exact two-statement API retry path under the restricted role.
 INSERT INTO trainlive.worksheet_submission(class_id,class_worksheet_id,participant_id,data_json,status,submitted_at)
 VALUES(c,w,learner,'{"answer":"duplicate"}','submitted',now())
 ON CONFLICT(class_id,class_worksheet_id,participant_id) DO NOTHING;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'duplicate insert unexpectedly succeeded'; END IF;
 UPDATE trainlive.worksheet_submission SET data_json='{"answer":"duplicate"}',status='submitted',submitted_at=now()
 WHERE class_id=c AND class_worksheet_id=w AND participant_id=learner AND status='draft';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'duplicate submit unexpectedly changed row'; END IF;
 IF (SELECT data_json FROM trainlive.worksheet_submission WHERE id=s) IS DISTINCT FROM '{"answer":"final"}'::jsonb
 THEN RAISE EXCEPTION 'duplicate submit changed final artifact'; END IF;
 UPDATE trainlive.worksheet_submission SET data_json='{"answer":"tampered"}' WHERE id=s;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'submitted worksheet modified'; END IF;
 PERFORM set_config('trainlive.participant_id','',true),set_config('trainlive.staff_id',reviewer::text,true);
 PERFORM trainlive.save_worksheet_review(c,s,40,30,30,'Verified');
 EXECUTE 'RESET ROLE';
 BEGIN UPDATE trainlive.worksheet_submission SET data_json='{"answer":"tampered"}' WHERE id=s; RAISE EXCEPTION 'reviewed artifact modified'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF (SELECT data_json FROM trainlive.worksheet_submission WHERE id=s) IS DISTINCT FROM '{"answer":"final"}'::jsonb THEN RAISE EXCEPTION 'reviewed artifact changed'; END IF;
END $$;
ROLLBACK;
