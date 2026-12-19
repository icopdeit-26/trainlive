BEGIN;
-- Function privilege hardening: the web role inherits trainlive_app, so keep
-- the explicit application grant while removing the unnecessary PUBLIC grant.
REVOKE EXECUTE ON FUNCTION trainlive.assigned(uuid,text[]) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a
    WHERE n.nspname='trainlive'
      AND p.proname='assigned'
      AND p.prosecdef
      AND a.grantee=0
      AND a.privilege_type='EXECUTE'
  ) THEN
    RAISE EXCEPTION 'trainlive.assigned still has PUBLIC EXECUTE';
  END IF;

  IF NOT has_function_privilege('trainlive_app','trainlive.assigned(uuid,text[])','EXECUTE') THEN
    RAISE EXCEPTION 'trainlive_app lost EXECUTE on trainlive.assigned';
  END IF;
END
$$;
COMMIT;
