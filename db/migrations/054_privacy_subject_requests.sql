BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('privacy.request.read'),('privacy.request.write'),('privacy.request.approve');
INSERT INTO trainlive.enterprise_role_permission VALUES
 ('platform_super_admin','privacy.request.read'),('platform_super_admin','privacy.request.write'),('platform_super_admin','privacy.request.approve'),
 ('tenant_admin','privacy.request.read'),('tenant_admin','privacy.request.write'),('tenant_admin','privacy.request.approve'),('auditor','privacy.request.read');
CREATE TABLE trainlive.privacy_subject_request(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 class_id uuid NOT NULL, participant_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('access','correction','erasure','restriction','withdrawal','portability','objection','other')),
 reference text NOT NULL CHECK(length(btrim(reference)) BETWEEN 8 AND 160),
 received_at timestamptz NOT NULL DEFAULT now(), due_at timestamptz NOT NULL,
 created_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 status text NOT NULL DEFAULT 'received' CHECK(status IN ('received','verified','approved','rejected','completed')),
 verified_by uuid REFERENCES trainlive.staff_user(id), verified_at timestamptz, verification_ref text,
 decided_by uuid REFERENCES trainlive.staff_user(id), decided_at timestamptz, decision_ref text,
 completed_by uuid REFERENCES trainlive.staff_user(id), completed_at timestamptz, completion_ref text,
 FOREIGN KEY(class_id,participant_id) REFERENCES trainlive.participant(class_id,id),
 UNIQUE(organization_id,reference),
 CHECK(due_at>=received_at),
 CHECK(decided_by IS DISTINCT FROM created_by),
 CHECK(decided_by IS NULL OR decided_by IS DISTINCT FROM verified_by)
);
CREATE INDEX privacy_request_queue_idx ON trainlive.privacy_subject_request(organization_id,status,due_at,id);
ALTER TABLE trainlive.privacy_subject_request ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.privacy_subject_request FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.create_privacy_subject_request(p_class uuid,p_participant uuid,p_kind text,p_ref text,p_due timestamptz) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; rid uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.request.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('access','correction','erasure','restriction','withdrawal','portability','objection','other') OR p_ref IS NULL OR length(btrim(p_ref)) NOT BETWEEN 8 AND 160 OR p_due IS NULL OR p_due<now() OR p_due>now()+interval '365 days' THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id JOIN trainlive.participant l ON l.class_id=c.id WHERE c.id=p_class AND l.id=p_participant;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.privacy_subject_request(organization_id,class_id,participant_id,kind,reference,due_at,created_by)
 VALUES(org,p_class,p_participant,p_kind,btrim(p_ref),p_due,trainlive.claim_staff()) RETURNING id INTO rid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'privacy_request_maker',p_class,'privacy.request.received',rid::text,jsonb_build_object('kind',p_kind));
 RETURN rid;
END $$;
CREATE FUNCTION trainlive.transition_privacy_subject_request(p_class uuid,p_id uuid,p_action text,p_ref text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; v trainlive.privacy_subject_request%ROWTYPE; actor uuid:=trainlive.claim_staff();
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('verify','approve','reject','complete') OR p_ref IS NULL OR length(btrim(p_ref)) NOT BETWEEN 8 AND 160 THEN RAISE EXCEPTION 'invalid transition' USING ERRCODE='22023'; END IF;
 IF NOT trainlive.has_enterprise_permission(p_class,CASE WHEN p_action IN ('approve','reject') THEN 'privacy.request.approve' ELSE 'privacy.request.write' END) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 SELECT * INTO v FROM trainlive.privacy_subject_request WHERE id=p_id AND organization_id=org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action='verify' AND v.status='received' THEN
 UPDATE trainlive.privacy_subject_request SET status='verified',verified_by=actor,verified_at=now(),verification_ref=btrim(p_ref) WHERE id=p_id;
 ELSIF p_action IN ('approve','reject') AND v.status='verified' AND actor<>v.created_by AND actor<>v.verified_by THEN
 UPDATE trainlive.privacy_subject_request SET status=CASE WHEN p_action='approve' THEN 'approved' ELSE 'rejected' END,decided_by=actor,decided_at=now(),decision_ref=btrim(p_ref) WHERE id=p_id;
 ELSIF p_action='complete' AND v.status='approved' THEN
 UPDATE trainlive.privacy_subject_request SET status='completed',completed_by=actor,completed_at=now(),completion_ref=btrim(p_ref) WHERE id=p_id;
 ELSE RAISE EXCEPTION 'invalid or non-independent transition' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(actor,'privacy_request_operator',v.class_id,'privacy.request.'||p_action,p_id::text,'{}');
END $$;
CREATE FUNCTION trainlive.privacy_subject_request_register(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.request.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 RETURN jsonb_build_object('classId',p_class,'canWrite',trainlive.has_enterprise_permission(p_class,'privacy.request.write'),'canApprove',trainlive.has_enterprise_permission(p_class,'privacy.request.approve'),'fulfillment','manual_only',
 'totals',(SELECT jsonb_build_object('open',count(*) FILTER(WHERE status NOT IN ('completed','rejected')),'overdue',count(*) FILTER(WHERE status NOT IN ('completed','rejected') AND due_at<now()),'completed',count(*) FILTER(WHERE status='completed')) FROM trainlive.privacy_subject_request WHERE organization_id=org),
 'requests',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'kind',v.kind,'reference',v.reference,'status',v.status,'receivedAt',v.received_at,'dueAt',v.due_at,'overdue',v.status NOT IN ('completed','rejected') AND v.due_at<now(),'independent',trainlive.claim_staff()<>v.created_by AND trainlive.claim_staff() IS DISTINCT FROM v.verified_by) ORDER BY v.due_at,v.id) FROM (SELECT * FROM trainlive.privacy_subject_request WHERE organization_id=org ORDER BY (status IN ('completed','rejected')),due_at,id LIMIT 500) v),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION trainlive.create_privacy_subject_request(uuid,uuid,text,text,timestamptz),trainlive.transition_privacy_subject_request(uuid,uuid,text,text),trainlive.privacy_subject_request_register(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.create_privacy_subject_request(uuid,uuid,text,text,timestamptz),trainlive.transition_privacy_subject_request(uuid,uuid,text,text),trainlive.privacy_subject_request_register(uuid) TO trainlive_app;
COMMIT;
