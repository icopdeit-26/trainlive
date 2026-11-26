BEGIN;
-- Extended Privacy Governance Registers (UU No. 27 Tahun 2022 / UU PDP support):
-- 1. Legal Hold Register (independent maker-checker release; blocks future automated deletion)
-- 2. Privacy Notice Versioning (independent maker-checker publish; single active published notice per tenant)
-- 3. Consent & Lawful Basis Register (UU PDP Pasal 20 ayat (2) lawful bases)
-- 4. Privacy Incident Register (UU PDP Pasal 46 3x24 hour notification deadline tracking; independent closure)

CREATE TABLE trainlive.privacy_legal_hold(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 hold_reference text NOT NULL CHECK(length(btrim(hold_reference)) BETWEEN 6 AND 120),
 scope_category text NOT NULL CHECK(scope_category IN ('all','participant_profile','assessment','worksheet','attendance','certificate','audit','followup')),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 10 AND 1000),
 legal_basis text NOT NULL CHECK(length(btrim(legal_basis)) BETWEEN 6 AND 300),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','released')),
 placed_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 placed_at timestamptz NOT NULL DEFAULT now(),
 released_by uuid REFERENCES trainlive.staff_user(id),
 released_at timestamptz,
 release_note text,
 UNIQUE(organization_id,hold_reference),
 CHECK(released_by IS DISTINCT FROM placed_by),
 CHECK((status='active' AND released_by IS NULL AND released_at IS NULL AND release_note IS NULL) OR
  (status='released' AND released_by IS NOT NULL AND released_at IS NOT NULL AND release_note IS NOT NULL AND length(btrim(release_note)) BETWEEN 10 AND 1000))
);
CREATE INDEX privacy_legal_hold_org_idx ON trainlive.privacy_legal_hold(organization_id,status,placed_at DESC);
ALTER TABLE trainlive.privacy_legal_hold ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.privacy_legal_hold FROM PUBLIC,trainlive_app;

CREATE TABLE trainlive.privacy_notice_version(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 version_code text NOT NULL CHECK(length(btrim(version_code)) BETWEEN 2 AND 40),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 5 AND 200),
 summary text NOT NULL CHECK(length(btrim(summary)) BETWEEN 20 AND 4000),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','superseded')),
 authored_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 authored_at timestamptz NOT NULL DEFAULT now(),
 published_by uuid REFERENCES trainlive.staff_user(id),
 published_at timestamptz,
 UNIQUE(organization_id,version_code),
 CHECK(published_by IS DISTINCT FROM authored_by),
 CHECK((status='draft' AND published_by IS NULL AND published_at IS NULL) OR
  (status IN ('published','superseded') AND published_by IS NOT NULL AND published_at IS NOT NULL))
);
CREATE UNIQUE INDEX privacy_notice_one_published ON trainlive.privacy_notice_version(organization_id) WHERE status='published';
ALTER TABLE trainlive.privacy_notice_version ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.privacy_notice_version FROM PUBLIC,trainlive_app;

CREATE TABLE trainlive.privacy_consent_basis(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 processing_activity text NOT NULL CHECK(length(btrim(processing_activity)) BETWEEN 5 AND 160),
 data_category text NOT NULL CHECK(data_category IN ('participant_profile','assessment','worksheet','attendance','certificate','audit','followup')),
 lawful_basis text NOT NULL CHECK(lawful_basis IN ('consent','contract','legal_obligation','vital_interest','public_interest','legitimate_interest')),
 purpose text NOT NULL CHECK(length(btrim(purpose)) BETWEEN 10 AND 1000),
 notice_version_id uuid REFERENCES trainlive.privacy_notice_version(id),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 updated_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,processing_activity,data_category)
);
CREATE INDEX privacy_consent_basis_org_idx ON trainlive.privacy_consent_basis(organization_id,data_category,status);
ALTER TABLE trainlive.privacy_consent_basis ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.privacy_consent_basis FROM PUBLIC,trainlive_app;

