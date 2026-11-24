-- TrainLive 018: customizable per-class training theme (title, client, subtitle
-- and visual theme preset), editable by assigned class trainers (facilitator or
-- cohost) as well as Super Admin. Observers, participants and cross-class staff
-- remain strictly denied.
-- Existing Bank Sulteng / Customer Trust Challenge classes keep their defaults.
BEGIN;
ALTER TABLE trainlive.class_session
 ADD COLUMN training_subtitle text NOT NULL
   DEFAULT 'Setiap pertanyaan adalah kesempatan belajar. Ikuti aktivitas, bagikan ide, dan raih poin terbaikmu.',
 ADD COLUMN theme_preset text NOT NULL DEFAULT 'teal';

ALTER TABLE trainlive.class_session
 ADD CONSTRAINT class_training_subtitle_valid CHECK (
   length(btrim(training_subtitle)) BETWEEN 3 AND 240
   AND training_subtitle !~ '[[:cntrl:]<>]'
 ),
 ADD CONSTRAINT class_theme_preset_valid CHECK (
   theme_preset IN ('teal','indigo','crimson','emerald','amber','ocean')
 );

CREATE FUNCTION trainlive.can_edit_class_theme()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=trainlive,pg_temp AS $$
 SELECT trainlive.claim_class() IS NOT NULL AND trainlive.claim_staff() IS NOT NULL
 AND EXISTS (
   SELECT 1 FROM trainlive.class_staff s
   WHERE s.class_id=trainlive.claim_class()
     AND s.user_id=trainlive.claim_staff()
     AND s.role IN ('facilitator','cohost')
 )
$$;
REVOKE ALL ON FUNCTION trainlive.can_edit_class_theme() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.can_edit_class_theme() TO trainlive_app;

-- Assigned class trainer (facilitator or cohost) can customize the current
-- class's training theme without needing Super Admin promotion.
CREATE FUNCTION trainlive.trainer_update_class_theme(
 p_class uuid,p_client text,p_title text,p_subtitle text,p_theme text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=trainlive,pg_temp AS $$
DECLARE v_client text:=btrim(p_client);
 v_title text:=btrim(p_title);
 v_subtitle text:=btrim(p_subtitle);
 v_theme text:=lower(btrim(coalesce(p_theme,'')));
 v_role text;
BEGIN
 IF p_class IS DISTINCT FROM trainlive.claim_class() OR trainlive.claim_staff() IS NULL
 THEN RAISE EXCEPTION 'theme management forbidden' USING ERRCODE='42501'; END IF;
 SELECT s.role INTO v_role FROM trainlive.class_staff s
 WHERE s.class_id=p_class AND s.user_id=trainlive.claim_staff();
 IF v_role IS NULL OR v_role NOT IN ('facilitator','cohost')
 THEN RAISE EXCEPTION 'theme management forbidden' USING ERRCODE='42501'; END IF;
 IF v_client IS NULL OR length(v_client) NOT BETWEEN 2 AND 160 OR
    v_title IS NULL OR length(v_title) NOT BETWEEN 3 AND 160 OR
    v_subtitle IS NULL OR length(v_subtitle) NOT BETWEEN 3 AND 240 OR
    v_client ~ '[[:cntrl:]<>]' OR v_title ~ '[[:cntrl:]<>]' OR v_subtitle ~ '[[:cntrl:]<>]' OR
    v_theme NOT IN ('teal','indigo','crimson','emerald','amber','ocean')
 THEN RAISE EXCEPTION 'invalid theme fields' USING ERRCODE='22023'; END IF;
 UPDATE trainlive.class_session
 SET client_name=v_client,training_title=v_title,training_subtitle=v_subtitle,theme_preset=v_theme
 WHERE id=p_class;
 IF NOT FOUND THEN RAISE EXCEPTION 'class not found' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),v_role,p_class,'class.theme.update',p_class::text,
  jsonb_build_object('clientName',v_client,'trainingTitle',v_title,
   'trainingSubtitle',v_subtitle,'themePreset',v_theme));
 RETURN jsonb_build_object('classId',p_class,'clientName',v_client,
  'trainingTitle',v_title,'trainingSubtitle',v_subtitle,'themePreset',v_theme);
END $$;
REVOKE ALL ON FUNCTION trainlive.trainer_update_class_theme(uuid,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.trainer_update_class_theme(uuid,text,text,text,text) TO trainlive_app;

-- Super Admin class creation with full theme fields, preserving legacy
-- admin_create_class and admin_create_branded_class signatures intact.
CREATE FUNCTION trainlive.admin_create_themed_class(
 p_source uuid,p_name text,p_batch text,p_day date,p_join_code text,
 p_client text,p_title text,p_subtitle text,p_theme text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=trainlive,pg_temp AS $$
DECLARE v_created jsonb;
 v_subtitle text:=btrim(p_subtitle);
 v_theme text:=lower(btrim(coalesce(p_theme,'')));
 v_new uuid;
BEGIN
 IF v_subtitle IS NULL OR length(v_subtitle) NOT BETWEEN 3 AND 240 OR
    v_subtitle ~ '[[:cntrl:]<>]' OR
    v_theme NOT IN ('teal','indigo','crimson','emerald','amber','ocean')
 THEN RAISE EXCEPTION 'invalid theme fields' USING ERRCODE='22023'; END IF;
 v_created:=trainlive.admin_create_branded_class(p_source,p_name,p_batch,p_day,p_join_code,p_client,p_title);
 v_new:=(v_created->>'classId')::uuid;
 UPDATE trainlive.class_session SET training_subtitle=v_subtitle,theme_preset=v_theme
 WHERE id=v_new;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'super_admin',p_source,'class.theme.create',v_new::text,
  jsonb_build_object('trainingSubtitle',v_subtitle,'themePreset',v_theme));
 RETURN v_created || jsonb_build_object('trainingSubtitle',v_subtitle,'themePreset',v_theme);
END $$;
REVOKE ALL ON FUNCTION trainlive.admin_create_themed_class(uuid,text,text,date,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.admin_create_themed_class(uuid,text,text,date,text,text,text,text,text) TO trainlive_app;

-- Public pre-join theme lookup: only valid, presently joinable class codes
-- reveal non-sensitive theme/branding labels. Never exposes IDs or rosters.
CREATE FUNCTION trainlive.public_class_theme(p_code text)
RETURNS TABLE(client_name text,training_title text,training_subtitle text,theme_preset text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
 SELECT c.client_name,c.training_title,c.training_subtitle,c.theme_preset
 FROM trainlive.class_session c
 WHERE p_code ~ '^[A-HJ-NP-Z2-9]{6}$' AND c.join_code=p_code
   AND c.status IN ('scheduled','live')
   AND now() BETWEEN c.join_open_from AND c.join_open_until
 LIMIT 1;
$$;
REVOKE ALL ON FUNCTION trainlive.public_class_theme(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION trainlive.public_class_theme(text) TO trainlive_app;
COMMIT;
