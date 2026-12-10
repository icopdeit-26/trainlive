BEGIN;
-- Append-only immutable decision history for formal attendance approvals & audited export.
CREATE TABLE trainlive.attendance_approval_history(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL,
 participant_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('submitted','approved','rejected')),
 actor_id uuid NOT NULL REFERENCES trainlive.staff_user(id),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 10 AND 1000),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(class_id,participant_id) REFERENCES trainlive.participant(class_id,id)
);
CREATE INDEX attendance_approval_history_cls_idx ON trainlive.attendance_approval_history(class_id,participant_id,recorded_at DESC,id);
ALTER TABLE trainlive.attendance_approval_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.attendance_approval_history FROM PUBLIC,trainlive_app;

-- Backfill existing attendance approval rows without duplicating history.
INSERT INTO trainlive.attendance_approval_history(class_id,participant_id,action,actor_id,note,recorded_at)
SELECT a.class_id,a.participant_id,'submitted',a.requested_by,a.evidence,a.requested_at
FROM trainlive.attendance_approval a;

INSERT INTO trainlive.attendance_approval_history(class_id,participant_id,action,actor_id,note,recorded_at)
SELECT a.class_id,a.participant_id,a.status,a.decided_by,a.decision_note,a.decided_at
FROM trainlive.attendance_approval a
WHERE a.status IN ('approved','rejected') AND a.decided_by IS NOT NULL AND a.decision_note IS NOT NULL;

CREATE FUNCTION trainlive.record_attendance_approval_history() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  INSERT INTO trainlive.attendance_approval_history(class_id,participant_id,action,actor_id,note,recorded_at)
  VALUES(NEW.class_id,NEW.participant_id,'submitted',NEW.requested_by,NEW.evidence,NEW.requested_at);
 ELSIF TG_OP='UPDATE' THEN
  IF NEW.status='pending' AND OLD.status='rejected' THEN
   INSERT INTO trainlive.attendance_approval_history(class_id,participant_id,action,actor_id,note,recorded_at)
   VALUES(NEW.class_id,NEW.participant_id,'submitted',NEW.requested_by,NEW.evidence,NEW.requested_at);
  ELSIF NEW.status IN ('approved','rejected') AND OLD.status='pending' AND NEW.decided_by IS NOT NULL THEN
   INSERT INTO trainlive.attendance_approval_history(class_id,participant_id,action,actor_id,note,recorded_at)
   VALUES(NEW.class_id,NEW.participant_id,NEW.status,NEW.decided_by,NEW.decision_note,COALESCE(NEW.decided_at,now()));
  END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER attendance_approval_history_trg
 AFTER INSERT OR UPDATE ON trainlive.attendance_approval
 FOR EACH ROW EXECUTE FUNCTION trainlive.record_attendance_approval_history();

CREATE FUNCTION trainlive.attendance_approval_history_list(p_class uuid,p_participant uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost','observer']) THEN
  RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
 END IF;
 RETURN COALESCE((
  SELECT jsonb_agg(jsonb_build_object(
   'id',h.id,
   'participantId',h.participant_id,
   'participantName',p.display_name,
   'action',h.action,
   'actorName',s.display_name,
   'note',h.note,
   'recordedAt',h.recorded_at
  ) ORDER BY h.recorded_at DESC,h.id DESC)
  FROM trainlive.attendance_approval_history h
  JOIN trainlive.participant p ON p.class_id=h.class_id AND p.id=h.participant_id
  JOIN trainlive.staff_user s ON s.id=h.actor_id
  WHERE h.class_id=p_class AND (p_participant IS NULL OR h.participant_id=p_participant)
 ),'[]'::jsonb);
END $$;

CREATE FUNCTION trainlive.attendance_approval_export_rows(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE rows_json jsonb; class_name text;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost','observer']) THEN
  RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
 END IF;
 SELECT name INTO class_name FROM trainlive.class_session WHERE id=p_class;
 SELECT COALESCE(jsonb_agg(jsonb_build_object(
  'participantName',p.display_name,
  'unit',p.unit,
  'status',COALESCE(a.status,'unreviewed'),
  'evidence',COALESCE(a.evidence,''),
  'requestedBy',COALESCE(req.display_name,''),
  'requestedAt',a.requested_at,
  'decidedBy',COALESCE(dec.display_name,''),
  'decidedAt',a.decided_at,
  'decisionNote',COALESCE(a.decision_note,'')
 ) ORDER BY p.display_name,p.id),'[]'::jsonb)
 INTO rows_json
 FROM trainlive.participant p
 LEFT JOIN trainlive.attendance_approval a ON a.class_id=p.class_id AND a.participant_id=p.id
 LEFT JOIN trainlive.staff_user req ON req.id=a.requested_by
 LEFT JOIN trainlive.staff_user dec ON dec.id=a.decided_by
 WHERE p.class_id=p_class;

 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'attendance_exporter',p_class,'attendance.export',p_class::text,jsonb_build_object('rowCount',jsonb_array_length(rows_json)));

 RETURN jsonb_build_object('classId',p_class,'className',COALESCE(class_name,''),'rows',rows_json);
END $$;

REVOKE ALL ON FUNCTION
 trainlive.record_attendance_approval_history(),
 trainlive.attendance_approval_history_list(uuid,uuid),
 trainlive.attendance_approval_export_rows(uuid)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
 trainlive.attendance_approval_history_list(uuid,uuid),
 trainlive.attendance_approval_export_rows(uuid)
TO trainlive_app;
COMMIT;