CREATE TABLE trainlive.privacy_incident_register(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES trainlive.organization(id),
 incident_ref text NOT NULL CHECK(length(btrim(incident_ref)) BETWEEN 6 AND 120),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 6 AND 200),
 severity text NOT NULL CHECK(severity IN ('low','medium','high','critical')),
 affected_categories text NOT NULL CHECK(length(btrim(affected_categories)) BETWEEN 3 AND 300),
 estimated_subjects integer NOT NULL CHECK(estimated_subjects BETWEEN 0 AND 10000000),
 discovered_at timestamptz NOT NULL,
 notification_deadline timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','investigating','contained','notified','closed')),
 containment_summary text NOT NULL CHECK(length(btrim(containment_summary)) BETWEEN 10 AND 2000),
 reported_by uuid NOT NULL REFERENCES trainlive.staff_user(id),
 reported_at timestamptz NOT NULL DEFAULT now(),
 closed_by uuid REFERENCES trainlive.staff_user(id),
 closed_at timestamptz,
 closure_note text,
 UNIQUE(organization_id,incident_ref),
 CHECK(notification_deadline > discovered_at),
 CHECK(closed_by IS DISTINCT FROM reported_by),
 CHECK((status<>'closed' AND closed_by IS NULL AND closed_at IS NULL AND closure_note IS NULL) OR
  (status='closed' AND closed_by IS NOT NULL AND closed_at IS NOT NULL AND closure_note IS NOT NULL AND length(btrim(closure_note)) BETWEEN 10 AND 1000))
);
CREATE INDEX privacy_incident_org_idx ON trainlive.privacy_incident_register(organization_id,status,notification_deadline);
ALTER TABLE trainlive.privacy_incident_register ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON trainlive.privacy_incident_register FROM PUBLIC,trainlive_app;

CREATE FUNCTION trainlive.privacy_governance_center(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; actor uuid:=trainlive.claim_staff();
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.read') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object(
  'classId',p_class,
  'organization',(SELECT name FROM trainlive.organization WHERE id=org),
  'canWrite',trainlive.has_enterprise_permission(p_class,'privacy.policy.write'),
  'canApprove',trainlive.has_enterprise_permission(p_class,'privacy.policy.approve'),
  'summary',jsonb_build_object(
   'activeLegalHolds',(SELECT count(*) FROM trainlive.privacy_legal_hold WHERE organization_id=org AND status='active'),
   'publishedNotices',(SELECT count(*) FROM trainlive.privacy_notice_version WHERE organization_id=org AND status='published'),
   'activeConsentBases',(SELECT count(*) FROM trainlive.privacy_consent_basis WHERE organization_id=org AND status='active'),
   'openIncidents',(SELECT count(*) FROM trainlive.privacy_incident_register WHERE organization_id=org AND status<>'closed'),
   'overdueIncidents',(SELECT count(*) FROM trainlive.privacy_incident_register WHERE organization_id=org AND status IN ('open','investigating','contained') AND notification_deadline<now())
  ),
  'legalHolds',COALESCE((SELECT jsonb_agg(jsonb_build_object(
   'id',h.id,'reference',h.hold_reference,'category',h.scope_category,'reason',h.reason,'legalBasis',h.legal_basis,
   'status',h.status,'placedAt',h.placed_at,'releasedAt',h.released_at,'releaseNote',h.release_note,
   'ownAction',h.placed_by=actor
  ) ORDER BY (h.status<>'active'),h.placed_at DESC,h.id) FROM (SELECT * FROM trainlive.privacy_legal_hold WHERE organization_id=org ORDER BY (status<>'active'),placed_at DESC,id LIMIT 200) h),'[]'::jsonb),
  'notices',COALESCE((SELECT jsonb_agg(jsonb_build_object(
   'id',n.id,'versionCode',n.version_code,'title',n.title,'summary',n.summary,'status',n.status,
   'authoredAt',n.authored_at,'publishedAt',n.published_at,'ownDraft',n.authored_by=actor
  ) ORDER BY (n.status<>'published'),n.authored_at DESC,n.id) FROM (SELECT * FROM trainlive.privacy_notice_version WHERE organization_id=org ORDER BY (status<>'published'),authored_at DESC,id LIMIT 100) n),'[]'::jsonb),
  'consentBases',COALESCE((SELECT jsonb_agg(jsonb_build_object(
   'id',b.id,'activity',b.processing_activity,'category',b.data_category,'lawfulBasis',b.lawful_basis,
   'purpose',b.purpose,'noticeVersionId',b.notice_version_id,'status',b.status,'updatedAt',b.updated_at
  ) ORDER BY b.data_category,b.processing_activity,b.id) FROM (SELECT * FROM trainlive.privacy_consent_basis WHERE organization_id=org ORDER BY data_category,processing_activity,id LIMIT 200) b),'[]'::jsonb),
  'incidents',COALESCE((SELECT jsonb_agg(jsonb_build_object(
   'id',i.id,'reference',i.incident_ref,'title',i.title,'severity',i.severity,'affectedCategories',i.affected_categories,
   'estimatedSubjects',i.estimated_subjects,'discoveredAt',i.discovered_at,'notificationDeadline',i.notification_deadline,
   'overdue',i.status IN ('open','investigating','contained') AND i.notification_deadline<now(),
   'status',i.status,'summary',i.containment_summary,'closedAt',i.closed_at,'closureNote',i.closure_note,
   'ownReport',i.reported_by=actor
  ) ORDER BY (i.status='closed'),i.notification_deadline ASC,i.id) FROM (SELECT * FROM trainlive.privacy_incident_register WHERE organization_id=org ORDER BY (status='closed'),notification_deadline ASC,id LIMIT 200) i),'[]'::jsonb)
 );
