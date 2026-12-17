#!/usr/bin/env node
// Cross-platform (Windows/Linux/macOS) read-only public smoke probe for
// Hostinger Business + Neon or Hostinger VPS deployments.
// Requires no private environment file, credentials, bash, or curl binary.
//
// Usage:
//   node tools/trainlive/business-smoke.mjs --domain trainlive.rtiinstitute.id
//   node tools/trainlive/business-smoke.mjs --domain staging-trainlive.rtiinstitute.id
import { fileURLToPath } from 'node:url';

const HOST_RE = /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/;

export function validatePublicDomain(raw) {
  const domain = String(raw || '').trim().toLowerCase();
  if (!domain || !HOST_RE.test(domain) || domain.includes('example') || domain.includes('..')) {
    throw new Error('NO-GO: invalid public hostname (provide bare hostname, e.g. trainlive.rtiinstitute.id)');
  }
  return domain;
}

function healthRemediation(status) {
  switch (status) {
    case 'setup_required':
      return 'Set hPanel runtime env vars (DATABASE_URL_APP, TRAINLIVE_JWT_SECRET >=32 chars, TRAINLIVE_APP_ORIGIN, TRAINLIVE_ADMIN_LOCAL_2FA=true or OIDC) and redeploy/restart.';
    case 'migration_required':
      return 'After verified encrypted backup, run db-setup.mjs migrate (001-060) and verify runtime procedures.';
    case 'seed_required':
      return 'Run seed.mjs and seed-rbap.mjs --publish from trusted operator machine.';
    case 'unsafe_runtime_role':
      return 'DATABASE_URL_APP must use restricted login (trainlive_web), never migration owner/superuser.';
    case 'rls_required':
      return 'Ensure RLS migrations (002+) are applied and enforced on all trainlive tables.';
    case 'unavailable':
      return 'Database connection failed; verify DATABASE_URL_APP host, credentials, and TRAINLIVE_DB_SSL=verify-full.';
    default:
      return 'Inspect Hostinger runtime logs and Neon connectivity without exposing secrets.';
  }
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function runPublicSmoke(rawDomain, { lmsEnabled = false, expectedReleaseSha, fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
  const domain = validatePublicDomain(rawDomain);
  if (expectedReleaseSha !== undefined && !/^[0-9a-f]{40}$/.test(expectedReleaseSha)) {
    throw new Error('NO-GO: expected release must be a full lowercase Git SHA');
  }
  const base = `https://${domain}`;
  const results = [];

  // 1. Verify HTTP -> HTTPS redirect targets exact approved host.
  let httpRes;
  try {
    httpRes = await fetchWithTimeout(fetchImpl, `http://${domain}/`, { redirect: 'manual' }, Math.min(timeoutMs, 15000));
  } catch (e) {
    throw new Error(`NO-GO: public HTTP port 80 is unreachable (${e.message})`);
  }
  if (httpRes.status !== 301 && httpRes.status !== 308) {
    throw new Error(`NO-GO: expected HTTP->HTTPS redirect (301/308), got HTTP ${httpRes.status}`);
  }
  const location = (httpRes.headers.get('location') || '').trim();
  if (location !== `https://${domain}` && location !== `https://${domain}/`) {
    throw new Error(`NO-GO: HTTP redirect does not target https://${domain} (got ${location || 'empty'})`);
  }
  results.push({ check: 'http_redirect', ok: true, detail: `${httpRes.status} -> ${location}` });

  // 2. Verify HTTPS root UI and mandatory security headers.
  let rootRes;
  try {
    rootRes = await fetchWithTimeout(fetchImpl, `${base}/`, { redirect: 'manual' }, timeoutMs);
  } catch (e) {
    throw new Error(`NO-GO: public HTTPS root is unreachable or TLS invalid (${e.message})`);
  }
  if (rootRes.status !== 200) throw new Error(`NO-GO: root HTTP ${rootRes.status}`);
  const rootBody = await rootRes.text();
  if (!rootBody.includes('TrainLive')) throw new Error('NO-GO: root is not the TrainLive UI');

  const csp = rootRes.headers.get('content-security-policy') || '';
  const hsts = rootRes.headers.get('strict-transport-security') || '';
  const nosniff = rootRes.headers.get('x-content-type-options') || '';
  const xfo = rootRes.headers.get('x-frame-options') || '';
  const coop = rootRes.headers.get('cross-origin-opener-policy') || '';
  const corp = rootRes.headers.get('cross-origin-resource-policy') || '';
  if (!csp) throw new Error('NO-GO: Content Security Policy missing');
  if (!hsts) throw new Error('NO-GO: Strict-Transport-Security (HSTS) missing');
  if (!/^nosniff$/i.test(nosniff.trim())) throw new Error('NO-GO: X-Content-Type-Options nosniff missing');
  if (!/^DENY$/i.test(xfo.trim())) throw new Error('NO-GO: clickjacking protection (X-Frame-Options: DENY) missing');
  if (!coop) throw new Error('NO-GO: Cross-Origin-Opener-Policy missing');
  if (!/^same-origin$/i.test(corp.trim())) throw new Error('NO-GO: Cross-Origin-Resource-Policy same-origin missing');
  results.push({ check: 'https_root_and_headers', ok: true, detail: '200 + 6 security headers' });

  // 3. Verify /admin/login renders cleanly.
  const adminRes = await fetchWithTimeout(fetchImpl, `${base}/admin/login`, { redirect: 'manual' }, timeoutMs);
  if (adminRes.status !== 200) throw new Error(`NO-GO: /admin/login HTTP ${adminRes.status}`);
  const adminBody = await adminRes.text();
  if (!adminBody.includes('Login Administrator')) {
    throw new Error('NO-GO: /admin/login did not render expected TrainLive administrator page');
  }
  results.push({ check: 'admin_login', ok: true, detail: '200 Login Administrator' });

  // 4. Verify public /verify-certificate page renders cleanly.
  const verifyRes = await fetchWithTimeout(fetchImpl, `${base}/verify-certificate`, { redirect: 'manual' }, timeoutMs);
  if (verifyRes.status !== 200) throw new Error(`NO-GO: /verify-certificate HTTP ${verifyRes.status}`);
  const verifyBody = await verifyRes.text();
  if (!verifyBody.includes('Verifikasi Sertifikat')) {
    throw new Error('NO-GO: /verify-certificate did not render expected TrainLive page');
  }
  results.push({ check: 'verify_certificate', ok: true, detail: '200 Verifikasi Sertifikat' });

  // 5. Verify default-OFF LMS gate unless explicitly enabled.
  if (!lmsEnabled) {
    const lmsRes = await fetchWithTimeout(fetchImpl, `${base}/lms`, { redirect: 'manual' }, timeoutMs);
    if (lmsRes.status !== 404) {
      throw new Error(`NO-GO: LMS route expected 404 when disabled, got HTTP ${lmsRes.status}`);
    }
    results.push({ check: 'lms_disabled_gate', ok: true, detail: '404' });
  }

  // 6. Deep runtime health probe.
  const healthRes = await fetchWithTimeout(fetchImpl, `${base}/api/health`, { redirect: 'manual' }, timeoutMs);
  const healthCache = healthRes.headers.get('cache-control') || '';
  const healthText = await healthRes.text();
  let healthJson = null;
  try {
    healthJson = JSON.parse(healthText);
  } catch {
    // Handled below
  }
  if (healthRes.status !== 200) {
    const statusLabel = healthJson?.status || 'unknown';
    throw new Error(`NO-GO: health HTTP ${healthRes.status} (status=${statusLabel}). ${healthRemediation(statusLabel)}`);
  }
  if (!healthJson || healthJson.service !== 'trainlive' || healthJson.status !== 'ready' || healthJson.ready !== true) {
    throw new Error('NO-GO: health response is not trainlive ready:true');
  }
  if (!/no-store/i.test(healthCache)) {
    throw new Error('NO-GO: health endpoint must not be cached (Cache-Control: no-store missing)');
  }
  results.push({ check: 'api_health', ok: true, detail: '200 ready:true no-store' });

  if (expectedReleaseSha !== undefined) {
    const observed = healthRes.headers.get('x-trainlive-build-sha');
    if (observed !== expectedReleaseSha) throw new Error('NO-GO: deployed build SHA missing or differs from approved release');
    results.push({check:'release_sha', ok:true, detail:observed});
  }
  return { ok: true, base, results };
}

function parseCliArgs(argv) {
  let domain = '';
  let lmsEnabled = false;
  let expectedReleaseSha;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--domain' && argv[i + 1]) {
      domain = argv[++i];
    } else if (argv[i].startsWith('--domain=')) {
      domain = argv[i].slice('--domain='.length);
    } else if (argv[i] === '--expect-release' && argv[i + 1]) {
      expectedReleaseSha = argv[++i];
    } else if (argv[i] === '--expect-lms=true') {
      lmsEnabled = true;
    } else if (argv[i] === '--expect-lms=false') {
      lmsEnabled = false;
    } else {
      throw new Error('Usage: node tools/trainlive/business-smoke.mjs --domain approved-public-domain [--expect-lms=false] [--expect-release FULL_SHA]');
    }
  }
  if (!domain) {
    throw new Error('Usage: node tools/trainlive/business-smoke.mjs --domain approved-public-domain [--expect-lms=false] [--expect-release FULL_SHA]');
  }
  return { domain, lmsEnabled, expectedReleaseSha };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    const { domain, lmsEnabled, expectedReleaseSha } = parseCliArgs(process.argv.slice(2));
    const out = await runPublicSmoke(domain, { lmsEnabled, expectedReleaseSha });
    for (const r of out.results) {
      console.info(`  [PASS] ${r.check}: ${r.detail}`);
    }
    console.info(`PASS: TrainLive HTTPS redirect, TLS, frontend, /admin/login, /verify-certificate, security headers and technical health at ${out.base}`);
    if (expectedReleaseSha === undefined) console.info('Release SHA was not verified; technical smoke only.');
    console.info('Next: verify real MFA admin login/logout, class isolation, backup/restore evidence and owner approval before opening participant access.');
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
