BEGIN;
-- Kirkpatrick Level 3 (Behavior) & Level 4 (Business Results) evidence registers.
-- Enforces independent maker-checker verification so L3/L4 impact is never claimed without attested evidence.

CREATE TABLE trainlive.evaluation_behavior_evidence(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL,
 participant_id uuid NOT NULL,
 action_plan_summary text NOT NULL CHECK(length(btrim(action_plan_summary)) BETWEEN 10 AND 1000),
 application_evidence text NOT NULL CHECK(length(btrim(application_evidence)) BETWEEN 10 AND 1000),
 supervisor_name text NOT NULL CHECK(length(btrim(supervisor_name)) BETWEEN 2 AND 160),
 behavioral_rating integer NOT NULL CHECK(behavioral_rating BETWEEN 1 AND 5),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','verified')),
 recorded_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 verified_by uuid REFERENCES trainlive.staff_user(id),
 verified_at timestamptz,
 verification_note text,
 FOREIGN KEY(class_id,participant_id) REFERENCES trainlive.participant(class_id,id),
 CHECK(verified_by IS DISTINCT FROM recorded_by),
 CHECK((status='submitted' AND verified_by IS NULL AND verified_at IS NULL AND verification_note IS NULL) OR
  (status='verified' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND verification_note IS NOT NULL AND length(btrim(verification_note)) BETWEEN 10 AND 1000))
);
CREATE INDEX eval_behavior_cls_idx ON trainlive.evaluation_behavior_evidence(class_id,status,recorded_at DESC);
ALTER TABLE trainlive.evaluation_behavior_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.evaluation_behavior_evidence FROM PUBLIC,trainlive_app;

CREATE TABLE trainlive.evaluation_business_result(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL REFERENCES trainlive.class_session(id),
 kpi_name text NOT NULL CHECK(length(btrim(kpi_name)) BETWEEN 4 AND 160),
 baseline_value numeric(14,2) NOT NULL,
 target_value numeric(14,2) NOT NULL,
 observed_value numeric(14,2) NOT NULL,
 measurement_unit text NOT NULL CHECK(length(btrim(measurement_unit)) BETWEEN 1 AND 40),
 measurement_period text NOT NULL CHECK(length(btrim(measurement_period)) BETWEEN 4 AND 80),
 evidence_ref text NOT NULL CHECK(length(btrim(evidence_ref)) BETWEEN 8 AND 300),
 status text NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed','verified')),
 recorded_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 verified_by uuid REFERENCES trainlive.staff_user(id),
 verified_at timestamptz,
 verification_note text,
 CHECK(verified_by IS DISTINCT FROM recorded_by),
 CHECK((status='proposed' AND verified_by IS NULL AND verified_at IS NULL AND verification_note IS NULL) OR
  (status='verified' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND verification_note IS NOT NULL AND length(btrim(verification_note)) BETWEEN 10 AND 1000))
);
CREATE INDEX eval_result_cls_idx ON trainlive.evaluation_business_result(class_id,status,recorded_at DESC);
ALTER TABLE trainlive.evaluation_business_result ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.evaluation_business_result FROM PUBLIC,trainlive_app;

CREATE FUNCTION trainlive.evaluation_l3_l4_register(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE actor uuid:=trainlive.claim_staff(); can_write boolean; can_verify boolean;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost','observer']) THEN
  RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
 END IF;
 can_write:=trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']);
 can_verify:=trainlive.can_create_class();
 RETURN jsonb_build_object(
  'classId',p_class,
  'canWrite',can_write,
  'canVerify',can_verify,
  'participants',CASE WHEN can_write THEN COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'name',display_name) ORDER BY display_name,id) FROM trainlive.participant WHERE class_id=p_class),'[]'::jsonb) ELSE '[]'::jsonb END,
  'behaviorSummary',jsonb_build_object(
   'total',(SELECT count(*) FROM trainlive.evaluation_behavior_evidence WHERE class_id=p_class),
   'verified',(SELECT count(*) FROM trainlive.evaluation_behavior_evidence WHERE class_id=p_class AND status='verified'),
   'verifiedMeanRating',(SELECT round(avg(behavioral_rating)::numeric,2) FROM trainlive.evaluation_behavior_evidence WHERE class_id=p_class AND status='verified')
  ),
  'behaviorEvidence',COALESCE((SELECT jsonb_agg(jsonb_build_object(
   'id',b.id,'participantId',b.participant_id,'participantName',p.display_name,'actionPlan',b.action_plan_summary,
   'evidence',b.application_evidence,'supervisorName',b.supervisor_name,'rating',b.behavioral_rating,
   'status',b.status,'recordedAt',b.recorded_at,'verifiedAt',b.verified_at,'verificationNote',b.verification_note,
   'ownRecord',b.recorded_by=actor
  ) ORDER BY (b.status<>'submitted'),b.recorded_at DESC,b.id)
  FROM trainlive.evaluation_behavior_evidence b
  JOIN trainlive.participant p ON p.class_id=b.class_id AND p.id=b.participant_id
  WHERE b.class_id=p_class),'[]'::jsonb),
  'resultSummary',jsonb_build_object(
   'total',(SELECT count(*) FROM trainlive.evaluation_business_result WHERE class_id=p_class),
   'verified',(SELECT count(*) FROM trainlive.evaluation_business_result WHERE class_id=p_class AND status='verified')
  ),
  'businessResults',COALESCE((SELECT jsonb_agg(jsonb_build_object(
   'id',r.id,'kpiName',r.kpi_name,'baseline',r.baseline_value,'target',r.target_value,'observed',r.observed_value,
   'unit',r.measurement_unit,'period',r.measurement_period,'evidenceRef',r.evidence_ref,
   'status',r.status,'recordedAt',r.recorded_at,'verifiedAt',r.verified_at,'verificationNote',r.verification_note,
   'ownRecord',r.recorded_by=actor
  ) ORDER BY (r.status<>'proposed'),r.recorded_at DESC,r.id)
  FROM trainlive.evaluation_business_result r WHERE r.class_id=p_class),'[]'::jsonb)
 );
