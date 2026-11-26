BEGIN;
CREATE OR REPLACE FUNCTION trainlive.training_evaluation_overview(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR trainlive.claim_staff() IS NULL OR NOT trainlive.staff_scope(p_class) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH roster AS (SELECT count(*) AS joined FROM trainlive.participant WHERE class_id=p_class),
 surveys AS (
 SELECT i.id,i.item_key,COALESCE(i.payload->>'title',i.item_key) AS title,count(r.id) AS responses
 FROM trainlive.class_item i LEFT JOIN trainlive.response r ON r.class_id=i.class_id AND r.class_item_id=i.id
 WHERE i.class_id=p_class AND i.type='survey' AND i.state IN ('closed','revealed') AND NOT i.hidden
 GROUP BY i.id,i.item_key,i.payload
 ), scale_questions AS (
 SELECT i.id AS item_id,q.ordinality AS position,COALESCE(q.question->>'q','Question '||q.ordinality) AS label,
 CASE WHEN q.question->>'scale' ~ '^[1-9][0-9]?
 SELECT count(*) AS reviewed,round(avg(r.score),1) AS mean_score
 FROM trainlive.worksheet_review r JOIN trainlive.worksheet_submission s ON s.class_id=r.class_id AND s.id=r.submission_id
 WHERE r.class_id=p_class AND s.status='submitted'
 ), stages AS (
 SELECT stage,ord FROM unnest(ARRAY['h1','h7','h30','h60']) WITH ORDINALITY AS x(stage,ord)
 ), followup_counts AS (
 SELECT t.stage,t.ord,count(f.id) AS records,count(f.id) FILTER(WHERE f.sent_at IS NOT NULL) AS sent,count(f.id) FILTER(WHERE f.completed_at IS NOT NULL) AS completed
 FROM stages t LEFT JOIN trainlive.followup f ON f.class_id=p_class AND f.stage=t.stage GROUP BY t.stage,t.ord
 )
 SELECT jsonb_build_object('classId',p_class,'joined',r.joined,'reaction',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.id,'key',s.item_key,'title',s.title,'responses',s.responses,'scaleQuestions',COALESCE((SELECT jsonb_agg(jsonb_build_object('position',q.position,'label',q.label,'scale',q.scale,'validCount',q.valid_count,'mean',CASE WHEN q.valid_count>=3 THEN q.mean ELSE NULL END,'indexPct',CASE WHEN q.valid_count>=3 THEN q.index_pct ELSE NULL END) ORDER BY q.position) FROM question_metrics q WHERE q.item_id=s.id),'[]'::jsonb),'responsePct',round(100.0*s.responses/NULLIF(r.joined,0),1)) ORDER BY s.item_key) FROM surveys s),'[]'::jsonb),
 'learning',trainlive.assessment_overview(p_class,75),'practice',jsonb_build_object('reviewed',p.reviewed,'meanScore',p.mean_score),
 'behavior',COALESCE((SELECT jsonb_agg(jsonb_build_object('stage',f.stage,'records',f.records,'sent',f.sent,'completed',f.completed,'completionPct',round(100.0*f.completed/NULLIF(f.records,0),1)) ORDER BY f.ord) FROM followup_counts f),'[]'::jsonb),
 'results',jsonb_build_object('status','not_measured','note','Business outcomes require independent evidence.')) INTO result FROM roster r CROSS JOIN practice p;
 RETURN result;
