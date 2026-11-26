BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('reporting.read');
INSERT INTO trainlive.enterprise_role_permission VALUES
 ('platform_super_admin','reporting.read'),('tenant_admin','reporting.read'),('hrd','reporting.read'),('corporate_university','reporting.read'),('executive','reporting.read'),('auditor','reporting.read');
CREATE FUNCTION trainlive.enterprise_training_report(p_class uuid,p_from date,p_to date,p_program uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF p_class IS NULL OR NOT trainlive.has_enterprise_permission(p_class,'reporting.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>366 THEN RAISE EXCEPTION 'invalid period' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL OR (p_program IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trainlive.program p WHERE p.id=p_program AND p.organization_id=org)) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH selected AS (
 SELECT c.id,c.program_id,c.status,c.capacity FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id
 WHERE p.organization_id=org AND (p_program IS NULL OR c.program_id=p_program)
 AND c.start_at >= (p_from::timestamp AT TIME ZONE 'Asia/Jakarta') AND c.start_at < ((p_to+1)::timestamp AT TIME ZONE 'Asia/Jakarta')
 ), scores AS (
 SELECT i.class_id,r.participant_id,i.item_key,round(100.0*count(*) FILTER(WHERE r.answer_json->'answers'->>((q.ordinality-1)::int)=q.question->>'correct')/NULLIF(count(*),0))::int AS score
 FROM selected c JOIN trainlive.class_item i ON i.class_id=c.id JOIN trainlive.response r ON r.class_id=c.id AND r.class_item_id=i.id
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(i.payload->'questions')='array' THEN i.payload->'questions' ELSE '[]'::jsonb END) WITH ORDINALITY q(question,ordinality)
 WHERE i.type='test' AND i.item_key IN ('PRE','POST') AND i.state IN ('closed','revealed') AND r.participant_id IS NOT NULL
 GROUP BY i.class_id,r.participant_id,i.item_key
 ), paired AS (
 SELECT p.class_id,p.id,max(s.score) FILTER(WHERE s.item_key='PRE') AS pre,max(s.score) FILTER(WHERE s.item_key='POST') AS post
 FROM selected c JOIN trainlive.participant p ON p.class_id=c.id LEFT JOIN scores s ON s.class_id=c.id AND s.participant_id=p.id GROUP BY p.class_id,p.id
 ), assessment AS (
 SELECT class_id,count(*) AS joined,count(pre) AS pre_submitted,count(post) AS post_submitted,count(*) FILTER(WHERE post>=75) AS passed,count(*) FILTER(WHERE pre IS NOT NULL AND post IS NOT NULL) AS paired_count,COALESCE(sum(post-pre),0) AS gain_sum FROM paired GROUP BY class_id
 ), class_metrics AS (
 SELECT c.*,COALESCE(a.joined,0) AS joined,COALESCE(a.pre_submitted,0) AS pre_submitted,COALESCE(a.post_submitted,0) AS post_submitted,COALESCE(a.passed,0) AS passed,COALESCE(a.paired_count,0) AS paired_count,COALESCE(a.gain_sum,0) AS gain_sum,
 (SELECT count(*) FROM trainlive.worksheet_submission s WHERE s.class_id=c.id AND s.status='submitted') AS worksheet_submitted,
 (SELECT count(*) FROM trainlive.worksheet_review r JOIN trainlive.worksheet_submission s ON s.class_id=r.class_id AND s.id=r.submission_id WHERE r.class_id=c.id AND s.status='submitted') AS worksheet_reviewed,
 (SELECT count(*) FROM trainlive.completion_certificate k WHERE k.class_id=c.id AND k.status='issued') AS certificates_issued,
 (SELECT count(*) FROM trainlive.response r JOIN trainlive.class_item i ON i.class_id=r.class_id AND i.id=r.class_item_id WHERE r.class_id=c.id AND i.type='survey' AND i.state IN ('closed','revealed') AND NOT i.hidden) AS survey_responses,
 (SELECT count(*) FROM trainlive.followup f WHERE f.class_id=c.id AND f.completed_at IS NOT NULL) AS followups_completed
 FROM selected c LEFT JOIN assessment a ON a.class_id=c.id
 ), portfolio AS (
 SELECT m.program_id,p.title,count(*) AS classes,count(*) FILTER(WHERE m.status IN ('closed','archived')) AS completed_classes,sum(m.capacity) AS capacity,sum(m.joined) AS joined,sum(m.pre_submitted) AS pre_submitted,sum(m.post_submitted) AS post_submitted,sum(m.passed) AS passed,sum(m.paired_count) AS paired_count,sum(m.gain_sum) AS gain_sum,sum(m.worksheet_submitted) AS worksheet_submitted,sum(m.worksheet_reviewed) AS worksheet_reviewed,sum(m.certificates_issued) AS certificates_issued,sum(m.survey_responses) AS survey_responses,sum(m.followups_completed) AS followups_completed
 FROM class_metrics m JOIN trainlive.program p ON p.id=m.program_id GROUP BY m.program_id,p.title
 )
 SELECT jsonb_build_object('classId',p_class,'organization',(SELECT name FROM trainlive.organization WHERE id=org),'from',p_from,'to',p_to,'programId',p_program,
 'programs',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title) ORDER BY p.title,p.id) FROM trainlive.program p WHERE p.organization_id=org),'[]'::jsonb),
 'portfolio',COALESCE((SELECT jsonb_agg(to_jsonb(x)||jsonb_build_object('paired_gain',round(x.gain_sum::numeric/NULLIF(x.paired_count,0),1),'pass_rate_enrolled',round(100.0*x.passed/NULLIF(x.joined,0),1)) ORDER BY x.title,x.program_id) FROM portfolio x),'[]'::jsonb),
 'totals',jsonb_build_object('classes',count(*),'completedClasses',count(*) FILTER(WHERE status IN ('closed','archived')),'capacity',COALESCE(sum(capacity),0),'joined',COALESCE(sum(joined),0),'preSubmitted',COALESCE(sum(pre_submitted),0),'postSubmitted',COALESCE(sum(post_submitted),0),'passed',COALESCE(sum(passed),0),'paired',COALESCE(sum(paired_count),0),'pairedGain',round(sum(gain_sum)::numeric/NULLIF(sum(paired_count),0),1),'passRateEnrolled',round(100.0*sum(passed)/NULLIF(sum(joined),0),1),'worksheetSubmitted',COALESCE(sum(worksheet_submitted),0),'worksheetReviewed',COALESCE(sum(worksheet_reviewed),0),'certificatesIssued',COALESCE(sum(certificates_issued),0),'surveyResponses',COALESCE(sum(survey_responses),0),'followupsCompleted',COALESCE(sum(followups_completed),0)))
 INTO result FROM class_metrics;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_training_report(uuid,date,date,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_training_report(uuid,date,date,uuid) TO trainlive_app;
COMMIT;
