-- TrainLive 018 UAT: trainer (facilitator & cohost) can customize class training
-- theme; observer and cross-class staff are denied; public pre-join lookup works.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE v_a uuid;v_b uuid;v_fac uuid;v_cohost uuid;v_obs uuid;v_res jsonb;
 v_client text;v_title text;v_sub text;v_theme text;v_code text;
BEGIN
 SELECT id,join_code INTO v_a,v_code FROM trainlive.class_session WHERE batch_no='A' ORDER BY created_at DESC LIMIT 1;
 SELECT id INTO v_b FROM trainlive.class_session WHERE batch_no='B' ORDER BY created_at DESC LIMIT 1;
 IF v_a IS NULL OR v_b IS NULL OR v_a=v_b THEN RAISE EXCEPTION 'theme fixtures missing'; END IF;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin)
 VALUES('theme-trainer@bank.example','Theme Trainer',false) RETURNING id INTO v_fac;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin)
 VALUES('theme-cohost@bank.example','Theme Cohost',false) RETURNING id INTO v_cohost;
 INSERT INTO trainlive.staff_user(email,display_name,is_super_admin)
 VALUES('theme-observer@bank.example','Theme Observer',false) RETURNING id INTO v_obs;
 INSERT INTO trainlive.class_staff(class_id,user_id,role)
 VALUES(v_a,v_fac,'facilitator'),(v_a,v_cohost,'cohost'),(v_a,v_obs,'observer');

 EXECUTE 'SET LOCAL ROLE trainlive_app';
 PERFORM set_config('trainlive.class_id',v_a::text,true);

 -- Observer must be denied
 PERFORM set_config('trainlive.staff_id',v_obs::text,true);
 IF trainlive.can_edit_class_theme() IS NOT FALSE THEN RAISE EXCEPTION 'observer allowed to edit theme'; END IF;
 BEGIN
  PERFORM trainlive.trainer_update_class_theme(v_a,'PT Uji','Cybersecurity Awareness','Lindungi data nasabah.','crimson');
  RAISE EXCEPTION 'observer updated class theme';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;

 -- Ordinary facilitator (not Super Admin) CAN update own class theme
 PERFORM set_config('trainlive.staff_id',v_fac::text,true);
 IF trainlive.can_edit_class_theme() IS NOT TRUE THEN RAISE EXCEPTION 'facilitator denied can_edit_class_theme'; END IF;
 -- Cross-class update must still fail
 BEGIN
  PERFORM trainlive.trainer_update_class_theme(v_b,'Cross','Blocked Theme','Should fail.','indigo');
  RAISE EXCEPTION 'cross-class theme update allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 -- Invalid preset must fail
 BEGIN
  PERFORM trainlive.trainer_update_class_theme(v_a,'PT Nusantara','Leadership Mastery','Memimpin dengan empati.','invalid_color');
  RAISE EXCEPTION 'invalid theme preset accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;

 v_res:=trainlive.trainer_update_class_theme(
  v_a,'PT Nusantara Finansial','Cybersecurity Awareness','Lindungi data nasabah dari setiap klik.','crimson'
 );
 IF v_res->>'trainingTitle'<>'Cybersecurity Awareness' OR v_res->>'themePreset'<>'crimson'
 THEN RAISE EXCEPTION 'trainer theme response mismatch'; END IF;

 -- Cohost can also update theme
 PERFORM set_config('trainlive.staff_id',v_cohost::text,true);
 v_res:=trainlive.trainer_update_class_theme(
  v_a,'PT Nusantara Finansial','Leadership & Coaching Mastery','Bangun kepemimpinan adaptif di era transformasi.','indigo'
 );
 SELECT client_name,training_title,training_subtitle,theme_preset
 INTO v_client,v_title,v_sub,v_theme
 FROM trainlive.class_session WHERE id=v_a;
 IF v_client<>'PT Nusantara Finansial' OR v_title<>'Leadership & Coaching Mastery'
    OR v_sub<>'Bangun kepemimpinan adaptif di era transformasi.' OR v_theme<>'indigo'
 THEN RAISE EXCEPTION 'theme update not persisted'; END IF;

 -- Public pre-join lookup returns updated theme
 SELECT p.client_name,p.training_title,p.training_subtitle,p.theme_preset
 INTO v_client,v_title,v_sub,v_theme
 FROM trainlive.public_class_theme(v_code) p;
 IF v_title<>'Leadership & Coaching Mastery' OR v_theme<>'indigo'
 THEN RAISE EXCEPTION 'public_class_theme mismatch'; END IF;

 -- Class B remains untouched with default theme
 PERFORM set_config('trainlive.class_id',v_b::text,true);
 SELECT theme_preset INTO v_theme FROM trainlive.class_session WHERE id=v_b;
 IF v_theme<>'teal' THEN RAISE EXCEPTION 'class B theme leaked'; END IF;
END $$;
ROLLBACK;
