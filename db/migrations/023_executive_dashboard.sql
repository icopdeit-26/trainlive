BEGIN;
CREATE FUNCTION trainlive.executive_dashboard(p_class uuid,p_from date,p_to date,p_program uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>366 THEN RAISE EXCEPTION 'invalid period' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL OR (p_program IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trainlive.program WHERE id=p_program AND organization_id=org)) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH selected AS (
 SELECT c.id,c.name,c.status,c.start_at,c.capacity,c.program_id,p.title
 FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id
 WHERE p.organization_id=org AND (p_program IS NULL OR p.id=p_program)
 AND c.start_at >= (p_from::timestamp AT TIME ZONE 'Asia/Jakarta')
 AND c.start_at < ((p_to+1)::timestamp AT TIME ZONE 'Asia/Jakarta')
 ), metrics AS (
 SELECT s.*, (SELECT count(*) FROM trainlive.participant t WHERE t.class_id=s.id) AS participants,
 (SELECT count(*) FROM trainlive.response r WHERE r.class_id=s.id AND r.is_correct IS NOT NULL) AS graded,
 (SELECT count(*) FROM trainlive.response r WHERE r.class_id=s.id AND r.is_correct IS TRUE) AS correct,
 (SELECT count(*) FROM trainlive.worksheet_submission w WHERE w.class_id=s.id AND w.status='submitted') AS submissions
 FROM selected s
 )
 SELECT jsonb_build_object(
 'organization',(SELECT name FROM trainlive.organization WHERE id=org),
 'programs',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title) ORDER BY p.title),'[]'::jsonb) FROM trainlive.program p WHERE p.organization_id=org),
 'kpi',jsonb_build_object('classes',count(*),'live',count(*) FILTER(WHERE status='live'),'closed',count(*) FILTER(WHERE status IN ('closed','archived')),'participants',COALESCE(sum(participants),0),'capacity',COALESCE(sum(capacity),0),'graded',COALESCE(sum(graded),0),'correct',COALESCE(sum(correct),0),'submissions',COALESCE(sum(submissions),0)),
 'byProgram',(SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.title),'[]'::jsonb) FROM (SELECT program_id AS id,title,count(*) AS classes,sum(participants) AS participants FROM metrics GROUP BY program_id,title) q),
 'recentClasses',(SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.start_at DESC,q.id),'[]'::jsonb) FROM (SELECT id,name,title,status,start_at,capacity,participants,graded,correct,submissions FROM metrics ORDER BY start_at DESC,id LIMIT 100) q)
 ) INTO result FROM metrics;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.executive_dashboard(uuid,date,date,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.executive_dashboard(uuid,date,date,uuid) TO trainlive_app;
COMMIT;
