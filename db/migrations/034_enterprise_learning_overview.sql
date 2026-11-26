BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('learning.overview.read');
INSERT INTO trainlive.enterprise_role_permission VALUES
 ('platform_super_admin','learning.overview.read'),('tenant_admin','learning.overview.read'),('hrd','learning.overview.read'),('corporate_university','learning.overview.read'),('executive','learning.overview.read'),('auditor','learning.overview.read');
CREATE FUNCTION trainlive.enterprise_learning_overview(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'learning.overview.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH lesson_counts AS (
 SELECT course_id,count(*) AS lessons FROM trainlive.lms_lesson WHERE organization_id=org GROUP BY course_id
 ), enrollment_progress AS (
 SELECT e.course_id,e.id, count(lp.id) AS completed
 FROM trainlive.lms_enrollment e LEFT JOIN trainlive.lms_lesson_progress lp ON lp.enrollment_id=e.id AND lp.organization_id=e.organization_id AND lp.course_id=e.course_id
 WHERE e.organization_id=org GROUP BY e.course_id,e.id
 ), metrics AS (
 SELECT c.id,c.code,c.title,c.status,c.delivery_mode AS mode,p.title AS program,
 COALESCE(l.lessons,0) AS lessons,count(e.id) AS enrollments,
 count(e.id) FILTER(WHERE l.lessons>0 AND e.completed=l.lessons) AS completed,
 (SELECT count(*) FROM trainlive.training_need n WHERE n.organization_id=org AND n.program_id=c.program_id AND n.status='planned') AS planned_needs
 FROM trainlive.lms_course c JOIN trainlive.program p ON p.id=c.program_id AND p.organization_id=org
 LEFT JOIN lesson_counts l ON l.course_id=c.id LEFT JOIN enrollment_progress e ON e.course_id=c.id
 WHERE c.organization_id=org GROUP BY c.id,c.code,c.title,c.status,c.delivery_mode,c.program_id,p.title,l.lessons
 )
 SELECT jsonb_build_object('organization',(SELECT name FROM trainlive.organization WHERE id=org),
 'courses',COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.title,m.id),'[]'::jsonb),
 'totals',jsonb_build_object('courses',count(*),'published',count(*) FILTER(WHERE status='published'),'enrollments',COALESCE(sum(enrollments),0),'completed',COALESCE(sum(completed),0))) INTO result FROM metrics m;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_learning_overview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_learning_overview(uuid) TO trainlive_app;
COMMIT;
