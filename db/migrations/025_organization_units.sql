BEGIN;
CREATE TABLE trainlive.organization_unit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 parent_id uuid, code text NOT NULL CHECK(code ~ '^[A-Z][A-Z0-9_-]{1,31}$'),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 2 AND 160),
 kind text NOT NULL CHECK(kind IN ('division','department','region','branch','business_unit','team')),
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id), UNIQUE(organization_id,code),
 FOREIGN KEY(organization_id,parent_id) REFERENCES trainlive.organization_unit(organization_id,id),
 CHECK(parent_id IS DISTINCT FROM id)
);
CREATE INDEX ON trainlive.organization_unit(organization_id,parent_id);
ALTER TABLE trainlive.organization_unit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.organization_unit FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.organization_units(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('organization',o.name,'units',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',u.id,'parentId',u.parent_id,'code',u.code,'name',u.name,'kind',u.kind,'active',u.active) ORDER BY u.code) FROM trainlive.organization_unit u WHERE u.organization_id=org),'[]'::jsonb)) INTO result FROM trainlive.organization o WHERE o.id=org;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.save_organization_unit(p_class uuid,p_id uuid,p_parent uuid,p_code text,p_name text,p_kind text,p_active boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result uuid;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 -- Serialize all hierarchy edits for this organization to prevent concurrent cycles.
 PERFORM 1 FROM trainlive.organization WHERE id=org FOR UPDATE;
 IF p_code IS NULL OR p_code !~ '^[A-Z][A-Z0-9_-]{1,31}$' OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 160 OR p_name ~ '[[:cntrl:]<>]' OR p_kind IS NULL OR p_kind NOT IN ('division','department','region','branch','business_unit','team') OR p_active IS NULL THEN RAISE EXCEPTION 'invalid unit' USING ERRCODE='22023'; END IF;
 IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trainlive.organization_unit WHERE organization_id=org AND id=p_id) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_parent IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trainlive.organization_unit WHERE organization_id=org AND id=p_parent AND (active OR NOT p_active)) THEN RAISE EXCEPTION 'invalid parent' USING ERRCODE='22023'; END IF;
 IF p_id IS NOT NULL AND p_parent IS NOT NULL AND EXISTS(
 WITH RECURSIVE ancestors AS (SELECT id,parent_id FROM trainlive.organization_unit WHERE organization_id=org AND id=p_parent UNION SELECT u.id,u.parent_id FROM trainlive.organization_unit u JOIN ancestors a ON u.id=a.parent_id WHERE u.organization_id=org)
 SELECT 1 FROM ancestors WHERE id=p_id) THEN RAISE EXCEPTION 'hierarchy cycle' USING ERRCODE='22023'; END IF;
 IF NOT p_active AND EXISTS(SELECT 1 FROM trainlive.organization_unit WHERE organization_id=org AND parent_id=p_id AND active) THEN RAISE EXCEPTION 'active children exist' USING ERRCODE='22023'; END IF;
 IF p_id IS NULL THEN
 INSERT INTO trainlive.organization_unit(organization_id,parent_id,code,name,kind,active) VALUES(org,p_parent,p_code,btrim(p_name),p_kind,p_active) RETURNING id INTO result;
 ELSE
 UPDATE trainlive.organization_unit SET parent_id=p_parent,name=btrim(p_name),kind=p_kind,active=p_active WHERE organization_id=org AND id=p_id AND code=p_code RETURNING id INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'unit code immutable' USING ERRCODE='22023'; END IF;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'super_admin',p_class,CASE WHEN p_id IS NULL THEN 'organization.unit.create' ELSE 'organization.unit.update' END,result::text,jsonb_build_object('organizationId',org,'code',p_code,'parentId',p_parent,'active',p_active));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.organization_units(uuid),trainlive.save_organization_unit(uuid,uuid,uuid,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.organization_units(uuid),trainlive.save_organization_unit(uuid,uuid,uuid,text,text,text,boolean) TO trainlive_app;
COMMIT;
