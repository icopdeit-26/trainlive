BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('operations.read');
INSERT INTO trainlive.enterprise_role_permission VALUES ('platform_super_admin','operations.read');
CREATE FUNCTION trainlive.authorize_system_operations(p_class uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
 SELECT COALESCE(p_class IS NOT NULL AND p_class=trainlive.claim_class()
 AND trainlive.can_create_class() AND trainlive.has_enterprise_permission(p_class,'operations.read'),false)
$$;
REVOKE ALL ON FUNCTION trainlive.authorize_system_operations(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.authorize_system_operations(uuid) TO trainlive_app;
COMMIT;
