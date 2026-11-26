BEGIN;
INSERT INTO trainlive.enterprise_permission VALUES ('calendar.read'),('calendar.create');
INSERT INTO trainlive.enterprise_role_permission VALUES
 ('platform_super_admin','calendar.read'),('platform_super_admin','calendar.create'),
 ('tenant_admin','calendar.read'),('corporate_university','calendar.read'),('hrd','calendar.read'),('executive','calendar.read'),('auditor','calendar.read');
CREATE FUNCTION trainlive.enterprise_calendar(p_class uuid,p_from date,p_to date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; result jsonb;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'calendar.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>92 THEN RAISE EXCEPTION 'invalid period' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('organization',o.name,
 'programs',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'code',p.code) ORDER BY p.title,p.id) FROM trainlive.program p WHERE p.organization_id=org AND EXISTS(SELECT 1 FROM trainlive.content_version v WHERE v.program_id=p.id AND v.status='published')),'[]'::jsonb),
 'classes',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'batch',c.batch_no,'programId',p.id,'program',p.title,'startAt',c.start_at,'endAt',c.end_at,'timezone',c.timezone,'capacity',c.capacity,'status',c.status) ORDER BY c.start_at,c.id)
 FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE p.organization_id=org AND c.start_at<((p_to+1)::timestamp AT TIME ZONE 'Asia/Jakarta') AND c.end_at>(p_from::timestamp AT TIME ZONE 'Asia/Jakarta')),'[]'::jsonb))
 INTO result FROM trainlive.organization o WHERE o.id=org;
 RETURN result;
END $$;
-- Class creation remains limited to the existing approved Super Admin, since
-- assigning facilitator access itself confers operational privileges.
CREATE FUNCTION trainlive.enterprise_schedule_class(p_class uuid,p_program uuid,p_name text,p_batch text,p_client text,p_day date,p_start time,p_end time,p_zone text,p_capacity integer,p_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; version_id uuid; new_id uuid; starts timestamptz; ends timestamptz; actor uuid:=trainlive.claim_staff();
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'calendar.create') OR NOT trainlive.can_create_class() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL OR NOT EXISTS(SELECT 1 FROM trainlive.program WHERE id=p_program AND organization_id=org) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 3 AND 160 OR p_name ~ '[[:cntrl:]<>]' OR p_client IS NULL OR length(btrim(p_client)) NOT BETWEEN 2 AND 160 OR p_client ~ '[[:cntrl:]<>]' OR p_batch IS NULL OR p_batch !~ '^[A-Za-z0-9_-]{1,32}$' OR p_zone IS NULL OR p_zone NOT IN ('Asia/Jakarta','Asia/Makassar','Asia/Jayapura') OR p_day IS NULL OR p_start IS NULL OR p_end IS NULL OR p_end<=p_start OR p_capacity IS NULL OR p_capacity NOT BETWEEN 1 AND 10000 OR p_code IS NULL OR p_code !~ '^[A-HJ-NP-Z2-9]{6}$' THEN RAISE EXCEPTION 'invalid schedule' USING ERRCODE='22023'; END IF;
 starts:=(p_day+p_start) AT TIME ZONE p_zone; ends:=(p_day+p_end) AT TIME ZONE p_zone;
 IF p_day<(now() AT TIME ZONE p_zone)::date OR p_day>(now() AT TIME ZONE p_zone)::date+365 THEN RAISE EXCEPTION 'invalid schedule date' USING ERRCODE='22023'; END IF;
 SELECT id INTO version_id FROM trainlive.content_version WHERE program_id=p_program AND status='published' ORDER BY version_no DESC LIMIT 1 FOR SHARE;
 IF version_id IS NULL THEN RAISE EXCEPTION 'published content required' USING ERRCODE='22023'; END IF;
 -- Serialize new calendar bookings for the acting facilitator; do not disclose
 -- details of conflicting classes. Legacy assignment paths retain their contract.
 PERFORM 1 FROM trainlive.staff_user WHERE id=actor FOR UPDATE;
 IF EXISTS(SELECT 1 FROM trainlive.class_staff s JOIN trainlive.class_session c ON c.id=s.class_id WHERE s.user_id=actor AND s.role IN ('facilitator','cohost') AND c.status IN ('scheduled','live') AND c.start_at<ends AND c.end_at>starts) THEN RAISE EXCEPTION 'facilitator schedule conflict' USING ERRCODE='22023'; END IF;
 INSERT INTO trainlive.class_session(program_id,content_version_id,name,batch_no,start_at,end_at,timezone,join_code,join_open_from,join_open_until,capacity,status,client_name,training_title)
 VALUES(p_program,version_id,btrim(p_name),p_batch,starts,ends,p_zone,p_code,starts-interval '24 hours',ends+interval '24 hours',p_capacity,'scheduled',btrim(p_client),btrim(p_name)) RETURNING id INTO new_id;
 INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES(new_id,actor,'facilitator');
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES(actor,'super_admin',p_class,'calendar.class.create',new_id::text,jsonb_build_object('programId',p_program,'startAt',starts,'endAt',ends,'capacity',p_capacity));
 RETURN jsonb_build_object('classId',new_id,'joinCode',p_code,'startAt',starts,'endAt',ends,'capacity',p_capacity);
END $$;
REVOKE ALL ON FUNCTION trainlive.enterprise_calendar(uuid,date,date),trainlive.enterprise_schedule_class(uuid,uuid,text,text,text,date,time,time,text,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.enterprise_calendar(uuid,date,date),trainlive.enterprise_schedule_class(uuid,uuid,text,text,text,date,time,time,text,integer,text) TO trainlive_app;
COMMIT;
