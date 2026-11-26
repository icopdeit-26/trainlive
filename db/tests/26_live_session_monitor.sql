BEGIN;
DO $$
DECLARE c uuid; other_class uuid; staff uuid; outsider uuid; learner uuid; old_learner uuid; result jsonb; joined_count bigint; recent_count bigint; visible_count bigint;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO other_class FROM trainlive.class_session WHERE batch_no='B' LIMIT 1;
 IF c IS NULL OR other_class IS NULL THEN RAISE EXCEPTION 'fixtures missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('m11-staff@example.invalid','M11 Staff') RETURNING id INTO staff;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('m11-outsider@example.invalid','M11 Outsider') RETURNING id INTO outsider;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,staff,'observer'),(other_class,outsider,'facilitator');
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at,last_seen_at) VALUES(c,'Synthetic recent learner','CI',now(),now()) RETURNING id INTO learner;
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at,last_seen_at) VALUES(c,'Synthetic old learner','CI',now(),now()-interval '10 minutes') RETURNING id INTO old_learner;
 SELECT count(*),count(*) FILTER(WHERE last_seen_at>=now()-interval '90 seconds') INTO joined_count,recent_count FROM trainlive.participant WHERE class_id=c;
 SELECT count(*) INTO visible_count FROM trainlive.class_item WHERE class_id=c AND NOT hidden;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',staff::text,true);
 result:=trainlive.live_session_monitor(c);
 IF result->>'classId'<>c::text OR (result->>'joined')::bigint<>joined_count OR (result->>'recentlySeen')::bigint<>recent_count OR jsonb_array_length(result->'items')<>visible_count THEN RAISE EXCEPTION 'monitor counts mismatch'; END IF;
 IF result::text LIKE '%Synthetic recent learner%' OR result::text LIKE '%Synthetic old learner%' OR EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x ? 'payload' OR x ? 'correct' OR x ? 'answer_json') THEN RAISE EXCEPTION 'sensitive monitor data'; END IF;
 BEGIN PERFORM trainlive.live_session_monitor(other_class); RAISE EXCEPTION 'cross class read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id',outsider::text,true);
 BEGIN PERFORM trainlive.live_session_monitor(c); RAISE EXCEPTION 'unassigned staff allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id','',true),set_config('trainlive.participant_id',learner::text,true);
 BEGIN PERFORM trainlive.live_session_monitor(c); RAISE EXCEPTION 'participant monitor access allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
