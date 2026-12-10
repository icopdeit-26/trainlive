BEGIN;
-- The HTTP API already prevents edits after submission. Enforce this at RLS too.
ALTER POLICY submission_update ON trainlive.worksheet_submission
 USING (trainlive.own_scope(class_id,participant_id) AND status='draft')
 WITH CHECK (trainlive.own_scope(class_id,participant_id));
-- Protect the exact reviewed artifact even against accidental privileged updates.
-- LK2 regeneration can still update unreviewed automatic worksheets.
CREATE FUNCTION trainlive.guard_reviewed_worksheet() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF (NEW.data_json,NEW.status,NEW.submitted_at,NEW.class_id,NEW.class_worksheet_id,NEW.participant_id,NEW.id)
 IS DISTINCT FROM (OLD.data_json,OLD.status,OLD.submitted_at,OLD.class_id,OLD.class_worksheet_id,OLD.participant_id,OLD.id)
 AND EXISTS(SELECT 1 FROM trainlive.worksheet_review WHERE class_id=OLD.class_id AND submission_id=OLD.id)
 THEN RAISE EXCEPTION 'reviewed worksheet is immutable' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION trainlive.guard_reviewed_worksheet() FROM PUBLIC;
CREATE TRIGGER reviewed_worksheet_immutable BEFORE UPDATE ON trainlive.worksheet_submission
 FOR EACH ROW EXECUTE FUNCTION trainlive.guard_reviewed_worksheet();
COMMIT;
