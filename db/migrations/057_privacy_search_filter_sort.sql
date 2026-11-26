BEGIN;
CREATE FUNCTION trainlive.privacy_retention_register_query(
 p_class uuid,
 p_page integer,
 p_size integer,
 p_status text DEFAULT 'all',
 p_category text DEFAULT 'all',
 p_search text DEFAULT '',
 p_sort text DEFAULT 'priority'
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE
 org uuid;
 v_status text:=COALESCE(NULLIF(btrim(p_status),''),'all');
 v_category text:=COALESCE(NULLIF(btrim(p_category),''),'all');
 v_search text:=btrim(COALESCE(p_search,''));
 v_sort text:=COALESCE(NULLIF(btrim(p_sort),''),'priority');
 filtered_total bigint;
 rows_json jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000000 OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'invalid pagination' USING ERRCODE='22023'; END IF;
 IF v_status NOT IN ('all','pending','approved','rejected','superseded') THEN RAISE EXCEPTION 'invalid status filter' USING ERRCODE='22023'; END IF;
 IF v_category NOT IN ('all','participant_profile','assessment','worksheet','attendance','certificate','audit','followup') THEN RAISE EXCEPTION 'invalid category filter' USING ERRCODE='22023'; END IF;
 IF length(v_search) > 120 THEN RAISE EXCEPTION 'invalid search' USING ERRCODE='22023'; END IF;
 IF v_sort NOT IN ('priority','newest','category','days_desc','days_asc') THEN RAISE EXCEPTION 'invalid sort' USING ERRCODE='22023'; END IF;

 SELECT count(*) INTO filtered_total
 FROM trainlive.privacy_retention_version v
 WHERE v.organization_id=org
  AND (v_status='all' OR v.status=v_status)
  AND (v_category='all' OR v.category=v_category)
  AND (v_search='' OR strpos(lower(v.category||' '||v.justification||' '||COALESCE(v.decision_note,'')), lower(v_search))>0);

 SELECT COALESCE(jsonb_agg(jsonb_build_object(
  'id',v.id,
  'category',v.category,
  'version',v.version_no,
  'retentionDays',v.retention_days,
  'justification',v.justification,
  'status',v.status,
  'proposedAt',v.proposed_at,
  'decidedAt',v.decided_at,
  'decisionNote',v.decision_note,
  'ownProposal',v.proposed_by=trainlive.claim_staff()
 ) ORDER BY v.ord),'[]'::jsonb)
 INTO rows_json
 FROM (
  SELECT w.*, row_number() OVER () AS ord
  FROM (
   SELECT v.*
   FROM trainlive.privacy_retention_version v
   WHERE v.organization_id=org
    AND (v_status='all' OR v.status=v_status)
    AND (v_category='all' OR v.category=v_category)
    AND (v_search='' OR strpos(lower(v.category||' '||v.justification||' '||COALESCE(v.decision_note,'')), lower(v_search))>0)
   ORDER BY
    CASE WHEN v_sort='priority' THEN (CASE WHEN v.status IN ('pending','approved') THEN 0 ELSE 1 END) END ASC,
    CASE WHEN v_sort='newest' THEN v.proposed_at END DESC,
    CASE WHEN v_sort='days_desc' THEN v.retention_days END DESC,
    CASE WHEN v_sort='days_asc' THEN v.retention_days END ASC,
    v.category ASC,
    v.version_no DESC,
    v.id ASC
   LIMIT p_size OFFSET ((p_page-1)::bigint*p_size)
  ) w
 ) v;

 RETURN jsonb_build_object(
  'page',p_page,
  'pageSize',p_size,
  'total',filtered_total,
  'classId',p_class,
  'canApprove',trainlive.has_enterprise_permission(p_class,'privacy.policy.approve'),
  'enforcement','disabled',
  'statusCounts',(
   SELECT jsonb_build_object(
    'approved',count(*) FILTER(WHERE status='approved'),
    'pending',count(*) FILTER(WHERE status='pending'),
    'rejected',count(*) FILTER(WHERE status='rejected'),
    'superseded',count(*) FILTER(WHERE status='superseded')
   )
   FROM trainlive.privacy_retention_version
   WHERE organization_id=org
  ),
  'approvedByCategory',COALESCE((
   SELECT jsonb_object_agg(category,jsonb_build_object(
    'id',id,'version',version_no,'retentionDays',retention_days,'justification',justification,'decidedAt',decided_at
   ))
   FROM trainlive.privacy_retention_version
   WHERE organization_id=org AND status='approved'
  ),'{}'::jsonb),
  'versions',rows_json
 );
END $$;

CREATE FUNCTION trainlive.privacy_subject_request_register_query(
 p_class uuid,
 p_page integer,
 p_size integer,
 p_status text DEFAULT 'all',
 p_kind text DEFAULT 'all',
 p_search text DEFAULT '',
 p_overdue_only boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE
 org uuid;
 v_status text:=COALESCE(NULLIF(btrim(p_status),''),'all');
 v_kind text:=COALESCE(NULLIF(btrim(p_kind),''),'all');
 v_search text:=btrim(COALESCE(p_search,''));
 v_overdue boolean:=COALESCE(p_overdue_only,false);
 filtered_total bigint;
 rows_json jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.request.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 1000000 OR p_size IS NULL OR p_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'invalid pagination' USING ERRCODE='22023'; END IF;
 IF v_status NOT IN ('all','received','verified','approved','rejected','completed') THEN RAISE EXCEPTION 'invalid status filter' USING ERRCODE='22023'; END IF;
 IF v_kind NOT IN ('all','access','correction','erasure','restriction','withdrawal','portability','objection','other') THEN RAISE EXCEPTION 'invalid kind filter' USING ERRCODE='22023'; END IF;
 IF length(v_search) > 120 THEN RAISE EXCEPTION 'invalid search' USING ERRCODE='22023'; END IF;

 SELECT count(*) INTO filtered_total
 FROM trainlive.privacy_subject_request r
 WHERE r.organization_id=org
  AND (v_status='all' OR r.status=v_status)
  AND (v_kind='all' OR r.kind=v_kind)
  AND (NOT v_overdue OR (r.status NOT IN ('completed','rejected') AND r.due_at<now()))
  AND (v_search='' OR strpos(lower(r.reference), lower(v_search))>0);

 SELECT COALESCE(jsonb_agg(jsonb_build_object(
  'id',v.id,
  'kind',v.kind,
  'reference',v.reference,
  'status',v.status,
  'receivedAt',v.received_at,
  'dueAt',v.due_at,
  'overdue',v.status NOT IN ('completed','rejected') AND v.due_at<now(),
  'independent',trainlive.claim_staff()<>v.created_by AND trainlive.claim_staff() IS DISTINCT FROM v.verified_by
 ) ORDER BY (v.status IN ('completed','rejected')),v.due_at,v.id),'[]'::jsonb)
 INTO rows_json
 FROM (
  SELECT r.*
  FROM trainlive.privacy_subject_request r
  WHERE r.organization_id=org
   AND (v_status='all' OR r.status=v_status)
   AND (v_kind='all' OR r.kind=v_kind)
   AND (NOT v_overdue OR (r.status NOT IN ('completed','rejected') AND r.due_at<now()))
   AND (v_search='' OR strpos(lower(r.reference), lower(v_search))>0)
  ORDER BY (r.status IN ('completed','rejected')),r.due_at,r.id
  LIMIT p_size OFFSET ((p_page-1)::bigint*p_size)
 ) v;

 RETURN jsonb_build_object(
  'page',p_page,
  'pageSize',p_size,
  'total',filtered_total,
  'classId',p_class,
  'canWrite',trainlive.has_enterprise_permission(p_class,'privacy.request.write'),
  'canApprove',trainlive.has_enterprise_permission(p_class,'privacy.request.approve'),
  'fulfillment','manual_only',
  'totals',(
   SELECT jsonb_build_object(
    'open',count(*) FILTER(WHERE status NOT IN ('completed','rejected')),
    'overdue',count(*) FILTER(WHERE status NOT IN ('completed','rejected') AND due_at<now()),
    'completed',count(*) FILTER(WHERE status='completed')
   )
   FROM trainlive.privacy_subject_request
   WHERE organization_id=org
  ),
  'requests',rows_json
 );
END $$;

REVOKE ALL ON FUNCTION
 trainlive.privacy_retention_register_query(uuid,integer,integer,text,text,text,text),
 trainlive.privacy_subject_request_register_query(uuid,integer,integer,text,text,text,boolean)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
 trainlive.privacy_retention_register_query(uuid,integer,integer,text,text,text,text),
 trainlive.privacy_subject_request_register_query(uuid,integer,integer,text,text,text,boolean)
TO trainlive_app;
COMMIT;
