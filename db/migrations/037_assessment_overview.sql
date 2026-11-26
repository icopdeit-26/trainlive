BEGIN;
CREATE FUNCTION trainlive.assessment_overview(p_class uuid,p_pass integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR trainlive.claim_staff() IS NULL OR NOT trainlive.staff_scope(p_class) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_pass IS NULL OR p_pass NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'invalid passing grade' USING ERRCODE='22023'; END IF;
 WITH scores AS (
 SELECT r.participant_id,i.item_key,round(100.0*count(*) FILTER (WHERE r.answer_json->'answers'->>((q.ordinality-1)::int)=q.question->>'correct')/NULLIF(count(*),0))::int AS score
 FROM trainlive.class_item i JOIN trainlive.response r ON r.class_id=i.class_id AND r.class_item_id=i.id
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(i.payload->'questions')='array' THEN i.payload->'questions' ELSE '[]'::jsonb END) WITH ORDINALITY AS q(question,ordinality)
 WHERE i.class_id=p_class AND i.type='test' AND i.item_key IN ('PRE','POST') AND i.state IN ('closed','revealed') AND r.participant_id IS NOT NULL
 GROUP BY r.participant_id,i.item_key
 ), paired AS (
 SELECT p.id,max(s.score) FILTER(WHERE s.item_key='PRE') AS pre,max(s.score) FILTER(WHERE s.item_key='POST') AS post
 FROM trainlive.participant p LEFT JOIN scores s ON s.participant_id=p.id WHERE p.class_id=p_class GROUP BY p.id
 )
 SELECT jsonb_build_object('classId',p_class,'passingGrade',p_pass,'joined',count(*),'preSubmitted',count(pre),'postSubmitted',count(post),'paired',count(*) FILTER(WHERE pre IS NOT NULL AND post IS NOT NULL),'passed',count(*) FILTER(WHERE post>=p_pass),'preMean',round(avg(pre),1),'postMean',round(avg(post),1),'pairedGain',round(avg(post-pre),1),'passRateEnrolled',round(100.0*count(*) FILTER(WHERE post>=p_pass)/NULLIF(count(*),0),1),'passRateSubmitted',round(100.0*count(*) FILTER(WHERE post>=p_pass)/NULLIF(count(post),0),1)) INTO result FROM paired;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.assessment_overview(uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.assessment_overview(uuid,integer) TO trainlive_app;
COMMIT;
