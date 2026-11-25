BEGIN;
-- Metadata management only: assignments do not grant application permissions.
CREATE FUNCTION trainlive.enterprise_workspace(p_class uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('organization',o.name,'roles',(SELECT jsonb_agg(jsonb_build_object('code',r.code,'scope',r.scope) ORDER BY r.code) FROM trainlive.enterprise_role r),
 'staff',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',u.id,'name',u.display_name,'roles',COALESCE((SELECT jsonb_agg(a.role_code ORDER BY a.role_code) FROM trainlive.enterprise_tenant_staff_role a WHERE a.organization_id=org AND a.staff_id=u.id),'[]'::jsonb)) ORDER BY u.display_name),'[]'::jsonb) FROM trainlive.class_staff s JOIN trainlive.staff_user u ON u.id=s.user_id WHERE s.class_id=p_class AND NOT u.is_super_admin AND u.id<>trainlive.claim_staff()),
 'programCount',(SELECT count(*) FROM trainlive.program p WHERE p.organization_id=org),
 'classCount',(SELECT count(*) FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE p.organization_id=org)) INTO result FROM trainlive.organization o WHERE o.id=org;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.enterprise_change_assignment(p_class uuid,p_staff uuid,p_role text,p_action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; changed integer;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_staff IS NULL OR p_staff=trainlive.claim_staff() OR NOT EXISTS(SELECT 1 FROM trainlive.class_staff s JOIN trainlive.staff_user u ON u.id=s.user_id WHERE s.class_id=p_class AND s.user_id=p_staff AND NOT u.is_super_admin) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_role IS NULL OR p_role NOT IN ('tenant_admin','program_admin','training_coordinator','hrd','corporate_university','content_developer','content_reviewer','executive','auditor') OR p_action IS NULL OR p_action NOT IN ('assign','revoke') THEN RAISE EXCEPTION 'invalid assignment' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action='assign' THEN
 INSERT INTO trainlive.enterprise_tenant_staff_role(organization_id,staff_id,role_code,granted_by) VALUES(org,p_staff,p_role,trainlive.claim_staff()) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM trainlive.enterprise_tenant_staff_role WHERE organization_id=org AND staff_id=p_staff AND role_code=p_role; END IF;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed>0 THEN INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'super_admin',p_class,'enterprise.role.'||p_action,p_staff::text,jsonb_build_object('role',p_role,'organizationId',org)); END IF;
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_workspace(uuid),trainlive.enterprise_change_assignment(uuid,uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_workspace(uuid),trainlive.enterprise_change_assignment(uuid,uuid,text,text) TO trainlive_app;
COMMIT;