END $$;

CREATE FUNCTION trainlive.create_privacy_legal_hold(p_class uuid,p_ref text,p_category text,p_reason text,p_basis text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; hid uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_ref IS NULL OR length(btrim(p_ref)) NOT BETWEEN 6 AND 120 OR p_category IS NULL OR p_category NOT IN ('all','participant_profile','assessment','worksheet','attendance','certificate','audit','followup') OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000 OR p_basis IS NULL OR length(btrim(p_basis)) NOT BETWEEN 6 AND 300 THEN RAISE EXCEPTION 'invalid legal hold' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.privacy_legal_hold(organization_id,hold_reference,scope_category,reason,legal_basis,placed_by)
 VALUES(org,btrim(p_ref),p_category,btrim(p_reason),btrim(p_basis),trainlive.claim_staff()) RETURNING id INTO hid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'privacy_officer',p_class,'privacy.legal_hold.place',hid::text,jsonb_build_object('category',p_category));
 RETURN hid;
END $$;

CREATE FUNCTION trainlive.release_privacy_legal_hold(p_class uuid,p_hold_id uuid,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.approve') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid release note' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 UPDATE trainlive.privacy_legal_hold SET status='released',released_by=trainlive.claim_staff(),released_at=now(),release_note=btrim(p_note)
 WHERE id=p_hold_id AND organization_id=org AND status='active' AND placed_by<>trainlive.claim_staff();
 IF NOT FOUND THEN RAISE EXCEPTION 'independent active legal hold required' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'privacy_policy_checker',p_class,'privacy.legal_hold.release',p_hold_id::text,'{}'::jsonb);
END $$;

