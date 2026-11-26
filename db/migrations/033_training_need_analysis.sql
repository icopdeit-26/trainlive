BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('tna.read'),('tna.write');
INSERT INTO trainlive.enterprise_role_permission VALUES
 ('platform_super_admin','tna.read'),('platform_super_admin','tna.write'),
 ('tenant_admin','tna.read'),('tenant_admin','tna.write'),
 ('hrd','tna.read'),('hrd','tna.write'),
 ('corporate_university','tna.read'),('corporate_university','tna.write');
ALTER TABLE trainlive.employee_profile ADD UNIQUE(organization_id,id);
CREATE TABLE trainlive.training_need(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 employee_id uuid NOT NULL, program_id uuid,
 competency text NOT NULL CHECK(length(btrim(competency)) BETWEEN 3 AND 160),
 plan_year integer NOT NULL CHECK(plan_year BETWEEN 2000 AND 2100),
 current_level integer NOT NULL CHECK(current_level BETWEEN 1 AND 5),
 target_level integer NOT NULL CHECK(target_level BETWEEN 1 AND 5),
 importance integer NOT NULL CHECK(importance BETWEEN 1 AND 5),
 gap integer GENERATED ALWAYS AS (greatest(target_level-current_level,0)) STORED,
 priority_score integer GENERATED ALWAYS AS (greatest(target_level-current_level,0)*importance) STORED,
 status text NOT NULL DEFAULT 'identified' CHECK(status IN ('identified','planned','completed')),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(organization_id,employee_id) REFERENCES trainlive.employee_profile(organization_id,id),
 FOREIGN KEY(program_id,organization_id) REFERENCES trainlive.program(id,organization_id),
 UNIQUE(organization_id,employee_id,plan_year,competency)
);
CREATE INDEX ON trainlive.training_need(organization_id,plan_year);
ALTER TABLE trainlive.training_need ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.training_need FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.enterprise_tna(p_class uuid,p_year integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'tna.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'invalid year' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('organization',o.name,
 'employees',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',e.id,'name',e.display_name,'code',e.employee_code,'position',e.position_title,'unit',u.name,'active',e.active) ORDER BY e.display_name,e.id) FROM trainlive.employee_profile e LEFT JOIN trainlive.organization_unit u ON u.id=e.unit_id AND u.organization_id=org WHERE e.organization_id=org),'[]'::jsonb),
 'programs',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title) ORDER BY p.title,p.id) FROM trainlive.program p WHERE p.organization_id=org),'[]'::jsonb),
 'needs',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',n.id,'employeeId',n.employee_id,'programId',n.program_id,'competency',n.competency,'current',n.current_level,'target',n.target_level,'importance',n.importance,'gap',n.gap,'score',n.priority_score,'status',n.status) ORDER BY n.priority_score DESC,n.id) FROM trainlive.training_need n WHERE n.organization_id=org AND n.plan_year=p_year),'[]'::jsonb)) INTO result FROM trainlive.organization o WHERE o.id=org;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.enterprise_save_tna(p_class uuid,p_id uuid,p_employee uuid,p_program uuid,p_year integer,p_competency text,p_current integer,p_target integer,p_importance integer,p_status text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'tna.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL OR NOT EXISTS(SELECT 1 FROM trainlive.employee_profile WHERE organization_id=org AND id=p_employee AND active) OR (p_program IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trainlive.program WHERE organization_id=org AND id=p_program)) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2100 OR p_competency IS NULL OR length(btrim(p_competency)) NOT BETWEEN 3 AND 160 OR p_competency ~ '[[:cntrl:]<>]' OR p_current IS NULL OR p_current NOT BETWEEN 1 AND 5 OR p_target IS NULL OR p_target NOT BETWEEN 1 AND 5 OR p_importance IS NULL OR p_importance NOT BETWEEN 1 AND 5 OR p_status IS NULL OR p_status NOT IN ('identified','planned','completed') OR (p_status='planned' AND p_program IS NULL) THEN RAISE EXCEPTION 'invalid training need' USING ERRCODE='22023'; END IF;
 IF p_id IS NULL THEN
 INSERT INTO trainlive.training_need(organization_id,employee_id,program_id,plan_year,competency,current_level,target_level,importance,status) VALUES(org,p_employee,p_program,p_year,btrim(p_competency),p_current,p_target,p_importance,p_status) RETURNING id INTO result;
 ELSE
 UPDATE trainlive.training_need SET program_id=p_program,competency=btrim(p_competency),current_level=p_current,target_level=p_target,importance=p_importance,status=p_status,updated_at=now() WHERE id=p_id AND organization_id=org AND employee_id=p_employee AND plan_year=p_year RETURNING id INTO result;
 IF NOT FOUND THEN RAISE EXCEPTION 'training need not editable' USING ERRCODE='42501'; END IF;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),CASE WHEN trainlive.can_create_class() THEN 'super_admin' ELSE 'delegated_staff' END,p_class,CASE WHEN p_id IS NULL THEN 'tna.create' ELSE 'tna.update' END,result::text,jsonb_build_object('organizationId',org,'year',p_year,'status',p_status));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_tna(uuid,integer),trainlive.enterprise_save_tna(uuid,uuid,uuid,uuid,integer,text,integer,integer,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_tna(uuid,integer),trainlive.enterprise_save_tna(uuid,uuid,uuid,uuid,integer,text,integer,integer,integer,text) TO trainlive_app;
COMMIT;
