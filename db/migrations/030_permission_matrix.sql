BEGIN;
-- A tenant-scoped permission catalog view; never exposes other tenants' staff or grants.
CREATE FUNCTION trainlive.enterprise_permission_matrix(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'permission.read') THEN
  RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_build_object(
 'permissions',(SELECT COALESCE(jsonb_agg(code ORDER BY code),'[]'::jsonb) FROM trainlive.enterprise_permission),
 'roles',(SELECT COALESCE(jsonb_agg(jsonb_build_object('code',r.code,'scope',r.scope,'permissions',
 COALESCE((SELECT jsonb_agg(p.permission_code ORDER BY p.permission_code) FROM trainlive.enterprise_role_permission p WHERE p.role_code=r.code),'[]'::jsonb)) ORDER BY r.code),'[]'::jsonb) FROM trainlive.enterprise_role r),
 'effective',trainlive.enterprise_capabilities(p_class)
 ) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_permission_matrix(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_permission_matrix(uuid) TO trainlive_app;
COMMIT;
