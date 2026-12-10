BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('content.read'),('content.author'),('content.review');
INSERT INTO trainlive.enterprise_role_permission VALUES
 ('platform_super_admin','content.read'),('platform_super_admin','content.author'),('platform_super_admin','content.review'),
 ('tenant_admin','content.read'),('corporate_university','content.read'),('corporate_university','content.author'),
 ('content_developer','content.read'),('content_developer','content.author'),('content_reviewer','content.read'),('content_reviewer','content.review');
CREATE TABLE trainlive.content_authoring_review(
 version_id uuid PRIMARY KEY REFERENCES trainlive.content_version(id),
 author_id uuid NOT NULL REFERENCES trainlive.staff_user(id),
 state text NOT NULL DEFAULT 'editing' CHECK(state IN ('editing','submitted','published','returned')),
 reviewer_id uuid REFERENCES trainlive.staff_user(id),
 review_note text NOT NULL DEFAULT '',
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(reviewer_id IS DISTINCT FROM author_id)
);
ALTER TABLE trainlive.content_authoring_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.content_authoring_review FROM PUBLIC,trainlive_app;
-- Separate draft workspace. Existing seeded and published versions are never modified.
CREATE FUNCTION trainlive.enterprise_content_catalog(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'content.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('programs',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'code',p.code) ORDER BY p.title,p.id) FROM trainlive.program p WHERE p.organization_id=org),'[]'::jsonb),
 'versions',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v.id,'programId',v.program_id,'version',v.version_no,'status',v.status,'reviewState',r.state,'reviewNote',r.review_note,'ownDraft',r.author_id=trainlive.claim_staff(),'itemCount',(SELECT count(*) FROM trainlive.content_item i WHERE i.content_version_id=v.id),'worksheetCount',(SELECT count(*) FROM trainlive.worksheet_template w WHERE w.content_version_id=v.id)) ORDER BY v.program_id,v.version_no DESC)
 FROM trainlive.content_version v JOIN trainlive.program p ON p.id=v.program_id LEFT JOIN trainlive.content_authoring_review r ON r.version_id=v.id WHERE p.organization_id=org),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.enterprise_content_clone(p_class uuid,p_source uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; prog uuid; version_num integer; result uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'content.author') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=p_class;
 SELECT v.program_id INTO prog FROM trainlive.content_version v JOIN trainlive.program p ON p.id=v.program_id WHERE v.id=p_source AND p.organization_id=org AND v.status='published';
 IF prog IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM trainlive.program WHERE id=prog FOR UPDATE;
 -- Reserve the source program's version numbers; seed tooling must not overwrite this draft.
 SELECT greatest(COALESCE(max(version_no),0),999)+1 INTO version_num FROM trainlive.content_version WHERE program_id=prog;
 INSERT INTO trainlive.content_version(program_id,version_no,status,source_yaml) VALUES(prog,version_num,'draft','enterprise-authoring') RETURNING id INTO result;
 INSERT INTO trainlive.content_item(content_version_id,item_key,type,module_no,slide_ref,order_no,payload)
 SELECT result,item_key,type,module_no,slide_ref,order_no,payload FROM trainlive.content_item WHERE content_version_id=p_source;
 INSERT INTO trainlive.worksheet_template(content_version_id,ws_key,title,module_no,slide_ref,payload)
 SELECT result,ws_key,title,module_no,slide_ref,payload FROM trainlive.worksheet_template WHERE content_version_id=p_source;
 INSERT INTO trainlive.content_authoring_review(version_id,author_id) VALUES(result,trainlive.claim_staff());
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'content_author',p_class,'content.clone',result::text,jsonb_build_object('sourceVersion',p_source));
 RETURN result;
END $$;
CREATE FUNCTION trainlive.enterprise_content_preview(p_class uuid,p_version uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'content.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=p_class;
 IF NOT EXISTS(SELECT 1 FROM trainlive.content_version v JOIN trainlive.program p ON p.id=v.program_id WHERE v.id=p_version AND p.organization_id=org) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('items',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'key',i.item_key,'type',i.type,'payload',i.payload) ORDER BY i.order_no,i.id) FROM trainlive.content_item i WHERE i.content_version_id=p_version),'[]'::jsonb));
