BEGIN;
DO $$
DECLARE c uuid; other_class uuid; staff uuid; learner uuid; baseline jsonb; result jsonb; source_id uuid;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO other_class FROM trainlive.class_session WHERE batch_no='B' LIMIT 1;
 IF c IS NULL OR other_class IS NULL THEN RAISE EXCEPTION 'fixtures missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('m13-staff@example.invalid','Gamification observer') RETURNING id INTO staff;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,staff,'observer');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'M13 synthetic learner','CI',now()) RETURNING id INTO learner;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',staff::text,true);
 baseline:=trainlive.gamification_overview(c);
 EXECUTE 'RESET ROLE';
 source_id:=gen_random_uuid();
 INSERT INTO trainlive.point_ledger(class_id,participant_id,points,reason,source_ref,event_key) VALUES(c,learner,10,'quiz_correct',source_id,'m13-ci-event');
 BEGIN INSERT INTO trainlive.point_ledger(class_id,participant_id,points,reason,source_ref,event_key) VALUES(c,learner,10,'quiz_correct',source_id,'m13-ci-event'); RAISE EXCEPTION 'duplicate reward allowed'; EXCEPTION WHEN unique_violation THEN NULL; END;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 result:=trainlive.gamification_overview(c);
 IF (result->>'totalPoints')::bigint<>(baseline->>'totalPoints')::bigint+10 OR (result->>'engaged')::bigint<>(baseline->>'engaged')::bigint+1 OR (result->>'awardEvents')::bigint<>(baseline->>'awardEvents')::bigint+1 THEN RAISE EXCEPTION 'reward aggregation incorrect'; END IF;
 IF result::text LIKE '%M13 synthetic learner%' THEN RAISE EXCEPTION 'identity disclosed'; END IF;
 BEGIN PERFORM trainlive.gamification_overview(other_class); RAISE EXCEPTION 'cross class allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id','',true),set_config('trainlive.participant_id',learner::text,true);
 BEGIN PERFORM trainlive.gamification_overview(c); RAISE EXCEPTION 'participant analytics allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO trainlive.point_ledger(class_id,participant_id,points,reason,source_ref,event_key) VALUES(c,learner,20,'quiz_correct',source_id,'m13-forged'); RAISE EXCEPTION 'participant award allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