END $$;
 THEN (q.question->>'scale')::integer END AS scale
 FROM trainlive.class_item i JOIN surveys s ON s.id=i.id
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(i.payload->'questions')='array' THEN i.payload->'questions' ELSE '[]'::jsonb END) WITH ORDINALITY q(question,ordinality)
 WHERE jsonb_typeof(q.question->'scale')='number'
 ), numeric_answers AS (
 SELECT q.item_id,q.position,q.label,q.scale,
 CASE WHEN jsonb_typeof(r.answer_json->'answers'->((q.position-1)::int))='number'
 AND r.answer_json->'answers'->>((q.position-1)::int) ~ '^[1-9][0-9]?
 SELECT count(*) AS reviewed,round(avg(r.score),1) AS mean_score
 FROM trainlive.worksheet_review r JOIN trainlive.worksheet_submission s ON s.class_id=r.class_id AND s.id=r.submission_id
 WHERE r.class_id=p_class AND s.status='submitted'
 ), stages AS (
 SELECT stage,ord FROM unnest(ARRAY['h1','h7','h30','h60']) WITH ORDINALITY AS x(stage,ord)
 ), followup_counts AS (
 SELECT t.stage,t.ord,count(f.id) AS records,count(f.id) FILTER(WHERE f.sent_at IS NOT NULL) AS sent,count(f.id) FILTER(WHERE f.completed_at IS NOT NULL) AS completed
 FROM stages t LEFT JOIN trainlive.followup f ON f.class_id=p_class AND f.stage=t.stage GROUP BY t.stage,t.ord
 )
 SELECT jsonb_build_object('classId',p_class,'joined',r.joined,'reaction',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.id,'key',s.item_key,'title',s.title,'responses',s.responses,'responsePct',round(100.0*s.responses/NULLIF(r.joined,0),1)) ORDER BY s.item_key) FROM surveys s),'[]'::jsonb),
 'learning',trainlive.assessment_overview(p_class,75),'practice',jsonb_build_object('reviewed',p.reviewed,'meanScore',p.mean_score),
 'behavior',COALESCE((SELECT jsonb_agg(jsonb_build_object('stage',f.stage,'records',f.records,'sent',f.sent,'completed',f.completed,'completionPct',round(100.0*f.completed/NULLIF(f.records,0),1)) ORDER BY f.ord) FROM followup_counts f),'[]'::jsonb),
 'results',jsonb_build_object('status','not_measured','note','Business outcomes require independent evidence.')) INTO result FROM roster r CROSS JOIN practice p;
 RETURN result;
END $$;

 THEN (r.answer_json->'answers'->>((q.position-1)::int))::integer END AS value
 FROM scale_questions q LEFT JOIN trainlive.response r ON r.class_id=p_class AND r.class_item_id=q.item_id
 WHERE q.scale BETWEEN 2 AND 10
 ), question_metrics AS (
 SELECT item_id,position,label,scale,count(value) FILTER(WHERE value BETWEEN 1 AND scale) AS valid_count,
 round(avg(value) FILTER(WHERE value BETWEEN 1 AND scale),2) AS mean,
 round(100.0*avg(value::numeric/scale) FILTER(WHERE value BETWEEN 1 AND scale),1) AS index_pct
 FROM numeric_answers GROUP BY item_id,position,label,scale
 ), practice AS (
 SELECT count(*) AS reviewed,round(avg(r.score),1) AS mean_score
 FROM trainlive.worksheet_review r JOIN trainlive.worksheet_submission s ON s.class_id=r.class_id AND s.id=r.submission_id
 WHERE r.class_id=p_class AND s.status='submitted'
 ), stages AS (
 SELECT stage,ord FROM unnest(ARRAY['h1','h7','h30','h60']) WITH ORDINALITY AS x(stage,ord)
 ), followup_counts AS (
 SELECT t.stage,t.ord,count(f.id) AS records,count(f.id) FILTER(WHERE f.sent_at IS NOT NULL) AS sent,count(f.id) FILTER(WHERE f.completed_at IS NOT NULL) AS completed
 FROM stages t LEFT JOIN trainlive.followup f ON f.class_id=p_class AND f.stage=t.stage GROUP BY t.stage,t.ord
 )
 SELECT jsonb_build_object('classId',p_class,'joined',r.joined,'reaction',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.id,'key',s.item_key,'title',s.title,'responses',s.responses,'responsePct',round(100.0*s.responses/NULLIF(r.joined,0),1)) ORDER BY s.item_key) FROM surveys s),'[]'::jsonb),
 'learning',trainlive.assessment_overview(p_class,75),'practice',jsonb_build_object('reviewed',p.reviewed,'meanScore',p.mean_score),
 'behavior',COALESCE((SELECT jsonb_agg(jsonb_build_object('stage',f.stage,'records',f.records,'sent',f.sent,'completed',f.completed,'completionPct',round(100.0*f.completed/NULLIF(f.records,0),1)) ORDER BY f.ord) FROM followup_counts f),'[]'::jsonb),
 'results',jsonb_build_object('status','not_measured','note','Business outcomes require independent evidence.')) INTO result FROM roster r CROSS JOIN practice p;
 RETURN result;
END $$;
COMMIT;
