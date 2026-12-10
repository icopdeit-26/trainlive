BEGIN;
CREATE FUNCTION trainlive.own_certificates(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR trainlive.claim_staff() IS NOT NULL OR trainlive.claim_participant() IS NULL OR NOT EXISTS(SELECT 1 FROM trainlive.participant WHERE class_id=p_class AND id=trainlive.claim_participant()) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('classId',p_class,'certificates',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'number',certificate_no,'title',training_title,'status',status,'issuedAt',issued_at,'revokedAt',revoked_at) ORDER BY issued_at DESC,id) FROM trainlive.completion_certificate WHERE class_id=p_class AND participant_id=trainlive.claim_participant() AND status IN ('issued','revoked')),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION trainlive.own_certificates(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.own_certificates(uuid) TO trainlive_app;
COMMIT;