END $$;

CREATE FUNCTION trainlive.record_behavior_evidence(
 p_class uuid,p_participant uuid,p_action_plan text,p_application_evidence text,p_supervisor_name text,p_rating integer
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE eid uuid;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action_plan IS NULL OR length(btrim(p_action_plan)) NOT BETWEEN 10 AND 1000 OR p_application_evidence IS NULL OR length(btrim(p_application_evidence)) NOT BETWEEN 10 AND 1000 OR p_supervisor_name IS NULL OR length(btrim(p_supervisor_name)) NOT BETWEEN 2 AND 160 OR p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'invalid behavior evidence' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM trainlive.participant WHERE class_id=p_class AND id=p_participant) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.evaluation_behavior_evidence(class_id,participant_id,action_plan_summary,application_evidence,supervisor_name,behavioral_rating,recorded_by)
 VALUES(p_class,p_participant,btrim(p_action_plan),btrim(p_application_evidence),btrim(p_supervisor_name),p_rating,trainlive.claim_staff()) RETURNING id INTO eid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'evaluation_maker',p_class,'evaluation.l3.record',eid::text,jsonb_build_object('rating',p_rating));
 RETURN eid;
END $$;

CREATE FUNCTION trainlive.verify_behavior_evidence(p_class uuid,p_evidence_id uuid,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid verification note' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.evaluation_behavior_evidence SET status='verified',verified_by=trainlive.claim_staff(),verified_at=now(),verification_note=btrim(p_note)
 WHERE id=p_evidence_id AND class_id=p_class AND status='submitted' AND recorded_by<>trainlive.claim_staff();
 IF NOT FOUND THEN RAISE EXCEPTION 'independent submitted behavior evidence required' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'evaluation_checker',p_class,'evaluation.l3.verify',p_evidence_id::text,'{}'::jsonb);
END $$;

CREATE FUNCTION trainlive.record_business_result(
 p_class uuid,p_kpi_name text,p_baseline numeric,p_target numeric,p_observed numeric,p_unit text,p_period text,p_evidence_ref text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE rid uuid;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_kpi_name IS NULL OR length(btrim(p_kpi_name)) NOT BETWEEN 4 AND 160 OR p_baseline IS NULL OR p_target IS NULL OR p_observed IS NULL OR p_unit IS NULL OR length(btrim(p_unit)) NOT BETWEEN 1 AND 40 OR p_period IS NULL OR length(btrim(p_period)) NOT BETWEEN 4 AND 80 OR p_evidence_ref IS NULL OR length(btrim(p_evidence_ref)) NOT BETWEEN 8 AND 300 THEN RAISE EXCEPTION 'invalid business result' USING ERRCODE='22023'; END IF;
 INSERT INTO trainlive.evaluation_business_result(class_id,kpi_name,baseline_value,target_value,observed_value,measurement_unit,measurement_period,evidence_ref,recorded_by)
 VALUES(p_class,btrim(p_kpi_name),p_baseline,p_target,p_observed,btrim(p_unit),btrim(p_period),btrim(p_evidence_ref),trainlive.claim_staff()) RETURNING id INTO rid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'evaluation_maker',p_class,'evaluation.l4.record',rid::text,jsonb_build_object('kpi',btrim(p_kpi_name)));
 RETURN rid;
END $$;

CREATE FUNCTION trainlive.verify_business_result(p_class uuid,p_result_id uuid,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid verification note' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.evaluation_business_result SET status='verified',verified_by=trainlive.claim_staff(),verified_at=now(),verification_note=btrim(p_note)
 WHERE id=p_result_id AND class_id=p_class AND status='proposed' AND recorded_by<>trainlive.claim_staff();
 IF NOT FOUND THEN RAISE EXCEPTION 'independent proposed result required' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'evaluation_checker',p_class,'evaluation.l4.verify',p_result_id::text,'{}'::jsonb);
END $$;

REVOKE ALL ON FUNCTION
 trainlive.evaluation_l3_l4_register(uuid),
 trainlive.record_behavior_evidence(uuid,uuid,text,text,text,integer),
 trainlive.verify_behavior_evidence(uuid,uuid,text),
 trainlive.record_business_result(uuid,text,numeric,numeric,numeric,text,text,text),
 trainlive.verify_business_result(uuid,uuid,text)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
 trainlive.evaluation_l3_l4_register(uuid),
 trainlive.record_behavior_evidence(uuid,uuid,text,text,text,integer),
 trainlive.verify_behavior_evidence(uuid,uuid,text),
 trainlive.record_business_result(uuid,text,numeric,numeric,numeric,text,text,text),
 trainlive.verify_business_result(uuid,uuid,text)
TO trainlive_app;
COMMIT;
