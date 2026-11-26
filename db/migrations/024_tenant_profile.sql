BEGIN;
-- M02: scoped tenant profile. No global tenant administration or suspension authority.
CREATE FUNCTION trainlive.tenant_profile(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('id',o.id,'name',o.name,'slug',o.slug,'createdAt',o.created_at,'brand',COALESCE(o.branding_json->'enterpriseProfile','{}'::jsonb),
 'programCount',(SELECT count(*) FROM trainlive.program p WHERE p.organization_id=org),
 'classCount',(SELECT count(*) FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE p.organization_id=org),
 'liveClassCount',(SELECT count(*) FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE p.organization_id=org AND c.status='live'))
 INTO result FROM trainlive.organization o WHERE o.id=org;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.save_tenant_profile(p_class uuid,p_name text,p_color text,p_tagline text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160 OR p_name ~ '[[:cntrl:]<>]' OR p_color IS NULL OR p_color !~ '^#[0-9A-Fa-f]{6}$' OR p_tagline IS NULL OR length(p_tagline)>240 OR p_tagline ~ '[[:cntrl:]<>]' THEN RAISE EXCEPTION 'invalid tenant profile' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.organization SET name=btrim(p_name),branding_json=jsonb_set(branding_json,'{enterpriseProfile}',jsonb_build_object('primaryColor',upper(p_color),'tagline',btrim(p_tagline)),true) WHERE id=org;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'super_admin',p_class,'tenant.profile.update',org::text,jsonb_build_object('fields',jsonb_build_array('name','primaryColor','tagline')));
 RETURN trainlive.tenant_profile(p_class);
END $$;
REVOKE ALL ON FUNCTION trainlive.tenant_profile(uuid),trainlive.save_tenant_profile(uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.tenant_profile(uuid),trainlive.save_tenant_profile(uuid,text,text,text) TO trainlive_app;
COMMIT;