CREATE FUNCTION trainlive.create_privacy_notice_draft(p_class uuid,p_version_code text,p_title text,p_summary text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; nid uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_version_code IS NULL OR length(btrim(p_version_code)) NOT BETWEEN 2 AND 40 OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 5 AND 200 OR p_summary IS NULL OR length(btrim(p_summary)) NOT BETWEEN 20 AND 4000 THEN RAISE EXCEPTION 'invalid notice draft' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.privacy_notice_version(organization_id,version_code,title,summary,authored_by)
 VALUES(org,btrim(p_version_code),btrim(p_title),btrim(p_summary),trainlive.claim_staff()) RETURNING id INTO nid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'privacy_officer',p_class,'privacy.notice.draft',nid::text,jsonb_build_object('versionCode',btrim(p_version_code)));
 RETURN nid;
END $$;

CREATE FUNCTION trainlive.publish_privacy_notice(p_class uuid,p_notice_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; n trainlive.privacy_notice_version%ROWTYPE;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.approve') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM trainlive.organization WHERE id=org FOR UPDATE;
 SELECT * INTO n FROM trainlive.privacy_notice_version WHERE id=p_notice_id AND organization_id=org FOR UPDATE;
 IF NOT FOUND OR n.status<>'draft' OR n.authored_by=trainlive.claim_staff() THEN RAISE EXCEPTION 'independent draft approval required' USING ERRCODE='42501'; END IF;
 UPDATE trainlive.privacy_notice_version SET status='superseded' WHERE organization_id=org AND status='published';
 UPDATE trainlive.privacy_notice_version SET status='published',published_by=trainlive.claim_staff(),published_at=now() WHERE id=p_notice_id;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'privacy_policy_checker',p_class,'privacy.notice.publish',p_notice_id::text,jsonb_build_object('versionCode',n.version_code));
END $$;

