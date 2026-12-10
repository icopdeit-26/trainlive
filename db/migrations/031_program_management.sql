BEGIN;
INSERT INTO trainlive.enterprise_permission(code) VALUES('program.read'),('program.create'),('program.update');
INSERT INTO trainlive.enterprise_role_permission(role_code,permission_code)
 SELECT 'platform_super_admin',code FROM trainlive.enterprise_permission WHERE code IN ('program.read','program.create','program.update');
INSERT INTO trainlive.enterprise_role_permission VALUES
 ('tenant_admin','program.read'),('tenant_admin','program.create'),('tenant_admin','program.update'),
 ('corporate_university','program.read'),('corporate_university','program.create'),('corporate_university','program.update'),
 ('hrd','program.read'),('executive','program.read'),('auditor','program.read');
CREATE FUNCTION trainlive.enterprise_programs(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'program.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('organization',o.name,'programs',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'code',p.code,'title',p.title,'description',COALESCE(p.description,''),'publishedVersions',(SELECT count(*) FROM trainlive.content_version v WHERE v.program_id=p.id AND v.status='published'),'classCount',(SELECT count(*) FROM trainlive.class_session c WHERE c.program_id=p.id)) ORDER BY p.title,p.id) FROM trainlive.program p WHERE p.organization_id=org),'[]'::jsonb)) INTO result FROM trainlive.organization o WHERE o.id=org;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.enterprise_save_program(p_class uuid,p_id uuid,p_code text,p_title text,p_description text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,CASE WHEN p_id IS NULL THEN 'program.create' ELSE 'program.update' END) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_code IS NULL OR p_code !~ '^[A-Z][A-Z0-9_-]{2,31}$' OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 3 AND 160 OR p_title ~ '[[:cntrl:]<>]' OR p_description IS NULL OR length(p_description)>2000 THEN RAISE EXCEPTION 'invalid program' USING ERRCODE='22023'; END IF;
 IF p_id IS NULL THEN
 INSERT INTO trainlive.program(organization_id,code,title,description) VALUES(org,p_code,btrim(p_title),p_description) RETURNING id INTO result;
 ELSE
 UPDATE trainlive.program SET title=btrim(p_title),description=p_description WHERE id=p_id AND organization_id=org AND code=p_code RETURNING id INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'program not editable' USING ERRCODE='42501'; END IF;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),CASE WHEN trainlive.can_create_class() THEN 'super_admin' ELSE 'delegated_staff' END,p_class,CASE WHEN p_id IS NULL THEN 'program.create' ELSE 'program.update' END,result::text,jsonb_build_object('organizationId',org,'code',p_code));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_programs(uuid),trainlive.enterprise_save_program(uuid,uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_programs(uuid),trainlive.enterprise_save_program(uuid,uuid,text,text,text) TO trainlive_app;
COMMIT;
