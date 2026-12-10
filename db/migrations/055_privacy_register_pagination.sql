BEGIN;
CREATE FUNCTION trainlive.privacy_retention_register_page(p_class uuid,p_page integer,p_size integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000000 OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'invalid pagination' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('page',p_page,'pageSize',p_size,'total',(SELECT count(*) FROM trainlive.privacy_retention_version WHERE organization_id=org),'classId',p_class,'canApprove',trainlive.has_enterprise_permission(p_class,'privacy.policy.approve'),'enforcement','disabled','versions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'category',v.category,'version',v.version_no,'retentionDays',v.retention_days,'justification',v.justification,'status',v.status,'proposedAt',v.proposed_at,'decidedAt',v.decided_at,'decisionNote',v.decision_note,'ownProposal',v.proposed_by=trainlive.claim_staff()) ORDER BY (v.status NOT IN ('pending','approved')),v.category,v.version_no DESC,v.id) FROM (SELECT * FROM trainlive.privacy_retention_version WHERE organization_id=org ORDER BY (status NOT IN ('pending','approved')), category, version_no DESC,id LIMIT p_size OFFSET ((p_page-1)::bigint*p_size)) v),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION trainlive.privacy_retention_register_page(uuid,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.privacy_retention_register_page(uuid,integer,integer) TO trainlive_app;
CREATE FUNCTION trainlive.privacy_subject_request_register_page(p_class uuid,p_page integer,p_size integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.request.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000000 OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'invalid pagination' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('page',p_page,'pageSize',p_size,'total',(SELECT count(*) FROM trainlive.privacy_subject_request WHERE organization_id=org),'classId',p_class,'canWrite',trainlive.has_enterprise_permission(p_class,'privacy.request.write'),'canApprove',trainlive.has_enterprise_permission(p_class,'privacy.request.approve'),'fulfillment','manual_only',
 'totals',(SELECT jsonb_build_object('open',count(*) FILTER(WHERE status NOT IN ('completed','rejected')),'overdue',count(*) FILTER(WHERE status NOT IN ('completed','rejected') AND due_at<now()),'completed',count(*) FILTER(WHERE status='completed')) FROM trainlive.privacy_subject_request WHERE organization_id=org),
 'requests',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'kind',v.kind,'reference',v.reference,'status',v.status,'receivedAt',v.received_at,'dueAt',v.due_at,'overdue',v.status NOT IN ('completed','rejected') AND v.due_at<now(),'independent',trainlive.claim_staff()<>v.created_by AND trainlive.claim_staff() IS DISTINCT FROM v.verified_by) ORDER BY (v.status IN ('completed','rejected')),v.due_at,v.id) FROM (SELECT * FROM trainlive.privacy_subject_request WHERE organization_id=org ORDER BY (status IN ('completed','rejected')),due_at,id LIMIT p_size OFFSET ((p_page-1)::bigint*p_size)) v),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION trainlive.privacy_subject_request_register_page(uuid,integer,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.privacy_subject_request_register_page(uuid,integer,integer) TO trainlive_app;
COMMIT;
