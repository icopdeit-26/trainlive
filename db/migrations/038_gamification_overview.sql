BEGIN;
CREATE FUNCTION trainlive.gamification_overview(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF p_class IS NULL OR p_class IS DISTINCT FROM trainlive.claim_class() OR trainlive.claim_staff() IS NULL OR NOT trainlive.staff_scope(p_class) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 WITH totals AS (
 SELECT p.id,COALESCE(sum(l.points),0) AS points,count(l.id) AS events
 FROM trainlive.participant p LEFT JOIN trainlive.point_ledger l ON l.class_id=p.class_id AND l.participant_id=p.id
 WHERE p.class_id=p_class GROUP BY p.id
 ), reasons AS (
 SELECT reason,count(*) AS events,sum(points) AS points FROM trainlive.point_ledger WHERE class_id=p_class GROUP BY reason
 )
 SELECT jsonb_build_object('classId',p_class,'participants',count(*),'engaged',count(*) FILTER(WHERE points>0),'totalPoints',COALESCE(sum(points),0),'awardEvents',COALESCE(sum(events),0),'averagePoints',round(avg(points),1),'highestPoints',COALESCE(max(points),0),
 'distribution',jsonb_build_object('zero',count(*) FILTER(WHERE points=0),'low',count(*) FILTER(WHERE points BETWEEN 1 AND 49),'medium',count(*) FILTER(WHERE points BETWEEN 50 AND 99),'high',count(*) FILTER(WHERE points>=100)),
 'reasons',COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.reason) FROM reasons r),'[]'::jsonb)) INTO result FROM totals;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION trainlive.gamification_overview(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.gamification_overview(uuid) TO trainlive_app;
COMMIT;
