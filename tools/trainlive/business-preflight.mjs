#!/usr/bin/env node
// Cross-platform (Windows/Linux/macOS) preflight validator for Hostinger Business
// Node.js + Neon PostgreSQL deployments. Read-only; never prints secrets or PII.
//
// Usage:
//   node tools/trainlive/business-preflight.mjs --check-env
//   node tools/trainlive/business-preflight.mjs --check-db
import fs from 'node:fs';
import crypto from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPgClientConfig } from './pg-client.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(here, '../../db/migrations');
const FORBIDDEN_PLACEHOLDERS = ['replace', 'example', 'changeme', 'trainlive_ci_test_key', 'your-secret'];
const OWNER_USERNAMES = new Set(['postgres', 'neondb_owner', 'trainlive_owner', 'admin', 'root']);

function parsePgUrl(raw, name) {
  if (!raw) return { ok: false, error: `${name} is missing` };
  try {
    const url = new URL(raw);
    if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
      return { ok: false, error: `${name} must use postgresql:// scheme` };
    }
    if (!url.hostname || !url.username || !url.password) return {ok:false,error:`${name} requires host, username and password`};
    return {
      ok: true,
      host: url.hostname.toLowerCase(),
      user: decodeURIComponent(url.username || ''),
      database: url.pathname.replace(/^\//, ''),
      pooled: url.hostname.toLowerCase().includes('-pooler.'),
      port: url.port || '5432',
    };
  } catch {
    return { ok: false, error: `${name} is not a valid URL` };
  }
}

