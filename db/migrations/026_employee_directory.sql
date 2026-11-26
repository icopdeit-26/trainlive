BEGIN;
CREATE TABLE trainlive.employee_profile(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 unit_id uuid, employee_code text NOT NULL CHECK(employee_code ~ '^[A-Z0-9][A-Z0-9_-]{1,39}$'),
 display_name text NOT NULL CHECK(length(btrim(display_name)) BETWEEN 2 AND 160),
 position_title text NOT NULL DEFAULT '', job_level text NOT NULL DEFAULT '',
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,employee_code),
 FOREIGN KEY(organization_id,unit_id) REFERENCES trainlive.organization_unit(organization_id,id)
);
CREATE INDEX ON trainlive.employee_profile(organization_id,unit_id);
ALTER TABLE trainlive.employee_profile ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.employee_profile FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.employee_directory(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('organization',o.name,'employees',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',e.id,'code',e.employee_code,'name',e.display_name,'unitId',e.unit_id,'position',e.position_title,'level',e.job_level,'active',e.active) ORDER BY e.employee_code) FROM trainlive.employee_profile e WHERE e.organization_id=org),'[]'::jsonb),'units',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'code',u.code,'active',u.active) ORDER BY u.code) FROM trainlive.organization_unit u WHERE u.organization_id=org),'[]'::jsonb))
 INTO result FROM trainlive.organization o WHERE o.id=org;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.save_employee_profile(p_class uuid,p_id uuid,p_unit uuid,p_code text,p_name text,p_position text,p_level text,p_active boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result uuid;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM trainlive.organization WHERE id=org FOR UPDATE;
 IF p_code IS NULL OR p_code !~ '^[A-Z0-9][A-Z0-9_-]{1,39}$' OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160 OR p_name ~ '[[:cntrl:]<>]' OR p_position IS NULL OR length(p_position)>160 OR p_position ~ '[[:cntrl:]<>]' OR p_level IS NULL OR length(p_level)>80 OR p_level ~ '[[:cntrl:]<>]' OR p_active IS NULL THEN RAISE EXCEPTION 'invalid employee' USING ERRCODE='22023'; END IF;
 IF p_unit IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trainlive.organization_unit WHERE organization_id=org AND id=p_unit AND (active OR NOT p_active)) THEN RAISE EXCEPTION 'invalid unit' USING ERRCODE='22023'; END IF;
 IF p_id IS NULL THEN
 INSERT INTO trainlive.employee_profile(organization_id,unit_id,employee_code,display_name,position_title,job_level,active) VALUES(org,p_unit,p_code,btrim(p_name),btrim(p_position),btrim(p_level),p_active) RETURNING id INTO result;
 ELSE
 UPDATE trainlive.employee_profile SET unit_id=p_unit,display_name=btrim(p_name),position_title=btrim(p_position),job_level=btrim(p_level),active=p_active WHERE organization_id=org AND id=p_id AND employee_code=p_code RETURNING id INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'employee not editable' USING ERRCODE='42501'; END IF;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'super_admin',p_class,CASE WHEN p_id IS NULL THEN 'employee.create' ELSE 'employee.update' END,result::text,jsonb_build_object('organizationId',org,'unitId',p_unit,'active',p_active));
 RETURN result;
END $$;
-- Prevent deactivation of an organizational unit with active employee records.
CREATE FUNCTION trainlive.guard_unit_employee_status() RETURNS trigger LANGUAGE plpgsql SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF OLD.active AND NOT NEW.active AND EXISTS(SELECT 1 FROM trainlive.employee_profile WHERE organization_id=OLD.organization_id AND unit_id=OLD.id AND active) THEN RAISE EXCEPTION 'active employees exist' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER unit_employee_status BEFORE UPDATE OF active ON trainlive.organization_unit FOR EACH ROW EXECUTE FUNCTION trainlive.guard_unit_employee_status();
REVOKE ALL ON FUNCTION trainlive.employee_directory(uuid),trainlive.save_employee_profile(uuid,uuid,uuid,text,text,text,text,boolean),trainlive.guard_unit_employee_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.employee_directory(uuid),trainlive.save_employee_profile(uuid,uuid,uuid,text,text,text,text,boolean) TO trainlive_app;
COMMIT;
