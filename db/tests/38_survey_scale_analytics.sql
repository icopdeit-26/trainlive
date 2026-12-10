BEGIN;
DO $$
DECLARE c uuid; item uuid; staff uuid; learner uuid; n integer; result jsonb; metric jsonb;
BEGIN
 SELECT id INTO c FROM trainlive.class_session WHERE batch_no='A' LIMIT 1;
 SELECT id INTO item FROM trainlive.class_item WHERE class_id=c AND item_key='EVAL' AND type='survey';
 IF c IS NULL OR item IS NULL THEN RAISE EXCEPTION 'fixture missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name) VALUES('ph48@example.invalid','Survey reviewer') RETURNING id INTO staff;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(c,staff,'observer');
 UPDATE trainlive.class_item SET state='closed',hidden=false WHERE id=item;
 FOR n IN 1..5 LOOP
 INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES(c,'PH48 synthetic '||n,'CI',now()) RETURNING id INTO learner;
 INSERT INTO trainlive.response(class_id,class_item_id,participant_id,answer_json) VALUES(c,item,learner,
 CASE n WHEN 1 THEN '{"answers":[5,5,5]}'::jsonb WHEN 2 THEN '{"answers":[4,4,4]}'::jsonb WHEN 3 THEN '{"answers":[3,99,3]}'::jsonb WHEN 4 THEN '{"answers":["5",0,null]}'::jsonb ELSE '{"answers":[-1,99,"private-text"]}'::jsonb END);
 END LOOP;
 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',c::text,true),set_config('trainlive.staff_id',staff::text,true);
 result:=trainlive.training_evaluation_overview(c);
 SELECT x INTO metric FROM jsonb_array_elements(result->'reaction') s CROSS JOIN LATERAL jsonb_array_elements(s->'scaleQuestions') x WHERE s->>'id'=item::text AND x->>'position'='1';
 IF metric IS NULL OR (metric->>'validCount')::int IS DISTINCT FROM 3 OR (metric->>'mean')::numeric IS DISTINCT FROM 4 OR (metric->>'indexPct')::numeric IS DISTINCT FROM 80 THEN RAISE EXCEPTION 'scale aggregation incorrect'; END IF;
 SELECT x INTO metric FROM jsonb_array_elements(result->'reaction') s CROSS JOIN LATERAL jsonb_array_elements(s->'scaleQuestions') x WHERE s->>'id'=item::text AND x->>'position'='2';
 IF metric IS NULL OR (metric->>'validCount')::int IS DISTINCT FROM 2 OR metric->>'mean' IS NOT NULL OR metric->>'indexPct' IS NOT NULL THEN RAISE EXCEPTION 'small sample not suppressed'; END IF;
 IF result::text LIKE '%private-text%' OR result::text LIKE '%PH48 synthetic%' THEN RAISE EXCEPTION 'privacy failure'; END IF;
END $$;
ROLLBACK;
