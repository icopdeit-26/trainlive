BEGIN;
CREATE INDEX attendance_class_event_time_idx ON trainlive.attendance_log(class_id,event,at);
CREATE FUNCTION trainlive.attendance_overview(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR trainlive.claim_staff() IS NULL OR NOT trainlive.staff_scope(p_class) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH bounds AS (
 SELECT id,start_at,end_at,status,capacity,least(end_at,now()) AS cutoff FROM trainlive.class_session WHERE id=p_class
 ), events AS (
 SELECT a.participant_id,count(*) FILTER(WHERE a.event='heartbeat') AS heartbeat_events,
 count(DISTINCT date_trunc('minute',a.at AT TIME ZONE 'UTC')) FILTER(WHERE a.event='heartbeat') AS active_minutes,
 min(a.at) AS first_event,max(a.at) AS last_event
 FROM trainlive.attendance_log a JOIN bounds b ON a.class_id=b.id
 WHERE a.at>=b.start_at AND a.at<b.cutoff GROUP BY a.participant_id
 ), roster AS (
 SELECT p.id,p.display_name,p.unit,p.joined_at,p.last_seen_at,
 COALESCE(e.heartbeat_events,0) AS heartbeat_events,COALESCE(e.active_minutes,0) AS active_minutes,e.first_event,e.last_event
 FROM trainlive.participant p LEFT JOIN events e ON e.participant_id=p.id WHERE p.class_id=p_class
 ), stats AS (
 SELECT count(*) AS joined,count(*) FILTER(WHERE active_minutes>0) AS observed,
 count(*) FILTER(WHERE last_seen_at>=now()-interval '90 seconds') AS recently_seen,
 COALESCE(sum(active_minutes),0) AS active_minutes_total FROM roster
 )
 SELECT jsonb_build_object('classId',b.id,'status',b.status,'startAt',b.start_at,'endAt',b.end_at,'asOf',now(),'capacity',b.capacity,
 'scheduledMinutes',ceil(extract(epoch FROM b.end_at-b.start_at)/60)::int,
 'elapsedMinutes',greatest(0,ceil(extract(epoch FROM b.cutoff-b.start_at)/60))::int,
 'joined',s.joined,'observed',s.observed,'recentlySeen',s.recently_seen,'activeMinutesTotal',s.active_minutes_total,
 'participants',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',r.id,'name',r.display_name,'unit',r.unit,'joinedAt',r.joined_at,'lastSeenAt',r.last_seen_at,'heartbeatEvents',r.heartbeat_events,'observedMinutes',r.active_minutes,'firstEvent',r.first_event,'lastEvent',r.last_event,'observedPct',CASE WHEN b.cutoff>b.start_at THEN least(100,round(100.0*r.active_minutes/NULLIF(ceil(extract(epoch FROM b.cutoff-b.start_at)/60),0),1)) ELSE NULL END) ORDER BY r.display_name,r.id) FROM roster r),'[]'::jsonb))
 INTO result FROM bounds b CROSS JOIN stats s;
 IF result IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.attendance_overview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.attendance_overview(uuid) TO trainlive_app;
COMMIT;
