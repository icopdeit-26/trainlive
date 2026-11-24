-- TrainLive 019: standalone Super Admin email + password + TOTP (2FA Authenticator) login.
-- Applies ONLY to pre-provisioned Super Admins assigned as facilitator on a class.
-- Never creates or promotes accounts; the web runtime only receives narrow SECURITY DEFINER EXECUTE grants.
BEGIN;

ALTER TABLE trainlive.staff_user
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS totp_secret_enc text,
  ADD COLUMN IF NOT EXISTS totp_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS totp_last_step bigint,
  ADD COLUMN IF NOT EXISTS failed_login_count integer NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
  ADD COLUMN IF NOT EXISTS locked_until timestamptz;

ALTER TABLE trainlive.staff_user
  DROP CONSTRAINT IF EXISTS staff_totp_enabled_requires_secret;
ALTER TABLE trainlive.staff_user
  ADD CONSTRAINT staff_totp_enabled_requires_secret
  CHECK (NOT totp_enabled OR totp_secret_enc IS NOT NULL);

CREATE OR REPLACE FUNCTION trainlive.lookup_super_admin_2fa(p_email text)
RETURNS TABLE(
  staff_id uuid,
  class_id uuid,
  display_name text,
  password_hash text,
  totp_secret_enc text,
  totp_enabled boolean,
  totp_last_step bigint,
  failed_login_count integer,
  locked_until timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = trainlive, pg_temp AS $$
BEGIN
  IF p_email IS NULL OR p_email <> lower(btrim(p_email))
     OR length(p_email) > 254
     OR p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT u.id, s.class_id, u.display_name, u.password_hash,
         u.totp_secret_enc, u.totp_enabled, u.totp_last_step,
         u.failed_login_count, u.locked_until
  FROM trainlive.staff_user u
  JOIN trainlive.class_staff s ON s.user_id = u.id
  WHERE lower(u.email) = p_email
    AND u.is_super_admin IS TRUE
    AND u.password_hash IS NOT NULL
    AND s.role = 'facilitator'
  ORDER BY s.class_id
  LIMIT 1;
END $$;

CREATE OR REPLACE FUNCTION trainlive.record_admin_2fa_failure(
  p_staff_id uuid, p_class_id uuid, p_reason text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = trainlive, pg_temp AS $$
DECLARE
  v_count integer;
  v_reason text := left(coalesce(p_reason, 'invalid_credentials'), 64);
BEGIN
  IF p_staff_id IS NULL OR p_class_id IS NULL THEN RETURN; END IF;

  UPDATE trainlive.staff_user
  SET failed_login_count = failed_login_count + 1,
      locked_until = CASE
        WHEN failed_login_count + 1 >= 5 THEN now() + interval '15 minutes'
        ELSE locked_until
      END
  WHERE id = p_staff_id AND is_super_admin IS TRUE
  RETURNING failed_login_count INTO v_count;

  IF NOT FOUND THEN RETURN; END IF;

  INSERT INTO trainlive.audit_log(actor_id, actor_role, class_id, action, target, payload_json)
  VALUES (
    p_staff_id, 'super_admin', p_class_id, 'auth.2fa.failed', 'staff_user',
    jsonb_build_object('reason', v_reason, 'attempts', v_count)
  );
END $$;

CREATE OR REPLACE FUNCTION trainlive.enroll_admin_totp(
  p_staff_id uuid, p_class_id uuid, p_secret_enc text, p_step bigint
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = trainlive, pg_temp AS $$
DECLARE
  v_enabled boolean;
BEGIN
  IF p_staff_id IS NULL OR p_class_id IS NULL
     OR p_secret_enc IS NULL OR length(p_secret_enc) < 20 OR length(p_secret_enc) > 512
     OR p_step IS NULL OR p_step <= 0
  THEN
    RETURN false;
  END IF;

  SELECT u.totp_enabled INTO v_enabled
  FROM trainlive.staff_user u
  JOIN trainlive.class_staff s ON s.user_id = u.id
  WHERE u.id = p_staff_id
    AND s.class_id = p_class_id
    AND s.role = 'facilitator'
    AND u.is_super_admin IS TRUE
    AND u.password_hash IS NOT NULL
  FOR UPDATE OF u;

  IF NOT FOUND OR v_enabled IS TRUE THEN
    RETURN false;
  END IF;

  UPDATE trainlive.staff_user
  SET totp_secret_enc = p_secret_enc,
      totp_enabled = true,
      totp_last_step = p_step,
      failed_login_count = 0,
      locked_until = NULL
  WHERE id = p_staff_id;

  INSERT INTO trainlive.audit_log(actor_id, actor_role, class_id, action, target, payload_json)
  VALUES (
    p_staff_id, 'super_admin', p_class_id, 'auth.2fa.enrolled', 'staff_user',
    jsonb_build_object('method', 'totp')
  );
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION trainlive.complete_admin_2fa_login(
  p_staff_id uuid, p_class_id uuid, p_step bigint
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = trainlive, pg_temp AS $$
DECLARE
  v_enabled boolean;
  v_last_step bigint;
  v_locked timestamptz;
BEGIN
  IF p_staff_id IS NULL OR p_class_id IS NULL OR p_step IS NULL OR p_step <= 0 THEN
    RETURN false;
  END IF;

  SELECT u.totp_enabled, u.totp_last_step, u.locked_until
  INTO v_enabled, v_last_step, v_locked
  FROM trainlive.staff_user u
  JOIN trainlive.class_staff s ON s.user_id = u.id
  WHERE u.id = p_staff_id
    AND s.class_id = p_class_id
    AND s.role = 'facilitator'
    AND u.is_super_admin IS TRUE
  FOR UPDATE OF u;

  IF NOT FOUND OR v_enabled IS NOT TRUE THEN
    RETURN false;
  END IF;
  IF v_locked IS NOT NULL AND v_locked > now() THEN
    RETURN false;
  END IF;
  -- Reject TOTP code reuse within the same or earlier 30-second window.
  IF v_last_step IS NOT NULL AND p_step <= v_last_step THEN
    RETURN false;
  END IF;

  UPDATE trainlive.staff_user
  SET totp_last_step = p_step,
      failed_login_count = 0,
      locked_until = NULL
  WHERE id = p_staff_id;

  INSERT INTO trainlive.audit_log(actor_id, actor_role, class_id, action, target, payload_json)
  VALUES (
    p_staff_id, 'super_admin', p_class_id, 'auth.2fa.login', 'staff_user',
    jsonb_build_object('method', 'totp')
  );
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION trainlive.lookup_super_admin_2fa(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION trainlive.record_admin_2fa_failure(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION trainlive.enroll_admin_totp(uuid, uuid, text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION trainlive.complete_admin_2fa_login(uuid, uuid, bigint) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION trainlive.lookup_super_admin_2fa(text) TO trainlive_app;
GRANT EXECUTE ON FUNCTION trainlive.record_admin_2fa_failure(uuid, uuid, text) TO trainlive_app;
GRANT EXECUTE ON FUNCTION trainlive.enroll_admin_totp(uuid, uuid, text, bigint) TO trainlive_app;
GRANT EXECUTE ON FUNCTION trainlive.complete_admin_2fa_login(uuid, uuid, bigint) TO trainlive_app;

COMMIT;
