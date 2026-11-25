BEGIN;
-- Class flow metadata is editable only by authorized Super Admin before class starts.
CREATE FUNCTION trainlive.class_flow_config(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('status',c.status,'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'key',i.item_key,'title',COALESCE(i.payload->>'title',i.item_key),'type',i.type,'timer',i.timer_sec,'hidden',i.hidden) ORDER BY i.order_no,i.id) FROM trainlive.class_item i WHERE i.class_id=c.id),'[]'::jsonb)) INTO result FROM trainlive.class_session c WHERE c.id=p_class;
 RETURN result;
END $$;
CREATE FUNCTION trainlive.save_class_flow(p_class uuid,p_items jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE state text; total integer;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT status INTO state FROM trainlive.class_session WHERE id=p_class FOR UPDATE;
 IF state IS DISTINCT FROM 'scheduled' THEN RAISE EXCEPTION 'class flow locked' USING ERRCODE='22023'; END IF;
 SELECT count(*) INTO total FROM trainlive.class_item WHERE class_id=p_class;
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid flow' USING ERRCODE='22023'; END IF;
 IF total<1 OR total>500 OR jsonb_array_length(p_items)<>total THEN RAISE EXCEPTION 'invalid flow count' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_items) AS x(id uuid,timer integer,hidden boolean) WHERE x.id IS NULL OR x.timer IS NULL OR x.timer NOT BETWEEN 0 AND 86400 OR x.hidden IS NULL OR NOT EXISTS(SELECT 1 FROM trainlive.class_item i WHERE i.class_id=p_class AND i.id=x.id)) OR (SELECT count(DISTINCT x.id) FROM jsonb_to_recordset(p_items) AS x(id uuid))<>total THEN RAISE EXCEPTION 'invalid flow items' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.class_item i SET order_no=x.ord::integer,timer_sec=(x.val->>'timer')::integer,hidden=(x.val->>'hidden')::boolean FROM jsonb_array_elements(p_items) WITH ORDINALITY AS x(val,ord) WHERE i.class_id=p_class AND i.id=(x.val->>'id')::uuid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(trainlive.claim_staff(),'super_admin',p_class,'class.flow.configure',p_class::text,jsonb_build_object('itemCount',total));
END $$;
REVOKE ALL ON FUNCTION trainlive.class_flow_config(uuid),trainlive.save_class_flow(uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.class_flow_config(uuid),trainlive.save_class_flow(uuid,jsonb) TO trainlive_app;
COMMIT;