CREATE FUNCTION trainlive.upsert_privacy_consent_basis(p_class uuid,p_activity text,p_category text,p_lawful_basis text,p_purpose text,p_notice_id uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; bid uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_activity IS NULL OR length(btrim(p_activity)) NOT BETWEEN 5 AND 160 OR p_category IS NULL OR p_category NOT IN ('participant_profile','assessment','worksheet','attendance','certificate','audit','followup') OR p_lawful_basis IS NULL OR p_lawful_basis NOT IN ('consent','contract','legal_obligation','vital_interest','public_interest','legitimate_interest') OR p_purpose IS NULL OR length(btrim(p_purpose)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid consent basis' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_notice_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trainlive.privacy_notice_version WHERE id=p_notice_id AND organization_id=org) THEN
  RAISE EXCEPTION 'foreign notice version' USING ERRCODE='42501';
 END IF;
 INSERT INTO trainlive.privacy_consent_basis(organization_id,processing_activity,data_category,lawful_basis,purpose,notice_version_id,updated_by)
 VALUES(org,btrim(p_activity),p_category,p_lawful_basis,btrim(p_purpose),p_notice_id,trainlive.claim_staff())
 ON CONFLICT(organization_id,processing_activity,data_category) DO UPDATE SET
  lawful_basis=EXCLUDED.lawful_basis,purpose=EXCLUDED.purpose,notice_version_id=EXCLUDED.notice_version_id,status='active',updated_by=EXCLUDED.updated_by,updated_at=now()
 RETURNING id INTO bid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'privacy_officer',p_class,'privacy.consent_basis.upsert',bid::text,jsonb_build_object('category',p_category,'lawfulBasis',p_lawful_basis));
 RETURN bid;
END $$;

CREATE FUNCTION trainlive.create_privacy_incident(p_class uuid,p_ref text,p_title text,p_severity text,p_categories text,p_estimated integer,p_discovered_at timestamptz,p_summary text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; iid uuid;
BEGIN
 IF NOT trainlive.has_enterprise_permission(p_class,'privacy.policy.write') THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 IF p_ref IS NULL OR length(btrim(p_ref)) NOT BETWEEN 6 AND 120 OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 6 AND 200 OR p_severity IS NULL OR p_severity NOT IN ('low','medium','high','critical') OR p_categories IS NULL OR length(btrim(p_categories)) NOT BETWEEN 3 AND 300 OR p_estimated IS NULL OR p_estimated NOT BETWEEN 0 AND 10000000 OR p_discovered_at IS NULL OR p_discovered_at>now()+interval '5 minutes' OR p_summary IS NULL OR length(btrim(p_summary)) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'invalid incident' USING ERRCODE='22023'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 IF org IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 INSERT INTO trainlive.privacy_incident_register(organization_id,incident_ref,title,severity,affected_categories,estimated_subjects,discovered_at,notification_deadline,containment_summary,reported_by)
 VALUES(org,btrim(p_ref),btrim(p_title),p_severity,btrim(p_categories),p_estimated,p_discovered_at,p_discovered_at+interval '72 hours',btrim(p_summary),trainlive.claim_staff()) RETURNING id INTO iid;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(trainlive.claim_staff(),'privacy_officer',p_class,'privacy.incident.create',iid::text,jsonb_build_object('severity',p_severity));
 RETURN iid;
END $$;

CREATE FUNCTION trainlive.transition_privacy_incident(p_class uuid,p_incident_id uuid,p_status text,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=trainlive,pg_temp AS $$
DECLARE org uuid; inc trainlive.privacy_incident_register%ROWTYPE; actor uuid:=trainlive.claim_staff();
BEGIN
 IF p_status IS NULL OR p_status NOT IN ('investigating','contained','notified','closed') OR p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'invalid transition' USING ERRCODE='22023'; END IF;
 IF NOT trainlive.has_enterprise_permission(p_class,CASE WHEN p_status='closed' THEN 'privacy.policy.approve' ELSE 'privacy.policy.write' END) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT p.organization_id INTO org FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id WHERE c.id=p_class;
 SELECT * INTO inc FROM trainlive.privacy_incident_register WHERE id=p_incident_id AND organization_id=org FOR UPDATE;
 IF NOT FOUND OR inc.status='closed' THEN RAISE EXCEPTION 'incident not open' USING ERRCODE='42501'; END IF;
 IF p_status='closed' THEN
  IF actor=inc.reported_by THEN RAISE EXCEPTION 'independent closure required' USING ERRCODE='42501'; END IF;
  UPDATE trainlive.privacy_incident_register SET status='closed',closed_by=actor,closed_at=now(),closure_note=btrim(p_note) WHERE id=p_incident_id;
 ELSE
  UPDATE trainlive.privacy_incident_register SET status=p_status,containment_summary=btrim(p_note) WHERE id=p_incident_id;
 END IF;
 INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json)
 VALUES(actor,'privacy_incident_operator',p_class,'privacy.incident.'||p_status,p_incident_id::text,'{}'::jsonb);
END $$;

REVOKE ALL ON FUNCTION
 trainlive.privacy_governance_center(uuid),
 trainlive.create_privacy_legal_hold(uuid,text,text,text,text),
 trainlive.release_privacy_legal_hold(uuid,uuid,text),
 trainlive.create_privacy_notice_draft(uuid,text,text,text),
 trainlive.publish_privacy_notice(uuid,uuid),
 trainlive.upsert_privacy_consent_basis(uuid,text,text,text,text,uuid),
 trainlive.create_privacy_incident(uuid,text,text,text,text,integer,timestamptz,text),
 trainlive.transition_privacy_incident(uuid,uuid,text,text)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
 trainlive.privacy_governance_center(uuid),
 trainlive.create_privacy_legal_hold(uuid,text,text,text,text),
 trainlive.release_privacy_legal_hold(uuid,uuid,text),
 trainlive.create_privacy_notice_draft(uuid,text,text,text),
 trainlive.publish_privacy_notice(uuid,uuid),
 trainlive.upsert_privacy_consent_basis(uuid,text,text,text,text,uuid),
 trainlive.create_privacy_incident(uuid,text,text,text,text,integer,timestamptz,text),
 trainlive.transition_privacy_incident(uuid,uuid,text,text)
TO trainlive_app;
COMMIT;
