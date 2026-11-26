BEGIN;
ALTER TABLE trainlive.worksheet_submission ADD UNIQUE(class_id,id);
CREATE TABLE trainlive.worksheet_review (
 class_id uuid NOT NULL, submission_id uuid NOT NULL,
 accuracy integer NOT NULL CHECK(accuracy BETWEEN 0 AND 40),
 completeness integer NOT NULL CHECK(completeness BETWEEN 0 AND 30),
 analysis integer NOT NULL CHECK(analysis BETWEEN 0 AND 30),
 score integer GENERATED ALWAYS AS (accuracy+completeness+analysis) STORED,
 feedback text NOT NULL CHECK(length(feedback)<=4000),
 reviewer_id uuid NOT NULL REFERENCES trainlive.staff_user(id),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(class_id,submission_id),
 FOREIGN KEY(class_id,submission_id) REFERENCES trainlive.worksheet_submission(class_id,id)
);
ALTER TABLE trainlive.worksheet_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.worksheet_review FROM PUBLIC,trainlive_app;
CREATE FUNCTION trainlive.worksheet_review_workspace(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('classId',p_class,'worksheets',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',w.id,'title',w.title,'key',w.ws_key,'dueAt',w.due_at) ORDER BY w.ws_key) FROM trainlive.class_worksheet w WHERE w.class_id=p_class),'[]'::jsonb),
 'submissions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.id,'worksheetId',s.class_worksheet_id,'participant',p.display_name,'unit',p.unit,'data',s.data_json,'submittedAt',s.submitted_at,'review',CASE WHEN r.submission_id IS NULL THEN NULL ELSE jsonb_build_object('accuracy',r.accuracy,'completeness',r.completeness,'analysis',r.analysis,'score',r.score,'feedback',r.feedback,'reviewedAt',r.reviewed_at) END) ORDER BY s.submitted_at,s.id) FROM trainlive.worksheet_submission s JOIN trainlive.participant p ON p.class_id=s.class_id AND p.id=s.participant_id LEFT JOIN trainlive.worksheet_review r ON r.class_id=s.class_id AND r.submission_id=s.id WHERE s.class_id=p_class AND s.status='submitted'),'[]'::jsonb));
END $$;
CREATE FUNCTION trainlive.save_worksheet_review(p_class uuid,p_submission uuid,p_accuracy integer,p_completeness integer,p_analysis integer,p_feedback text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result integer;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.staff_scope(p_class,ARRAY['facilitator','cohost']) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_accuracy IS NULL OR p_accuracy NOT BETWEEN 0 AND 40 OR p_completeness IS NULL OR p_completeness NOT BETWEEN 0 AND 30 OR p_analysis IS NULL OR p_analysis NOT BETWEEN 0 AND 30 OR p_feedback IS NULL OR length(p_feedback)>4000 THEN RAISE EXCEPTION 'invalid rubric' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM trainlive.worksheet_submission WHERE class_id=p_class AND id=p_submission AND status='submitted' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'submission unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.worksheet_review(class_id,submission_id,accuracy,completeness,analysis,feedback,reviewer_id) VALUES(p_class,p_submission,p_accuracy,p_completeness,p_analysis,p_feedback,trainlive.claim_staff())
 ON CONFLICT(class_id,submission_id) DO UPDATE SET accuracy=EXCLUDED.accuracy,completeness=EXCLUDED.completeness,analysis=EXCLUDED.analysis,feedback=EXCLUDED.feedback,reviewer_id=EXCLUDED.reviewer_id,reviewed_at=now() RETURNING score INTO result;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'worksheet_reviewer',p_class,'worksheet.review',p_submission::text,jsonb_build_object('score',result,'accuracy',p_accuracy,'completeness',p_completeness,'analysis',p_analysis));
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.worksheet_review_workspace(uuid),trainlive.save_worksheet_review(uuid,uuid,integer,integer,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.worksheet_review_workspace(uuid),trainlive.save_worksheet_review(uuid,uuid,integer,integer,integer,text) TO trainlive_app;
COMMIT;
