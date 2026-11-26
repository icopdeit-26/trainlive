BEGIN;
CREATE TABLE trainlive.attendance_approval(
 class_id uuid NOT NULL, participant_id uuid NOT NULL,
 evidence text NOT NULL CHECK(length(btrim(evidence)) BETWEEN 10 AND 1000),
 requested_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 requested_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 decided_by uuid REFERENCES trainlive.staff_user(id), decided_at timestamptz, decision_note text,
 PRIMARY KEY(class_id,participant_id),
 FOREIGN KEY(class_id,participant_id) REFERENCES trainlive.participant(class_id,id),
 CHECK(decided_by IS DISTINCT FROM requested_by),
 CHECK((status='pending' AND decided_by IS NULL AND decided_at IS NULL AND decision_note IS NULL) OR
 (status IN ('approved','rejected') AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND decision_note IS NOT NULL AND length(btrim(decision_note)) BETWEEN 10 AND 1000))
);
ALTER TABLE trainlive.attendance_approval ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.attendance_approval FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.submit_attendance_approval(p_class uuid,p_participant uuid,p_evidence text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_evidence IS NULL OR length(btrim(p_evidence)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid evidence' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM trainlive.class_session c JOIN trainlive.participant p ON p.class_id=c.id WHERE c.id=p_class AND p.id=p_participant AND c.status='closed' FOR SHARE OF c,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'closed class and enrolled participant required' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.attendance_approval(class_id,participant_id,evidence,requested_by) VALUES(p_class,p_participant,btrim(p_evidence),trainlive.claim_staff())
 ON CONFLICT(class_id,participant_id) DO UPDATE SET evidence=EXCLUDED.evidence,requested_by=EXCLUDED.requested_by,requested_at=now(),status='pending',decided_by=NULL,decided_at=NULL,decision_note=NULL
 WHERE attendance_approval.status='rejected';
 IF NOT FOUND THEN RAISE EXCEPTION 'attendance already pending or approved' USING ERRCODE='23505'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'attendance_maker',p_class,'attendance.submit',p_participant::text,'{}');
END $$;
CREATE FUNCTION trainlive.decide_attendance_approval(p_class uuid,p_participant uuid,p_action text,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('approved','rejected') OR p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM trainlive.class_session WHERE id=p_class AND status='closed' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'closed class required' USING ERRCODE='42501'; END IF;
 UPDATE trainlive.attendance_approval SET status=p_action,decided_by=trainlive.claim_staff(),decided_at=now(),decision_note=btrim(p_note)
 WHERE class_id=p_class AND participant_id=p_participant AND status='pending' AND requested_by<>trainlive.claim_staff();
 IF NOT FOUND THEN RAISE EXCEPTION 'independent pending review required' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'attendance_checker',p_class,'attendance.'||p_action,p_participant::text,'{}');
END $$;
CREATE FUNCTION trainlive.attendance_approval_register(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('classId',p_class,'canApprove',trainlive.can_create_class(),'classStatus',(SELECT status FROM trainlive.class_session WHERE id=p_class),'participants',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'status',COALESCE(a.status,'unreviewed'),'evidence',a.evidence,'decisionNote',a.decision_note,'ownRequest',COALESCE(a.requested_by=trainlive.claim_staff(),false)) ORDER BY p.display_name,p.id) FROM trainlive.participant p LEFT JOIN trainlive.attendance_approval a ON a.class_id=p.class_id AND a.participant_id=p.id WHERE p.class_id=p_class),'[]'::jsonb));
END $$;
-- Enforce formal approval on every new request and every transition to issued.
-- Existing issued/revoked records remain unchanged; pending legacy records must qualify.
CREATE FUNCTION trainlive.require_certificate_attendance() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE approved_evidence text;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.status<>'issued' OR OLD.status='issued' THEN RETURN NEW; END IF;
 END IF;
 SELECT a.evidence INTO approved_evidence FROM trainlive.attendance_approval a WHERE a.class_id=NEW.class_id AND a.participant_id=NEW.participant_id AND a.status='approved' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'formal attendance approval required' USING ERRCODE='22023'; END IF;
 IF TG_OP='INSERT' THEN NEW.attendance_evidence:=approved_evidence;
 ELSE NEW.attendance_evidence:=approved_evidence; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER certificate_formal_attendance BEFORE INSERT OR UPDATE OF status ON trainlive.completion_certificate FOR EACH ROW EXECUTE FUNCTION trainlive.require_certificate_attendance();
REVOKE ALL ON FUNCTION trainlive.submit_attendance_approval(uuid,uuid,text),trainlive.decide_attendance_approval(uuid,uuid,text,text),trainlive.attendance_approval_register(uuid),trainlive.require_certificate_attendance() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.submit_attendance_approval(uuid,uuid,text),trainlive.decide_attendance_approval(uuid,uuid,text,text),trainlive.attendance_approval_register(uuid) TO trainlive_app;
COMMIT;
