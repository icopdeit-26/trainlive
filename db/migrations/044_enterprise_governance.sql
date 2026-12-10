BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('governance.read');
INSERT INTO trainlive.enterprise_role_permission VALUES ('platform_super_admin','governance.read'),('tenant_admin','governance.read'),('auditor','governance.read');
CREATE FUNCTION trainlive.enterprise_governance_overview(p_class uuid,p_from date,p_to date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF p_class IS NULL OR NOT trainlive.has_enterprise_permission(p_class,'governance.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>92 THEN RAISE EXCEPTION 'invalid period' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH scoped_classes AS (SELECT c.id FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE p.organization_id=org),
 events AS (
 SELECT a.id,a.class_id,a.actor_role,a.action,a.at FROM trainlive.audit_log a JOIN scoped_classes c ON c.id=a.class_id
 WHERE a.at >= (p_from::timestamp AT TIME ZONE 'Asia/Jakarta') AND a.at < ((p_to+1)::timestamp AT TIME ZONE 'Asia/Jakarta')
 ), assignments AS (
 SELECT a.staff_id,a.role_code,a.granted_at,(SELECT count(*) FROM trainlive.enterprise_role_permission r WHERE r.role_code=a.role_code) AS permission_count,
 EXISTS(SELECT 1 FROM trainlive.class_staff s JOIN scoped_classes c ON c.id=s.class_id WHERE s.user_id=a.staff_id) AS has_class_assignment
 FROM trainlive.enterprise_tenant_staff_role a WHERE a.organization_id=org
 ), staff_access AS (
 SELECT u.id,u.display_name,u.is_super_admin,count(DISTINCT s.class_id) AS assigned_classes
 FROM trainlive.staff_user u JOIN trainlive.class_staff s ON s.user_id=u.id JOIN scoped_classes c ON c.id=s.class_id GROUP BY u.id,u.display_name,u.is_super_admin
 )
 SELECT jsonb_build_object('classId',p_class,'from',p_from,'to',p_to,'organization',(SELECT name FROM trainlive.organization WHERE id=org),
 'totals',jsonb_build_object('auditEvents',(SELECT count(*) FROM events),'roleAssignments',(SELECT count(*) FROM assignments),'staffWithClassAccess',(SELECT count(*) FROM staff_access),'superAdminsWithClassAccess',(SELECT count(*) FROM staff_access WHERE is_super_admin),'rolesWithoutClassAssignment',(SELECT count(*) FROM assignments WHERE NOT has_class_assignment)),
 'actionCounts',COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.events DESC,x.action) FROM (SELECT action,count(*) AS events FROM events GROUP BY action) x),'[]'::jsonb),
 'recentEvents',COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.at DESC,x.id DESC) FROM (SELECT id,class_id,actor_role,action,at FROM events ORDER BY at DESC,id DESC LIMIT 200) x),'[]'::jsonb),
 'accessReview',COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.display_name,x.id) FROM staff_access x),'[]'::jsonb),
 'roleAssignments',COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.role_code,x.staff_id) FROM assignments x),'[]'::jsonb))
 INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_governance_overview(uuid,date,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_governance_overview(uuid,date,date) TO trainlive_app;
COMMIT;