END $$;
CREATE FUNCTION trainlive.enterprise_content_edit(p_class uuid,p_version uuid,p_item uuid,p_title text,p_prompt text,p_timer integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'content.author') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=p_class;
 PERFORM 1 FROM trainlive.content_authoring_review r JOIN trainlive.content_version v ON v.id=r.version_id JOIN trainlive.program p ON p.id=v.program_id WHERE r.version_id=p_version AND p.organization_id=org AND r.author_id=trainlive.claim_staff() AND r.state IN ('editing','returned') AND v.status='draft' FOR UPDATE OF r,v;
 IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 3 AND 160 OR p_title ~ '[[:cntrl:]<>]' OR p_prompt IS NULL OR length(p_prompt)>4000 OR p_timer IS NULL OR p_timer NOT BETWEEN 0 AND 86400 THEN RAISE EXCEPTION 'invalid content' USING ERRCODE='22023'; END IF;
 -- Restrict editing to known runtime-compatible fields and item types.
 UPDATE trainlive.content_item SET payload=payload||jsonb_build_object('title',btrim(p_title),'prompt',p_prompt,'timer_sec',p_timer) WHERE id=p_item AND content_version_id=p_version AND type IN ('single_choice','multi_choice','open_text');
 IF NOT FOUND THEN RAISE EXCEPTION 'item not editable' USING ERRCODE='22023'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'content_author',p_class,'content.item.edit',p_item::text,jsonb_build_object('versionId',p_version));
END $$;
CREATE FUNCTION trainlive.enterprise_content_transition(p_class uuid,p_version uuid,p_action text,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; r trainlive.content_authoring_review%ROWTYPE;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('submit','publish','return') OR p_note IS NULL OR length(p_note)>1000 THEN RAISE EXCEPTION 'invalid action' USING ERRCODE='22023'; END IF;
 IF NOT trainlive.has_enterprise_permission(p_class,CASE WHEN p_action='submit' THEN 'content.author' ELSE 'content.review' END) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session s JOIN trainlive.program p ON p.id=s.program_id WHERE s.id=p_class;
 SELECT ar.* INTO r FROM trainlive.content_authoring_review ar JOIN trainlive.content_version v ON v.id=ar.version_id JOIN trainlive.program p ON p.id=v.program_id WHERE ar.version_id=p_version AND p.organization_id=org AND v.status='draft' FOR UPDATE OF ar,v;
 IF NOT FOUND THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_action='submit' THEN
 IF r.author_id IS DISTINCT FROM trainlive.claim_staff() OR r.state NOT IN ('editing','returned') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM trainlive.content_item WHERE content_version_id=p_version) THEN RAISE EXCEPTION 'empty content' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.content_authoring_review SET state='submitted',reviewer_id=NULL,review_note='',updated_at=now() WHERE version_id=p_version;
 ELSE
 IF r.author_id=trainlive.claim_staff() OR r.state<>'submitted' THEN RAISE EXCEPTION 'independent review required' USING ERRCODE='42501'; END IF;
 IF p_action='publish' THEN
 UPDATE trainlive.content_version SET status='published',published_at=now() WHERE id=p_version;
 END IF;
 UPDATE trainlive.content_authoring_review SET state=CASE WHEN p_action='publish' THEN 'published' ELSE 'returned' END,reviewer_id=trainlive.claim_staff(),review_note=p_note,updated_at=now() WHERE version_id=p_version;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'content_workflow',p_class,'content.'||p_action,p_version::text,'{}'::jsonb);
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_content_catalog(uuid),trainlive.enterprise_content_clone(uuid,uuid),trainlive.enterprise_content_preview(uuid,uuid),trainlive.enterprise_content_edit(uuid,uuid,uuid,text,text,integer),trainlive.enterprise_content_transition(uuid,uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_content_catalog(uuid),trainlive.enterprise_content_clone(uuid,uuid),trainlive.enterprise_content_preview(uuid,uuid),trainlive.enterprise_content_edit(uuid,uuid,uuid,text,text,integer),trainlive.enterprise_content_transition(uuid,uuid,text,text) TO trainlive_app;
COMMIT;