export function validateBusinessEnv(env = process.env, {runtimeOnly=false} = {}) {
  const errors = [];
  const warnings = [];
  const checks = [];

  // 1. DATABASE_URL_APP
  const appDb = parsePgUrl(env.DATABASE_URL_APP, 'DATABASE_URL_APP');
  if (!appDb.ok) {
    errors.push(appDb.error);
  } else {
    if (['localhost', '127.0.0.1', '::1', '[::1]'].includes(appDb.host)) {
      errors.push('DATABASE_URL_APP must point to managed Neon PostgreSQL, not loopback');
    }
    if (OWNER_USERNAMES.has(appDb.user.toLowerCase())) {
      errors.push(`DATABASE_URL_APP must use restricted runtime login (e.g. trainlive_web), not privileged user '${appDb.user}'`);
    }
    if (!appDb.database) {
      errors.push('DATABASE_URL_APP must include database name (e.g. /trainlive)');
    }
    checks.push(`DATABASE_URL_APP: host=${appDb.host} user=${appDb.user} db=${appDb.database} pooled=${appDb.pooled}`);
  }

  if (runtimeOnly) {
    for (const key of ['DATABASE_URL_ADMIN','TRAINLIVE_APP_DB_PASSWORD','TRAINLIVE_BACKUP_AGE_IDENTITY','TRAINLIVE_BACKUP_GPG_PRIVATE_KEY']) {
      if (env[key]) errors.push(`${key} is forbidden in the web runtime`);
    }
  }

  // 2. Ensure DATABASE_URL_ADMIN is not identical to DATABASE_URL_APP and warn if present in runtime env
  if (env.DATABASE_URL_ADMIN) {
    warnings.push('DATABASE_URL_ADMIN is set in this shell (OK on trusted operator machine; NEVER copy DATABASE_URL_ADMIN into Hostinger hPanel)');
    const adminDb = parsePgUrl(env.DATABASE_URL_ADMIN, 'DATABASE_URL_ADMIN');
    if (!adminDb.ok) errors.push(adminDb.error);
    else if (appDb.ok) {
      if (adminDb.user === appDb.user) errors.push('DATABASE_URL_APP must NEVER equal DATABASE_URL_ADMIN identity');
      if (adminDb.pooled || adminDb.host !== appDb.host.replace('-pooler.', '.') ||
          adminDb.port !== appDb.port || adminDb.database !== appDb.database)
        errors.push('Operator and runtime connections must target the same direct compute and database');
    }
  }

  // 3. Notify bridge vs pooled endpoint check
  const notifyEnabled = env.TRAINLIVE_NOTIFY_ENABLED !== 'false';
  if (appDb.ok && appDb.pooled && notifyEnabled && !env.DATABASE_URL_NOTIFY) {
    warnings.push('DATABASE_URL_APP uses a pooled Neon endpoint without DATABASE_URL_NOTIFY; set DATABASE_URL_NOTIFY to the direct endpoint (same restricted user) or set TRAINLIVE_NOTIFY_ENABLED=false');
  }
  if (env.DATABASE_URL_NOTIFY) {
    const notifyDb = parsePgUrl(env.DATABASE_URL_NOTIFY, 'DATABASE_URL_NOTIFY');
    if (!notifyDb.ok) {
      errors.push(notifyDb.error);
    } else {
      if (notifyDb.pooled) errors.push('DATABASE_URL_NOTIFY must be a direct (non-pooled) endpoint');
      if (OWNER_USERNAMES.has(notifyDb.user.toLowerCase())) errors.push('DATABASE_URL_NOTIFY must use the restricted runtime login, never owner');
      if (appDb.ok && (notifyDb.user !== appDb.user || notifyDb.database !== appDb.database || notifyDb.host !== appDb.host.replace('-pooler.', '.') || notifyDb.port !== appDb.port)) {
        errors.push('DATABASE_URL_NOTIFY must match DATABASE_URL_APP restricted user, database and compute endpoint');
      }
    }
  }

  // 4. TRAINLIVE_APP_ORIGIN
  const origin = String(env.TRAINLIVE_APP_ORIGIN || '').trim();
  if (!origin) {
    errors.push('TRAINLIVE_APP_ORIGIN is required (e.g. https://trainlive.rtiinstitute.id)');
  } else {
    try {
      const u = new URL(origin);
      if (u.protocol !== 'https:' || u.username || u.password || u.pathname !== '/' || u.search || u.hash || origin.endsWith('/') || u.hostname.includes('example')) {
        errors.push('TRAINLIVE_APP_ORIGIN must be an exact https:// origin with no trailing slash or path');
      } else {
        checks.push(`TRAINLIVE_APP_ORIGIN: ${origin}`);
      }
    } catch {
      errors.push('TRAINLIVE_APP_ORIGIN is not a valid URL');
    }
  }

  // 5. TRAINLIVE_JWT_SECRET
  const jwt = String(env.TRAINLIVE_JWT_SECRET || '');
  if (jwt.length < 32) {
    errors.push('TRAINLIVE_JWT_SECRET must be at least 32 characters (recommend 64-char hex)');
  } else if (FORBIDDEN_PLACEHOLDERS.some(p => jwt.toLowerCase().includes(p))) {
    errors.push('TRAINLIVE_JWT_SECRET contains a placeholder or CI test value');
  } else {
    checks.push(`TRAINLIVE_JWT_SECRET: configured (length=${jwt.length})`);
  }

  // 6. TLS & pool sizing
  const ssl = env.TRAINLIVE_DB_SSL || 'verify-full';
  if (ssl !== 'verify-full') {
    errors.push(`TRAINLIVE_DB_SSL must be verify-full for managed Neon hosting (got '${ssl}')`);
  } else {
    checks.push('TRAINLIVE_DB_SSL: verify-full');
  }

  const poolRaw = env.TRAINLIVE_DB_POOL_MAX || '10';
  const poolMax = Number(poolRaw);
  if (!Number.isInteger(poolMax) || poolMax < 1 || poolMax > 50) {
    errors.push('TRAINLIVE_DB_POOL_MAX must be an integer 1..50');
  } else {
    if (poolMax > 15) warnings.push(`TRAINLIVE_DB_POOL_MAX=${poolMax} may be high for Neon 0.25 CU; start with 10`);
    checks.push(`TRAINLIVE_DB_POOL_MAX: ${poolMax}`);
  }

  // 7. MFA auth path
  const local2fa = env.TRAINLIVE_ADMIN_LOCAL_2FA === 'true';
  // Match staffOIDCConfig's actual runtime requirements, not presence alone.
  let oidcConfigured = false;
  try {
    const issuer = new URL(env.TRAINLIVE_OIDC_ISSUER || '');
    const publicOrigin = new URL(origin);
    const domains = (env.TRAINLIVE_OIDC_ALLOWED_EMAIL_DOMAINS || '').split(',')
      .map(s=>s.trim().toLowerCase()).filter(s=>/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s));
    oidcConfigured = Boolean(issuer.protocol==='https:' && !issuer.username && !issuer.password &&
      publicOrigin.protocol==='https:' && !publicOrigin.username && !publicOrigin.password &&
      publicOrigin.pathname==='/' && !publicOrigin.search && !publicOrigin.hash &&
      env.TRAINLIVE_OIDC_CLIENT_ID?.trim() && domains.length &&
      (!issuer.hostname.endsWith('.auth0.com') || env.TRAINLIVE_OIDC_CLIENT_SECRET?.trim()));
  } catch { /* missing or malformed OIDC config */ }
  if (runtimeOnly && !local2fa && !oidcConfigured) errors.push('OIDC-only setup requires HTTPS issuer, client ID, valid email domain, exact origin and Auth0 client secret if applicable');
  if (!local2fa && !oidcConfigured) {
    errors.push('Staff MFA required: set TRAINLIVE_ADMIN_LOCAL_2FA=true (standalone Super Admin TOTP) and/or configure OIDC MFA');
  } else {
    checks.push(`MFA auth: local2FA=${local2fa} oidc=${oidcConfigured}`);
  }

  // 8. LMS gate
  const lms = env.NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED || 'false';
  if (lms !== 'false') {
    errors.push('NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED must be false until PH21 LMS sign-off');
  } else {
    checks.push('NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED: false');
  }

  return { ok: errors.length === 0, errors, warnings, checks };
}

