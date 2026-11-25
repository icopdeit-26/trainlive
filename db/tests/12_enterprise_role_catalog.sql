BEGIN;
DO $$ BEGIN
 IF (SELECT count(*) FROM trainlive.enterprise_role) <> 15 THEN RAISE EXCEPTION 'role count mismatch'; END IF;
 IF has_table_privilege('trainlive_app','trainlive.enterprise_tenant_staff_role','SELECT') OR has_table_privilege('trainlive_app','trainlive.enterprise_tenant_staff_role','INSERT') OR has_table_privilege('trainlive_app','trainlive.enterprise_tenant_staff_role','UPDATE') THEN RAISE EXCEPTION 'runtime role must not access assignments directly'; END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='trainlive.enterprise_tenant_staff_role'::regclass) THEN RAISE EXCEPTION 'RLS required'; END IF;
END $$;
ROLLBACK;
