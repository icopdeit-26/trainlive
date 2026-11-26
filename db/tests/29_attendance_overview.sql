BEGIN;
DO $$
DECLARE c uuid; other_class uuid; staff uuid; learner uuid; result jsonb; row_data jsonb; base_time timestamptz:=date_trunc('minute',now())-interval '10 minutes';
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO other_class FROM trainlive.class_session WHERE batch_no='B' LIMIT 1;
 IF c IS NULL OR other_class IS NULL THEN RAISE EXCEPTION 'fixtures missing'; END IF;
 UPDATE trainlive.class_session SET start_at=base_time,end_at=base_time+interval '60 minutes' WHERE id=c;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('m14-staff@example.invalid','Attendance observer') RETURNING id INTO staff;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,staff,'observer');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'M14 synthetic learner','CI',now()) RETURNING id INTO learner;
 INSERT INTO trainlive.attendance_log(class_id,participant_id,event,at) VALUES
 (c,learner,'heartbeat',base_time-interval '1 minute'),
 (c,learner,'heartbeat',base_time+interval '1 minute'),
 (c,learner,'heartbeat',base_time+interval '1 minute 10 seconds'),
 (c,learner,'heartbeat',base_time+interval '2 minutes'),
 (c,learner,'heartbeat',base_time+interval '70 minutes');
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',staff::text,true);
 result:=trainlive.attendance_overview(c);
 SELECT x INTO row_data FROM jsonb_array_elements(result->'participants') x WHERE x->>'id'=learner::text;
 IF row_data IS NULL OR row_data->>'heartbeatEvents'<>'3' OR row_data->>'observedMinutes'<>'2' THEN RAISE EXCEPTION 'heartbeat deduplication or time window incorrect'; END IF;
 BEGIN PERFORM trainlive.attendance_overview(other_class); RAISE EXCEPTION 'cross class allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id','',true),set_config('trainlive.participant_id',learner::text,true);
 BEGIN PERFORM trainlive.attendance_overview(c); RAISE EXCEPTION 'participant roster access allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
