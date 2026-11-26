BEGIN;
-- Secure post-expiry certificate retrieval without extending participant JWTs
-- and without using public certificate numbers as authentication credentials.
CREATE TABLE trainlive.certificate_claim_token(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL,
 certificate_id uuid NOT NULL REFERENCES trainlive.completion_certificate(id),
 participant_id uuid NOT NULL,
 token_hash text NOT NULL UNIQUE CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 issued_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 issued_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 revoked_at timestamptz,
 FOREIGN KEY(class_id,participant_id) REFERENCES trainlive.participant(class_id,id),
 CHECK(expires_at > issued_at AND expires_at <= issued_at + interval '60 minutes'),
 CHECK(used_at IS NULL OR revoked_at IS NULL)
);
CREATE INDEX certificate_claim_token_cert_idx ON trainlive.certificate_claim_token(certificate_id, issued_at DESC);
ALTER TABLE trainlive.certificate_claim_token ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.certificate_claim_token FROM PUBLIC,trainlive_app;

-- Immediately revoke any unused recovery claim tokens whenever a certificate is revoked.
CREATE FUNCTION trainlive.revoke_claim_tokens_on_certificate_revoke() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF NEW.status='revoked' AND OLD.status IS DISTINCT FROM 'revoked' THEN
  UPDATE trainlive.certificate_claim_token
  SET revoked_at=now()
  WHERE certificate_id=NEW.id AND used_at IS NULL AND revoked_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER certificate_revoke_claim_tokens
 AFTER UPDATE OF status ON trainlive.completion_certificate
 FOR EACH ROW EXECUTE FUNCTION trainlive.revoke_claim_tokens_on_certificate_revoke();

CREATE FUNCTION trainlive.issue_certificate_claim_token(
 p_class uuid,
 p_certificate uuid,
 p_token_hash text,
 p_ttl_minutes integer DEFAULT 30
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE
 cert trainlive.completion_certificate%ROWTYPE;
 token_id uuid;
 exp timestamptz;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN
  RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
 END IF;
 IF p_certificate IS NULL OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
  RAISE EXCEPTION 'invalid recovery token' USING ERRCODE='22023';
 END IF;
 IF p_ttl_minutes IS NULL OR p_ttl_minutes NOT BETWEEN 5 AND 60 THEN
  RAISE EXCEPTION 'invalid ttl' USING ERRCODE='22023';
 END IF;
 SELECT * INTO cert FROM trainlive.completion_certificate
 WHERE id=p_certificate AND class_id=p_class AND status='issued' FOR SHARE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'issued certificate required' USING ERRCODE='42501';
 END IF;
 UPDATE trainlive.certificate_claim_token
 SET revoked_at=now()
 WHERE certificate_id=cert.id AND used_at IS NULL AND revoked_at IS NULL;
 exp:=now()+make_interval(mins=>p_ttl_minutes);
 INSERT INTO trainlive.certificate_claim_token(class_id,certificate_id,participant_id,token_hash,issued_by,expires_at)
 VALUES(p_class,cert.id,cert.participant_id,p_token_hash,trainlive.claim_staff(),exp)
 RETURNING id INTO token_id;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'certificate_recovery_issuer',p_class,'certificate.recovery.issue',cert.id::text,jsonb_build_object('tokenId',token_id,'ttlMinutes',p_ttl_minutes));
 RETURN jsonb_build_object('tokenId',token_id,'certificateId',cert.id,'expiresAt',exp);
END $$;

CREATE FUNCTION trainlive.redeem_certificate_claim_token(
 p_class uuid,
 p_token_hash text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE
 claimed_id uuid;
 claimed_participant uuid;
 claimed_certificate uuid;
BEGIN
 IF p_class IS NULL OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' THEN
  RAISE EXCEPTION 'invalid recovery token' USING ERRCODE='42501';
 END IF;
 UPDATE trainlive.certificate_claim_token t
 SET used_at=now()
 FROM trainlive.completion_certificate c
 WHERE t.class_id=p_class
  AND t.token_hash=p_token_hash
  AND t.used_at IS NULL
  AND t.revoked_at IS NULL
  AND t.expires_at > now()
  AND c.id=t.certificate_id
  AND c.class_id=t.class_id
  AND c.participant_id=t.participant_id
  AND c.status='issued'
 RETURNING t.id,t.participant_id,t.certificate_id
 INTO claimed_id,claimed_participant,claimed_certificate;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'recovery token invalid or expired' USING ERRCODE='42501';
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(claimed_participant,'participant_recovery',p_class,'certificate.recovery.redeem',claimed_certificate::text,jsonb_build_object('tokenId',claimed_id));
 RETURN jsonb_build_object('classId',p_class,'participantId',claimed_participant,'certificateId',claimed_certificate);
END $$;

REVOKE ALL ON FUNCTION
 trainlive.revoke_claim_tokens_on_certificate_revoke(),
 trainlive.issue_certificate_claim_token(uuid,uuid,text,integer),
 trainlive.redeem_certificate_claim_token(uuid,text)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
 trainlive.issue_certificate_claim_token(uuid,uuid,text,integer),
 trainlive.redeem_certificate_claim_token(uuid,text)
TO trainlive_app;
COMMIT;
