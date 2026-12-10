BEGIN;
-- Class-bound live monitoring; no participant identities or answer keys.
CREATE FUNCTION trainlive.live_session_monitor(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR trainlive.claim_staff() IS NULL OR NOT trainlive.staff_scope(p_class) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('classId',c.id,'status',c.status,'capacity',c.capacity,'serverTime',now(),
 'joined',(SELECT count(*) FROM trainlive.participant p WHERE p.class_id=c.id),
 'recentlySeen',(SELECT count(*) FROM trainlive.participant p WHERE p.class_id=c.id AND p.last_seen_at>=now()-interval '90 seconds'),
 'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'key',i.item_key,'title',COALESCE(i.payload->>'title',i.item_key),'type',i.type,'state',i.state,'timer',i.timer_sec,'openedAt',i.opened_at,'deadline',CASE WHEN i.state='open' AND i.timer_sec>0 THEN i.opened_at+make_interval(secs=>i.timer_sec) ELSE NULL END,'responses',(SELECT count(*) FROM trainlive.response r WHERE r.class_id=c.id AND r.class_item_id=i.id)) ORDER BY i.order_no,i.id) FROM trainlive.class_item i WHERE i.class_id=c.id AND NOT i.hidden),'[]'::jsonb))
 INTO result FROM trainlive.class_session c WHERE c.id=p_class;
 IF result IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.live_session_monitor(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.live_session_monitor(uuid) TO trainlive_app;
CREATE INDEX ON trainlive.participant(class_id,last_seen_at);
COMMIT;
