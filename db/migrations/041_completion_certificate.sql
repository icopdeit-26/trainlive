BEGIN;
-- Certificates are individual completion records, not professional credentials.
-- Attendance must be independently attested; heartbeat metrics never grant eligibility.
CREATE TABLE trainlive.completion_certificate(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL, participant_id uuid NOT NULL,
 certificate_no text NOT NULL UNIQUE DEFAULT ('TL-'||upper(encode(gen_random_bytes(16),'hex'))),
 participant_name text NOT NULL, training_title text NOT NULL,
 attendance_evidence text NOT NULL CHECK(length(btrim(attendance_evidence)) BETWEEN 10 AND 1000),
 post_score integer NOT NULL CHECK(post_score BETWEEN 75 AND 100),
 requested_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 requested_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','issued','revoked')),
 issued_by uuid REFERENCES trainlive.staff_user(id), issued_at timestamptz,
 revoked_by uuid REFERENCES trainlive.staff_user(id), revoked_at timestamptz, revoke_reason text,
 UNIQUE(class_id,participant_id),
 FOREIGN KEY(class_id,participant_id) REFERENCES trainlive.participant(class_id,id),
 CHECK(issued_by IS DISTINCT FROM requested_by),
 CHECK((status='pending' AND issued_by IS NULL AND issued_at IS NULL AND revoked_by IS NULL AND revoked_at IS NULL AND revoke_reason IS NULL) OR
 (status='issued' AND issued_by IS NOT NULL AND issued_at IS NOT NULL AND revoked_by IS NULL AND revoked_at IS NULL AND revoke_reason IS NULL) OR
 (status='revoked' AND issued_by IS NOT NULL AND issued_at IS NOT NULL AND revoked_by IS NOT NULL AND revoked_at IS NOT NULL AND length(btrim(revoke_reason)) BETWEEN 10 AND 1000 AND revoke_reason IS NOT NULL))
);
ALTER TABLE trainlive.completion_certificate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.completion_certificate FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.request_completion_certificate(p_class uuid,p_participant uuid,p_evidence text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result uuid; score_value integer; name_value text; title_value text;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_evidence IS NULL OR length(btrim(p_evidence)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'attendance evidence required' USING ERRCODE='22023'; END IF;
 SELECT p.display_name,c.training_title INTO name_value,title_value FROM trainlive.class_session c JOIN trainlive.participant p ON p.class_id=c.id WHERE c.id=p_class AND p.id=p_participant AND c.status='closed' FOR SHARE OF c,p;
 IF NOT FOUND THEN RAISE EXCEPTION 'closed class and enrolled participant required' USING ERRCODE='42501'; END IF;
 SELECT round(100.0*count(*) FILTER(WHERE r.answer_json->'answers'->>((q.ordinality-1)::int)=q.question->>'correct')/NULLIF(count(*),0))::int INTO score_value
 FROM trainlive.class_item i JOIN trainlive.response r ON r.class_id=i.class_id AND r.class_item_id=i.id
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(i.payload->'questions')='array' THEN i.payload->'questions' ELSE '[]'::jsonb END) WITH ORDINALITY q(question,ordinality)
 WHERE i.class_id=p_class AND i.item_key='POST' AND i.type='test' AND i.state IN ('closed','revealed') AND r.participant_id=p_participant;
 IF score_value IS NULL OR score_value<75 THEN RAISE EXCEPTION 'post-test eligibility not met' USING ERRCODE='22023'; END IF;
 INSERT INTO trainlive.completion_certificate(class_id,participant_id,participant_name,training_title,attendance_evidence,post_score,requested_by)
 VALUES(p_class,p_participant,name_value,title_value,btrim(p_evidence),score_value,trainlive.claim_staff()) RETURNING id INTO result;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'certificate_requester',p_class,'certificate.request',result::text,jsonb_build_object('postScore',score_value));
 RETURN result;
END $$;
CREATE FUNCTION trainlive.transition_completion_certificate(p_class uuid,p_id uuid,p_action text,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE r trainlive.completion_certificate%ROWTYPE;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('issue','revoke') THEN RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM trainlive.completion_certificate WHERE id=p_id AND class_id=p_class FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action='issue' THEN
 IF r.status<>'pending' OR r.requested_by=trainlive.claim_staff() OR NOT EXISTS(SELECT 1 FROM trainlive.class_session WHERE id=p_class AND status='closed') THEN RAISE EXCEPTION 'independent approval and closed class required' USING ERRCODE='42501'; END IF;
 UPDATE trainlive.completion_certificate SET status='issued',issued_by=trainlive.claim_staff(),issued_at=now() WHERE id=p_id;
 ELSE
 IF r.status<>'issued' THEN RAISE EXCEPTION 'certificate not issued' USING ERRCODE='22023'; END IF;
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'revocation reason required' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.completion_certificate SET status='revoked',revoked_by=trainlive.claim_staff(),revoked_at=now(),revoke_reason=btrim(p_reason) WHERE id=p_id;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'certificate_approver',p_class,'certificate.'||p_action,p_id::text,'{}'::jsonb);
END $$;
CREATE FUNCTION trainlive.completion_certificate_register(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('classId',p_class,'certificates',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'participantId',c.participant_id,'name',c.participant_name,'title',c.training_title,'status',c.status,'number',CASE WHEN c.status<>'pending' THEN c.certificate_no ELSE NULL END,'postScore',c.post_score,'attendanceEvidence',c.attendance_evidence,'requestedAt',c.requested_at,'issuedAt',c.issued_at,'revokedAt',c.revoked_at,'ownRequest',c.requested_by=trainlive.claim_staff()) ORDER BY c.requested_at,c.id) FROM trainlive.completion_certificate c WHERE c.class_id=p_class),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION trainlive.request_completion_certificate(uuid,uuid,text),trainlive.transition_completion_certificate(uuid,uuid,text,text),trainlive.completion_certificate_register(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.request_completion_certificate(uuid,uuid,text),trainlive.transition_completion_certificate(uuid,uuid,text,text),trainlive.completion_certificate_register(uuid) TO trainlive_app;
COMMIT;
