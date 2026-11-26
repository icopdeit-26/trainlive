BEGIN;
DO $$
DECLARE c uuid; other_class uuid; staff uuid; learner uuid; pre_id uuid; post_id uuid; result jsonb; baseline jsonb;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO other_class FROM trainlive.class_session WHERE batch_no='B' LIMIT 1;
 IF c IS NULL OR other_class IS NULL THEN RAISE EXCEPTION 'fixtures missing'; END IF;
 SELECT id INTO pre_id FROM trainlive.class_item WHERE class_id=c AND item_key='PRE';
 SELECT id INTO post_id FROM trainlive.class_item WHERE class_id=c AND item_key='POST';
 IF pre_id IS NULL OR post_id IS NULL THEN RAISE EXCEPTION 'assessment fixtures missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('m12-staff@example.invalid','Assessment observer') RETURNING id INTO staff;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,staff,'observer');
 UPDATE trainlive.class_item SET state='closed' WHERE id IN (pre_id,post_id);
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',staff::text,true);
 baseline:=trainlive.assessment_overview(c,75);
 EXECUTE 'RESET ROLE';
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'M12 synthetic learner','CI',now()) RETURNING id INTO learner;
 INSERT INTO trainlive.response(class_id,class_item_id,participant_id,answer_json)
 SELECT c,i.id,learner,jsonb_build_object('answers',(SELECT jsonb_agg(CASE WHEN i.id=post_id THEN q.value->>'correct' ELSE 'Z' END ORDER BY q.ordinality) FROM jsonb_array_elements(i.payload->'questions') WITH ORDINALITY q(value,ordinality))) FROM trainlive.class_item i WHERE i.id IN(pre_id,post_id);
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 result:=trainlive.assessment_overview(c,75);
 IF (result->>'joined')::int<>(baseline->>'joined')::int+1 OR (result->>'paired')::int<>(baseline->>'paired')::int+1 OR (result->>'passed')::int<>(baseline->>'passed')::int+1 THEN RAISE EXCEPTION 'assessment count mismatch'; END IF;
 IF result::text LIKE '%M12 synthetic learner%' OR result ? 'answers' OR result ? 'participants' THEN RAISE EXCEPTION 'private data exposed'; END IF;
 BEGIN PERFORM trainlive.assessment_overview(c,101); RAISE EXCEPTION 'invalid grade accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM trainlive.assessment_overview(other_class,75); RAISE EXCEPTION 'cross class access allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('trainlive.staff_id','',true),set_config('trainlive.participant_id',learner::text,true);
 BEGIN PERFORM trainlive.assessment_overview(c,75); RAISE EXCEPTION 'participant aggregate access allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
