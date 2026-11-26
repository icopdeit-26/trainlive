BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('privacy.policy.approve');
INSERT INTO trainlive.enterprise_role_permission VALUES ('platform_super_admin','privacy.policy.approve'),('tenant_admin','privacy.policy.approve');
CREATE TABLE trainlive.privacy_retention_version(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 category text NOT NULL CHECK(category IN ('participant_profile','assessment','worksheet','attendance','certificate','audit','followup')),
 version_no integer NOT NULL CHECK(version_no>0),
 retention_days integer NOT NULL CHECK(retention_days BETWEEN 1 AND 36500),
 justification text NOT NULL CHECK(length(btrim(justification)) BETWEEN 10 AND 1000),
 proposed_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 proposed_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','superseded')),
 decided_by uuid REFERENCES trainlive.staff_user(id), decided_at timestamptz, decision_note text,
 UNIQUE(organization_id,category,version_no),
 CHECK(decided_by IS DISTINCT FROM proposed_by),
 CHECK((status='pending' AND decided_by IS NULL AND decided_at IS NULL AND decision_note IS NULL) OR
 (status IN ('approved','rejected','superseded') AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND decision_note IS NOT NULL AND length(btrim(decision_note)) BETWEEN 10 AND 1000))
);
CREATE UNIQUE INDEX privacy_retention_one_pending ON trainlive.privacy_retention_version(organization_id,category) WHERE status='pending';
CREATE UNIQUE INDEX privacy_retention_one_approved ON trainlive.privacy_retention_version(organization_id,category) WHERE status='approved';
ALTER TABLE trainlive.privacy_retention_version ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.privacy_retention_version FROM PUBLIC,trainlive_app;
-- Existing proposals become pending, never automatically approved.
INSERT INTO trainlive.privacy_retention_version(organization_id,category,version_no,retention_days,justification,proposed_by,proposed_at)
 SELECT organization_id,category,1,retention_days,justification,updated_by,updated_at FROM trainlive.privacy_retention_policy;
CREATE OR REPLACE FUNCTION trainlive.save_privacy_retention_proposal(p_class uuid,p_category text,p_days integer,p_justification text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; next_version integer; proposal_id uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_category IS NULL OR p_category NOT IN ('participant_profile','assessment','worksheet','attendance','certificate','audit','followup') OR p_days IS NULL OR p_days NOT BETWEEN 1 AND 36500 OR p_justification IS NULL OR length(btrim(p_justification)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid proposal' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 -- Serialize proposal and decision operations within the tenant.
 PERFORM 1 FROM trainlive.organization WHERE id=org FOR UPDATE;
 SELECT COALESCE(max(version_no),0)+1 INTO next_version FROM trainlive.privacy_retention_version WHERE organization_id=org AND category=p_category;
 INSERT INTO trainlive.privacy_retention_version(organization_id,category,version_no,retention_days,justification,proposed_by)
 VALUES(org,p_category,next_version,p_days,btrim(p_justification),trainlive.claim_staff()) RETURNING id INTO proposal_id;
 INSERT INTO trainlive.privacy_retention_policy(organization_id,category,retention_days,justification,updated_by) VALUES(org,p_category,p_days,btrim(p_justification),trainlive.claim_staff())
 ON CONFLICT(organization_id,category) DO UPDATE SET retention_days=EXCLUDED.retention_days,justification=EXCLUDED.justification,updated_by=EXCLUDED.updated_by,updated_at=now();
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'privacy_policy_editor',p_class,'privacy.retention.propose',p_category,jsonb_build_object('retentionDays',p_days,'version',next_version,'proposalId',proposal_id));
END $$;
CREATE FUNCTION trainlive.decide_privacy_retention(p_class uuid,p_id uuid,p_action text,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; v trainlive.privacy_retention_version%ROWTYPE;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.approve') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('approved','rejected') OR p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM trainlive.organization WHERE id=org FOR UPDATE;
 SELECT * INTO v FROM trainlive.privacy_retention_version WHERE id=p_id AND organization_id=org FOR UPDATE;
 IF NOT FOUND OR v.status<>'pending' OR v.proposed_by=trainlive.claim_staff() THEN RAISE EXCEPTION 'independent pending review required' USING ERRCODE='42501'; END IF;
 IF p_action='approved' THEN
 UPDATE trainlive.privacy_retention_version SET status='superseded' WHERE organization_id=org AND category=v.category AND status='approved';
 END IF;
 UPDATE trainlive.privacy_retention_version SET status=p_action,decided_by=trainlive.claim_staff(),decided_at=now(),decision_note=btrim(p_note) WHERE id=p_id;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'privacy_policy_checker',p_class,'privacy.retention.'||p_action,v.category,jsonb_build_object('proposalId',p_id,'version',v.version_no));
END $$;
CREATE FUNCTION trainlive.privacy_retention_register(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('classId',p_class,'canApprove',trainlive.has_enterprise_permission(p_class,'privacy.policy.approve'),'enforcement','disabled','versions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'category',v.category,'version',v.version_no,'retentionDays',v.retention_days,'justification',v.justification,'status',v.status,'proposedAt',v.proposed_at,'decidedAt',v.decided_at,'decisionNote',v.decision_note,'ownProposal',v.proposed_by=trainlive.claim_staff()) ORDER BY v.category,v.version_no DESC) FROM (SELECT * FROM trainlive.privacy_retention_version WHERE organization_id=org ORDER BY proposed_at DESC,id LIMIT 500) v),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION trainlive.decide_privacy_retention(uuid,uuid,text,text),trainlive.privacy_retention_register(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.decide_privacy_retention(uuid,uuid,text,text),trainlive.privacy_retention_register(uuid) TO trainlive_app;
COMMIT;
