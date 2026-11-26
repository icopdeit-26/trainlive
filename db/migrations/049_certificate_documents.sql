BEGIN;
CREATE FUNCTION trainlive.certificate_document(p_class uuid,p_certificate uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('number',c.certificate_no,'name',c.participant_name,'title',c.training_title,'issuedAt',c.issued_at)
 INTO result FROM trainlive.completion_certificate c
 WHERE c.class_id=p_class AND c.id=p_certificate AND c.status='issued'
 AND (trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) OR (trainlive.claim_staff() IS NULL AND trainlive.own_scope(c.class_id,c.participant_id)));
 IF result IS NULL THEN RAISE EXCEPTION 'certificate unavailable' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;
-- High entropy certificate number acts as a verification locator, not authentication.
-- No personal information or score is returned publicly.
CREATE FUNCTION trainlive.verify_certificate(p_number text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
 SELECT COALESCE((SELECT jsonb_build_object('status',c.status,'issuedAt',c.issued_at,'revokedAt',c.revoked_at)
 FROM trainlive.completion_certificate c WHERE p_number ~ '^TL-[A-F0-9]{32}$' AND c.certificate_no=p_number AND c.status IN ('issued','revoked')),jsonb_build_object('status','not_found'))
$$;
REVOKE ALL ON FUNCTION trainlive.certificate_document(uuid,uuid),trainlive.verify_certificate(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.certificate_document(uuid,uuid),trainlive.verify_certificate(text) TO trainlive_app;
COMMIT;
