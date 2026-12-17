import { NextResponse } from 'next/server';
import { transaction } from '@/lib/db';
import { LMS_ENABLED } from '@/lib/lms-flags';
import { staffOIDCConfig } from '@/lib/staff-oidc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function localAdmin2FAEnabled(): boolean {
  return process.env.TRAINLIVE_ADMIN_LOCAL_2FA === 'true';
}

function readyConfiguration():boolean {
  // A real public deployment (production or a configured public origin)
  // must have either OIDC+MFA or explicit standalone Super Admin TOTP 2FA.
  // Ephemeral CI smoke tests run on localhost without a public origin and
  // intentionally use staging-only signed staff fixtures.
  const publicDeployment=(process.env.NODE_ENV==='production' && process.env.CI!=='true') ||
    Boolean(process.env.TRAINLIVE_APP_ORIGIN);
  const hasStaffMFA=Boolean(staffOIDCConfig()) || localAdmin2FAEnabled();
  return Boolean(process.env.DATABASE_URL_APP && (process.env.TRAINLIVE_JWT_SECRET?.length ?? 0) >= 32 &&
    (!publicDeployment || hasStaffMFA));
}

// This endpoint is a readiness probe, not merely a check for env var presence.
// Do not disclose connection strings, SQL errors or user data to unauthenticated callers.
export async function GET() {
  const headers = {
    'Cache-Control':'no-store',
    'X-TrainLive-Build-SHA': process.env.TRAINLIVE_BUILD_SHA || 'unknown',
  };
  if (!readyConfiguration()) {
    return NextResponse.json({service:'trainlive', status:'setup_required', ready:false}, {status:503,headers});
  }
  const requireLocal2FA = localAdmin2FAEnabled();
  try {
    const checks = await transaction(null, async db => {
      const result = await db.query<{
        result:{ready:boolean;runtime_role_ok:boolean;rls_ok:boolean;seed_ok:boolean;schema_ok:boolean};
        runtime_procedures_ready:boolean
      }>(`SELECT trainlive.production_preflight() AS result,
                to_regprocedure('trainlive.allow_join_attempt(text,text)') IS NOT NULL
                AND to_regprocedure('trainlive.admin_create_class(uuid,text,text,date,text)') IS NOT NULL
                AND to_regprocedure('trainlive.can_create_class()') IS NOT NULL
                AND to_regprocedure('trainlive.resolve_super_admin_oidc(text,text,text)') IS NOT NULL
                AND to_regprocedure('trainlive.manage_class(text)') IS NOT NULL
                AND to_regprocedure('trainlive.lock_live_class_for_response()') IS NOT NULL
                AND to_regprocedure('trainlive.public_class_branding(text)') IS NOT NULL
                AND to_regprocedure('trainlive.admin_update_class_branding(uuid,text,text)') IS NOT NULL
                AND to_regprocedure('trainlive.enterprise_workspace(uuid)') IS NOT NULL
                AND to_regprocedure('trainlive.enterprise_change_assignment(uuid,uuid,text,text)') IS NOT NULL
                AND to_regprocedure('trainlive.class_flow_config(uuid)') IS NOT NULL
                AND to_regprocedure('trainlive.save_class_flow(uuid,jsonb)') IS NOT NULL
                AND to_regprocedure('trainlive.executive_dashboard(uuid,date,date,uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.executive_dashboard(uuid,date,date,uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.tenant_profile(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.tenant_profile(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.has_enterprise_permission(uuid,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.has_enterprise_permission(uuid,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.enterprise_capabilities(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.enterprise_capabilities(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.enterprise_tna(uuid,integer)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.enterprise_tna(uuid,integer)'),'EXECUTE')
                AND to_regprocedure('trainlive.enterprise_learning_overview(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.enterprise_learning_overview(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.enterprise_content_catalog(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.enterprise_content_catalog(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.live_session_monitor(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.live_session_monitor(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.assessment_overview(uuid,integer)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.assessment_overview(uuid,integer)'),'EXECUTE')
                AND to_regprocedure('trainlive.gamification_overview(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.gamification_overview(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.attendance_overview(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.attendance_overview(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.worksheet_review_workspace(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.worksheet_review_workspace(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.save_worksheet_review(uuid,uuid,integer,integer,integer,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.save_worksheet_review(uuid,uuid,integer,integer,integer,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.completion_certificate_register(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.completion_certificate_register(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.request_completion_certificate(uuid,uuid,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.request_completion_certificate(uuid,uuid,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.transition_completion_certificate(uuid,uuid,text,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.transition_completion_certificate(uuid,uuid,text,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.training_evaluation_overview(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.training_evaluation_overview(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.enterprise_training_report(uuid,date,date,uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.enterprise_training_report(uuid,date,date,uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.enterprise_governance_overview(uuid,date,date)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.enterprise_governance_overview(uuid,date,date)'),'EXECUTE')
                AND to_regprocedure('trainlive.authorize_system_operations(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.authorize_system_operations(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.certificate_document(uuid,uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.certificate_document(uuid,uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.verify_certificate(text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.verify_certificate(text)'),'EXECUTE')
                AND to_regprocedure('trainlive.own_certificates(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.own_certificates(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.issue_certificate_claim_token(uuid,uuid,text,integer)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.issue_certificate_claim_token(uuid,uuid,text,integer)'),'EXECUTE')
                AND to_regprocedure('trainlive.redeem_certificate_claim_token(uuid,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.redeem_certificate_claim_token(uuid,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.attendance_approval_register(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.attendance_approval_register(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.submit_attendance_approval(uuid,uuid,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.submit_attendance_approval(uuid,uuid,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.decide_attendance_approval(uuid,uuid,text,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.decide_attendance_approval(uuid,uuid,text,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_inventory(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_inventory(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.save_privacy_retention_proposal(uuid,text,integer,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.save_privacy_retention_proposal(uuid,text,integer,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_retention_register(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_retention_register(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.decide_privacy_retention(uuid,uuid,text,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.decide_privacy_retention(uuid,uuid,text,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_subject_request_register(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_subject_request_register(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.create_privacy_subject_request(uuid,uuid,text,text,timestamptz)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.create_privacy_subject_request(uuid,uuid,text,text,timestamptz)'),'EXECUTE')
                AND to_regprocedure('trainlive.transition_privacy_subject_request(uuid,uuid,text,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.transition_privacy_subject_request(uuid,uuid,text,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_retention_register_page(uuid,integer,integer)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_retention_register_page(uuid,integer,integer)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_subject_request_register_page(uuid,integer,integer)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_subject_request_register_page(uuid,integer,integer)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_retention_register_query(uuid,integer,integer,text,text,text,text)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_retention_register_query(uuid,integer,integer,text,text,text,text)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_subject_request_register_query(uuid,integer,integer,text,text,text,boolean)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_subject_request_register_query(uuid,integer,integer,text,text,text,boolean)'),'EXECUTE')
                AND to_regprocedure('trainlive.privacy_governance_center(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.privacy_governance_center(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.attendance_approval_history_list(uuid,uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.attendance_approval_history_list(uuid,uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.attendance_approval_export_rows(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.attendance_approval_export_rows(uuid)'),'EXECUTE')
                AND to_regprocedure('trainlive.evaluation_l3_l4_register(uuid)') IS NOT NULL
                AND has_function_privilege(current_user,to_regprocedure('trainlive.evaluation_l3_l4_register(uuid)'),'EXECUTE')
                AND (NOT $1::boolean OR (
                  to_regprocedure('trainlive.lms_admin_catalog(uuid)') IS NOT NULL
                  AND to_regprocedure('trainlive.lms_learner_catalog(uuid)') IS NOT NULL
                ))
                AND (NOT $2::boolean OR (
                  to_regprocedure('trainlive.lookup_super_admin_2fa(text)') IS NOT NULL
                  AND has_function_privilege(current_user,to_regprocedure('trainlive.lookup_super_admin_2fa(text)'),'EXECUTE')
                  AND has_function_privilege(current_user,to_regprocedure('trainlive.record_admin_2fa_failure(uuid,uuid,text)'),'EXECUTE')
                  AND has_function_privilege(current_user,to_regprocedure('trainlive.enroll_admin_totp(uuid,uuid,text,bigint)'),'EXECUTE')
                  AND has_function_privilege(current_user,to_regprocedure('trainlive.complete_admin_2fa_login(uuid,uuid,bigint)'),'EXECUTE')
                ))
                  AS runtime_procedures_ready`, [LMS_ENABLED, requireLocal2FA]);
      const row=result.rows[0];
      if(!row)return undefined;
      return {
        ...row.result,
        ready:row.result.ready&&row.runtime_procedures_ready,
        schema_ok:row.result.schema_ok&&row.runtime_procedures_ready
      };
    });
    // Do not expose role names, SQL errors, database URLs or participant data.
    const status=checks?.ready?'ready':
      !checks?.runtime_role_ok?'unsafe_runtime_role':
      !checks?.rls_ok?'rls_required':
      !checks?.seed_ok?'seed_required':'migration_required';
    return NextResponse.json({service:'trainlive',status,ready:status==='ready'},
      {status:status==='ready'?200:503,headers});
  } catch {
    return NextResponse.json({service:'trainlive',status:'unavailable',ready:false}, {status:503,headers});
  }
}
