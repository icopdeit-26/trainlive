BEGIN;
CREATE OR REPLACE FUNCTION trainlive.transition_completion_certificate(p_class uuid,p_id uuid,p_action text,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE r trainlive.completion_certificate%ROWTYPE; current_score integer; current_name text; current_title text;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('issue','revoke') THEN RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM trainlive.completion_certificate WHERE id=p_id AND class_id=p_class FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action='issue' THEN
 IF r.status<>'pending' OR r.requested_by=trainlive.claim_staff() OR NOT EXISTS(SELECT 1 FROM trainlive.class_session WHERE id=p_class AND status='closed') THEN RAISE EXCEPTION 'independent approval and closed class required' USING ERRCODE='42501'; END IF;
 -- Lock the source records against concurrent correction while checking eligibility.
 SELECT p.display_name,c.training_title INTO current_name,current_title
 FROM trainlive.class_session c JOIN trainlive.participant p ON p.class_id=c.id
 WHERE c.id=p_class AND p.id=r.participant_id AND c.status='closed' FOR SHARE OF c,p;
 IF NOT FOUND OR current_name IS DISTINCT FROM r.participant_name OR current_title IS DISTINCT FROM r.training_title THEN RAISE EXCEPTION 'certificate identity or class changed' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM trainlive.class_item i JOIN trainlive.response a ON a.class_id=i.class_id AND a.class_item_id=i.id
 WHERE i.class_id=p_class AND i.item_key='POST' AND i.type='test' AND i.state IN ('closed','revealed') AND a.participant_id=r.participant_id FOR SHARE OF i,a;
 IF NOT FOUND THEN RAISE EXCEPTION 'post-test evidence unavailable' USING ERRCODE='22023'; END IF;
 SELECT round(100.0*count(*) FILTER(WHERE a.answer_json->'answers'->>((q.ordinality-1)::int)=q.question->>'correct')/NULLIF(count(*),0))::int INTO current_score
 FROM trainlive.class_item i JOIN trainlive.response a ON a.class_id=i.class_id AND a.class_item_id=i.id
 CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(i.payload->'questions')='array' THEN i.payload->'questions' ELSE '[]'::jsonb END) WITH ORDINALITY q(question,ordinality)
 WHERE i.class_id=p_class AND i.item_key='POST' AND i.type='test' AND i.state IN ('closed','revealed') AND a.participant_id=r.participant_id;
 IF current_score IS NULL OR current_score<75 OR current_score IS DISTINCT FROM r.post_score THEN RAISE EXCEPTION 'certificate assessment evidence changed' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.completion_certificate SET status='issued',issued_by=trainlive.claim_staff(),issued_at=now() WHERE id=p_id;
 ELSE
 IF r.status<>'issued' THEN RAISE EXCEPTION 'certificate not issued' USING ERRCODE='22023'; END IF;
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'revocation reason required' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.completion_certificate SET status='revoked',revoked_by=trainlive.claim_staff(),revoked_at=now(),revoke_reason=btrim(p_reason) WHERE id=p_id;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'certificate_approver',p_class,'certificate.'||p_action,p_id::text,'{}'::jsonb);
END $$;
COMMIT;
