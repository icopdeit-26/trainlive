BEGIN;
DO $$
DECLARE
 c uuid; other_class uuid; maker uuid; checker uuid; observer uuid; learner uuid;
 hist jsonb; exp jsonb; audit_cnt integer;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO other_class FROM trainlive.class_session WHERE batch_no='B' LIMIT 1;
 IF c IS NULL OR other_class IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph59-maker@example.invalid','PH59 Maker',true) RETURNING id INTO maker;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin) VALUES('ph59-checker@example.invalid','PH59 Checker',true) RETURNING id INTO checker;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('ph59-observer@example.invalid','PH59 Observer') RETURNING id INTO observer;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,maker,'facilitator'),(c,checker,'facilitator'),(c,observer,'observer');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'PH59 Attendance Learner','Cabang Utama',now()) RETURNING id INTO learner;
 UPDATE trainlive.class_session SET status='closed' WHERE id=c;

 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',maker::text,true),set_config('trainlive.participant_id','',true);
 -- 1. Submit -> 2. Reject -> 3. Resubmit -> 4. Approve = 4 immutable history entries.
 PERFORM trainlive.submit_attendance_approval(c,learner,'Initial sign-in sheet scan #101');
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.decide_attendance_approval(c,learner,'rejected','Missing afternoon session signature page');
 PERFORM set_config('trainlive.staff_id',maker::text,true);
 PERFORM trainlive.submit_attendance_approval(c,learner,'Updated full-day sign-in sheet scan #102');
 PERFORM set_config('trainlive.staff_id',checker::text,true);
 PERFORM trainlive.decide_attendance_approval(c,learner,'approved','Verified full-day attendance sheets #102');

 hist:=trainlive.attendance_approval_history_list(c,learner);
 IF jsonb_array_length(hist)<>4 THEN RAISE EXCEPTION 'expected 4 immutable history entries, got %', jsonb_array_length(hist); END IF;

 -- Observer can view history & export read-only for assigned class.
 PERFORM set_config('trainlive.staff_id',observer::text,true);
 exp:=trainlive.attendance_approval_export_rows(c);
 IF jsonb_array_length(exp->'rows')<1 THEN RAISE EXCEPTION 'export rows missing'; END IF;

 -- Cross-class export & history denied.
 BEGIN PERFORM trainlive.attendance_approval_history_list(other_class,NULL); RAISE EXCEPTION 'cross-class history allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM trainlive.attendance_approval_export_rows(other_class); RAISE EXCEPTION 'cross-class export allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

 EXECUTE 'RESET ROLE';
 SELECT count(*) INTO audit_cnt FROM trainlive.audit_log WHERE class_id=c AND action='attendance.export';
 IF audit_cnt<1 THEN RAISE EXCEPTION 'attendance export audit missing'; END IF;
END $$;
ROLLBACK;