function loadRepoMigrations() {
  return fs.readdirSync(migrationsDir)
    .filter(f => /^\d{3}_[a-z0-9_]+\.sql$/.test(f))
    .sort()
    .map(f => {
      const sql = fs.readFileSync(resolve(migrationsDir, f), 'utf8');
      return { file: f, sha: crypto.createHash('sha256').update(sql).digest('hex') };
    });
}

// Managed PostgreSQL proxies can terminate TLS before the backend, so
// pg_stat_ssl is diagnostic only. Require the actual authorized TLS socket
// created by node-postgres with certificate verification enabled.
export function verifiedClientTls(client, mode) {
  const stream = client?.connection?.stream;
  return mode === 'verify-full' && stream?.encrypted === true && stream?.authorized === true;
}

async function checkDatabaseReadOnly(env = process.env) {
  const { default: pg } = await import('pg');
  const report = { admin: null, runtime: null, ok: true };
  if (!env.DATABASE_URL_ADMIN && !env.DATABASE_URL_APP) {
    throw new Error('Set DATABASE_URL_ADMIN and/or DATABASE_URL_APP to run --check-db');
  }

  if (env.DATABASE_URL_ADMIN) {
    const { cfg, host, mode } = buildPgClientConfig('DATABASE_URL_ADMIN', 'trainlive-preflight-admin', env);
    const db = new pg.Client(cfg);
    await db.connect();
    try {
      await db.query('BEGIN READ ONLY');
      const info = (await db.query(`
        SELECT current_database() AS db,
               (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS tls_active,
               to_regclass('trainlive_meta.schema_migration') IS NOT NULL AS ledger_exists,
               to_regclass('trainlive.class_session') IS NOT NULL AS schema_exists,
               EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='trainlive' AND table_name='staff_user' AND column_name='password_hash') AS password_column,
               EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='trainlive' AND table_name='staff_user' AND column_name='totp_enabled') AS totp_column
      `)).rows[0];
      const repoMigrations = loadRepoMigrations();
      let appliedCount = 0;
      let pendingFiles = [];
      let changedFiles = [];
      let unknownFiles = [];
      if (info.ledger_exists) {
        const rows = (await db.query('SELECT filename, sha256 FROM trainlive_meta.schema_migration')).rows;
        const applied = new Map(rows.map(r => [r.filename, r.sha256]));
        const known = new Set(repoMigrations.map(m => m.file));
        for (const f of applied.keys()) if (!known.has(f)) unknownFiles.push(f);
        for (const m of repoMigrations) {
          const sha = applied.get(m.file);
          if (!sha) pendingFiles.push(m.file);
          else if (sha !== m.sha) changedFiles.push(m.file);
          else appliedCount++;
        }
      } else {
        pendingFiles = repoMigrations.map(m => m.file);
      }

      let inventory = null;
      if (info.schema_exists) {
        const inv = (await db.query(`
          SELECT (SELECT count(*)::int FROM trainlive.class_session) AS classes,
                 (SELECT count(*)::int FROM trainlive.participant) AS participants,
                 (SELECT count(*)::int FROM trainlive.content_version WHERE status='published') AS published_versions,
                 (SELECT count(*)::int FROM trainlive.staff_user WHERE is_super_admin IS TRUE) AS super_admins,
                 ${info.password_column ? '(SELECT count(*)::int FROM trainlive.staff_user WHERE is_super_admin IS TRUE AND password_hash IS NOT NULL)' : 'NULL::int'} AS super_admins_with_password,
                 ${info.totp_column ? '(SELECT count(*)::int FROM trainlive.staff_user WHERE is_super_admin IS TRUE AND totp_enabled IS TRUE)' : 'NULL::int'} AS super_admins_with_totp
        `)).rows[0];
        inventory = inv;
      }

      await db.query('COMMIT');
      const adminReady = verifiedClientTls(db, mode) &&
        pendingFiles.length === 0 && changedFiles.length === 0 && unknownFiles.length === 0;
      if (!adminReady) report.ok = false;
      report.admin = {
        host,
        tlsMode: mode,
        tlsActive: verifiedClientTls(db, mode),
        backendTlsActive: Boolean(info.tls_active),
        database: info.db,
        migrations: { applied: appliedCount, total: repoMigrations.length, pendingCount: pendingFiles.length, changedCount: changedFiles.length, unknownCount: unknownFiles.length },
        inventory,
        ready: adminReady,
      };
    } finally {
      await db.end();
    }
  }

  if (env.DATABASE_URL_APP) {
    const { cfg, host, mode } = buildPgClientConfig('DATABASE_URL_APP', 'trainlive-preflight-app', env);
    const db = new pg.Client(cfg);
    await db.connect();
    try {
      await db.query('BEGIN READ ONLY');
      await db.query('SET LOCAL ROLE trainlive_app');
      const r = (await db.query(`
        SELECT current_database() AS db,
               (SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()) AS tls_active,
               trainlive.production_preflight() AS preflight,
               to_regprocedure('trainlive.lookup_super_admin_2fa(text)') IS NOT NULL
                 AND to_regprocedure('trainlive.complete_admin_2fa_login(uuid,uuid,bigint)') IS NOT NULL
                 AND to_regprocedure('trainlive.evaluation_l3_l4_register(uuid)') IS NOT NULL
                 AND to_regprocedure('trainlive.privacy_governance_center(uuid)') IS NOT NULL
                 AND to_regprocedure('trainlive.attendance_approval_export_rows(uuid)') IS NOT NULL
                 AS core_v60_procedures_ready
      `)).rows[0];
      await db.query('COMMIT');
      const runtimeReady = Boolean(verifiedClientTls(db, mode) && r.preflight?.ready && r.core_v60_procedures_ready);
      if (!runtimeReady) report.ok = false;
      report.runtime = {
        host,
        tlsMode: mode,
        tlsActive: verifiedClientTls(db, mode),
        backendTlsActive: Boolean(r.tls_active),
        database: r.db,
        preflight: r.preflight,
        core_v60_procedures_ready: r.core_v60_procedures_ready,
        ready: runtimeReady,
      };
    } catch (e) {
      await db.query('ROLLBACK').catch(() => {});
      report.ok = false;
      report.runtime = { host, tlsMode: mode, ready: false, error: e.code || e.message };
    } finally {
      await db.end();
    }
  }

  if (env.DATABASE_URL_ADMIN && env.DATABASE_URL_APP) {
    const admin = parsePgUrl(env.DATABASE_URL_ADMIN, 'DATABASE_URL_ADMIN');
    const app = parsePgUrl(env.DATABASE_URL_APP, 'DATABASE_URL_APP');
    if (!admin.ok || !app.ok || admin.pooled || admin.host !== app.host.replace('-pooler.', '.') || admin.port !== app.port || admin.database !== app.database || admin.user === app.user) {
      report.ok = false;
      report.targetMatch = false;
    } else report.targetMatch = true;
  }
  return report;
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const runtimeOnly = args.has('--check-runtime-env');
  const checkEnv = args.has('--check-env') || runtimeOnly;
  if (runtimeOnly && args.has('--check-db')) { console.error('Runtime-only validation must not open database connections'); process.exit(1); }
  const checkDb = args.has('--check-db');
  if (!checkEnv && !checkDb) {
    console.error('Usage: node tools/trainlive/business-preflight.mjs --check-runtime-env | --check-env [--check-db] | --check-db');
    process.exit(1);
  }
  let ok = true;
  if (checkEnv) {
    const res = validateBusinessEnv(process.env, {runtimeOnly});
    for (const c of res.checks) console.info(`  [OK]   ${c}`);
    for (const w of res.warnings) console.warn(`  [WARN] ${w}`);
    for (const e of res.errors) console.error(`  [FAIL] ${e}`);
    if (!res.ok) ok = false;
  }
  if (checkDb) {
    try {
      const dbReport = await checkDatabaseReadOnly(process.env);
      console.info(JSON.stringify(dbReport, null, 2));
      if (!dbReport.ok) ok = false;
    } catch (e) {
      console.error(`  [FAIL] ${e.message}`);
      ok = false;
    }
  }
  if (!ok) {
    console.error('NO-GO: Hostinger Business + Neon preflight failed');
    process.exit(1);
  }
  console.info('PASS: Hostinger Business + Neon preflight checks passed');
}
