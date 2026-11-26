BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('privacy.read'),('privacy.policy.write');
INSERT INTO trainlive.enterprise_role_permission VALUES ('platform_super_admin','privacy.read'),('platform_super_admin','privacy.policy.write'),('tenant_admin','privacy.read'),('tenant_admin','privacy.policy.write'),('auditor','privacy.read');
-- Explicit policy proposals only; this table never drives deletion jobs.
CREATE TABLE trainlive.privacy_retention_policy(
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 category text NOT NULL CHECK(category IN ('participant_profile','assessment','worksheet','attendance','certificate','audit','followup')),
 retention_days integer NOT NULL CHECK(retention_days BETWEEN 1 AND 36500),
 justification text NOT NULL CHECK(length(btrim(justification)) BETWEEN 10 AND 1000),
 updated_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,category)
);
ALTER TABLE trainlive.privacy_retention_policy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.privacy_retention_policy FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.privacy_inventory(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH classes AS (SELECT c.id FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE p.organization_id=org),
 inventory AS (
 SELECT 'participant_profile' AS category,count(*) AS records FROM trainlive.participant t JOIN classes c ON c.id=t.class_id
 UNION ALL SELECT 'assessment',count(*) FROM trainlive.response t JOIN classes c ON c.id=t.class_id
 UNION ALL SELECT 'worksheet',count(*) FROM trainlive.worksheet_submission t JOIN classes c ON c.id=t.class_id
 UNION ALL SELECT 'attendance',count(*) FROM trainlive.attendance_approval t JOIN classes c ON c.id=t.class_id
 UNION ALL SELECT 'certificate',count(*) FROM trainlive.completion_certificate t JOIN classes c ON c.id=t.class_id
 UNION ALL SELECT 'audit',count(*) FROM trainlive.audit_log t JOIN classes c ON c.id=t.class_id
 UNION ALL SELECT 'followup',count(*) FROM trainlive.followup t JOIN classes c ON c.id=t.class_id
 )
 SELECT jsonb_build_object('classId',p_class,'organization',(SELECT name FROM trainlive.organization WHERE id=org),'canWrite',trainlive.has_enterprise_permission(p_class,'privacy.policy.write'),'inventory',COALESCE(jsonb_agg(jsonb_build_object('category',i.category,'records',i.records,'retentionDays',p.retention_days,'justification',p.justification,'updatedAt',p.updated_at) ORDER BY i.category),'[]'::jsonb),'enforcement','proposal_only') INTO result
 FROM inventory i LEFT JOIN trainlive.privacy_retention_policy p ON p.organization_id=org AND p.category=i.category;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.save_privacy_retention_proposal(p_class uuid,p_category text,p_days integer,p_justification text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_category IS NULL OR p_category NOT IN ('participant_profile','assessment','worksheet','attendance','certificate','audit','followup') OR p_days IS NULL OR p_days NOT BETWEEN 1 AND 36500 OR p_justification IS NULL OR length(btrim(p_justification)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid proposal' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.privacy_retention_policy(organization_id,category,retention_days,justification,updated_by) VALUES(org,p_category,p_days,btrim(p_justification),trainlive.claim_staff())
 ON CONFLICT(organization_id,category) DO UPDATE SET retention_days=EXCLUDED.retention_days,justification=EXCLUDED.justification,updated_by=EXCLUDED.updated_by,updated_at=now();
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'privacy_policy_editor',p_class,'privacy.retention.propose',p_category,jsonb_build_object('retentionDays',p_days));
END $$;
REVOKE ALL ON FUNCTION trainlive.privacy_inventory(uuid),trainlive.save_privacy_retention_proposal(uuid,text,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.privacy_inventory(uuid),trainlive.save_privacy_retention_proposal(uuid,text,integer,text) TO trainlive_app;
COMMIT;
