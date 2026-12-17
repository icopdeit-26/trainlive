#!/usr/bin/env node
// Network-free contract tests for cross-platform Hostinger Business + Neon
// operator tools: pg-client.mjs, business-smoke.mjs, and business-preflight.mjs.
import assert from 'node:assert/strict';
import { buildPgClientConfig } from './pg-client.mjs';
import { validatePublicDomain, runPublicSmoke } from './business-smoke.mjs';
import { validateBusinessEnv, verifiedClientTls } from './business-preflight.mjs';
import { backupConfig } from './business-backup.mjs';
import { fileURLToPath } from 'node:url';

// 1. pg-client TLS config tests
{
  const neon = buildPgClientConfig(
    'DATABASE_URL_ADMIN',
    'test-neon',
    { DATABASE_URL_ADMIN: 'postgresql://owner:pass@ep-cool.ap-southeast-1.aws.neon.tech/trainlive?sslmode=disable&ssl=false' }
  );
  assert.equal(neon.mode, 'verify-full');
  assert.equal(neon.host, 'ep-cool.ap-southeast-1.aws.neon.tech');
  assert.deepEqual(neon.cfg.ssl, { rejectUnauthorized: true, ca: undefined });
  assert.equal(neon.cfg.connectionString.includes('sslmode'), false, 'sslmode must be stripped from URL');
  assert.equal(neon.cfg.connectionString.includes('ssl='), false, 'ssl param must be stripped from URL');

  const local = buildPgClientConfig(
    'DATABASE_URL_ADMIN',
    'test-local',
    { DATABASE_URL_ADMIN: 'postgresql://trainlive_owner:pass@localhost:5432/trainlive' }
  );
  assert.equal(local.mode, 'disable');
  assert.equal(local.cfg.ssl, false);

  assert.throws(
    () => buildPgClientConfig('DATABASE_URL_ADMIN', 'bad', { DATABASE_URL_ADMIN: 'postgresql://u:p@ep.neon.tech/db', TRAINLIVE_DB_SSL: 'prefer' }),
    /verify-full, require or disable/
  );
  assert.throws(
    () => buildPgClientConfig('DATABASE_URL_ADMIN', 'bad-scheme', { DATABASE_URL_ADMIN: 'http://ep.neon.tech/db' }),
    /postgresql:\/\//
  );
}

// 2. business-smoke domain validation and HTTP contract tests
{
  assert.equal(validatePublicDomain('TrainLive.RTIInstitute.id'), 'trainlive.rtiinstitute.id');
  assert.throws(() => validatePublicDomain('https://trainlive.rtiinstitute.id'), /invalid public hostname/);
  assert.throws(() => validatePublicDomain('trainlive.example.com'), /invalid public hostname/);
  assert.throws(() => validatePublicDomain('trainlive..rtiinstitute.id'), /invalid public hostname/);

  function makeMockFetch({ redirect = 'https://training.test.invalid/', healthStatus = 200, healthBody = '{"service":"trainlive","status":"ready","ready":true}', healthCache = 'no-store', lmsStatus = 404, omitHeader = '', releaseSha = '' } = {}) {
    return async (url) => {
      const headers = new Headers();
      if (url === 'http://training.test.invalid/') {
        headers.set('location', redirect);
        return new Response('', { status: 301, headers });
      }
      if (url === 'https://training.test.invalid/') {
        const defaults = {
          'content-security-policy': "default-src 'self'",
          'strict-transport-security': 'max-age=31536000',
          'x-content-type-options': 'nosniff',
          'x-frame-options': 'DENY',
          'cross-origin-opener-policy': 'same-origin-allow-popups',
          'cross-origin-resource-policy': 'same-origin',
        };
        for (const [k, v] of Object.entries(defaults)) {
          if (k !== omitHeader) headers.set(k, v);
        }
        return new Response('<html><title>TrainLive</title></html>', { status: 200, headers });
      }
      if (url === 'https://training.test.invalid/admin/login') {
        return new Response('<html><h1>Login Administrator</h1></html>', { status: 200, headers });
      }
      if (url === 'https://training.test.invalid/verify-certificate') {
        return new Response('<html><h1>Verifikasi Sertifikat</h1></html>', { status: 200, headers });
      }
      if (url === 'https://training.test.invalid/lms') {
        return new Response('Not Found', { status: lmsStatus, headers });
      }
      if (url === 'https://training.test.invalid/api/health') {
        if (healthCache) headers.set('cache-control', healthCache);
        if (releaseSha) headers.set('x-trainlive-build-sha', releaseSha);
        return new Response(healthBody, { status: healthStatus, headers });
      }
      throw new Error(`Unexpected URL in mock fetch: ${url}`);
    };
  }

  const pass = await runPublicSmoke('training.test.invalid', { fetchImpl: makeMockFetch() });
  assert.equal(pass.ok, true);
  assert.equal(pass.results.length, 6);
  const approvedSha = 'a'.repeat(40);
  const releasePass = await runPublicSmoke('training.test.invalid', {
    expectedReleaseSha: approvedSha, fetchImpl: makeMockFetch({releaseSha: approvedSha})
  });
  assert.equal(releasePass.results.at(-1).check, 'release_sha');
  for (const releaseSha of ['', 'unknown', 'b'.repeat(40)]) {
    await assert.rejects(() => runPublicSmoke('training.test.invalid', {
      expectedReleaseSha: approvedSha, fetchImpl: makeMockFetch({releaseSha})
    }), /deployed build SHA missing or differs/);
  }
  await assert.rejects(() => runPublicSmoke('training.test.invalid', {
    expectedReleaseSha: 'abc123', fetchImpl: makeMockFetch()
  }), /full lowercase Git SHA/);

  await assert.rejects(
    () => runPublicSmoke('training.test.invalid', { fetchImpl: makeMockFetch({ redirect: 'https://training.test.invalid.evil.test/' }) }),
    /HTTP redirect does not target/
  );
  await assert.rejects(
    () => runPublicSmoke('training.test.invalid', { fetchImpl: makeMockFetch({ omitHeader: 'content-security-policy' }) }),
    /Content Security Policy missing/
  );
  await assert.rejects(
    () => runPublicSmoke('training.test.invalid', { fetchImpl: makeMockFetch({ lmsStatus: 200 }) }),
    /LMS route expected 404/
  );
  await assert.rejects(
    () => runPublicSmoke('training.test.invalid', {
      fetchImpl: makeMockFetch({ healthStatus: 503, healthBody: '{"service":"trainlive","status":"setup_required","ready":false}' }),
    }),
    /status=setup_required.*Set hPanel runtime env vars/
  );
  await assert.rejects(
    () => runPublicSmoke('training.test.invalid', { fetchImpl: makeMockFetch({ healthCache: 'public, max-age=60' }) }),
    /must not be cached/
  );
}

// 3. business-preflight environment contract tests
{
  const validEnv = {
    DATABASE_URL_APP: 'postgresql://trainlive_web:secretvalue@ep-prod.ap-southeast-1.aws.neon.tech/trainlive',
    TRAINLIVE_APP_ORIGIN: 'https://trainlive.rtiinstitute.id',
    TRAINLIVE_JWT_SECRET: 'a'.repeat(64),
    TRAINLIVE_DB_SSL: 'verify-full',
    TRAINLIVE_DB_POOL_MAX: '10',
    TRAINLIVE_ADMIN_LOCAL_2FA: 'true',
    NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED: 'false',
  };
  const ok = validateBusinessEnv(validEnv);
  assert.equal(ok.ok, true, `expected valid env to pass, got errors: ${ok.errors.join('; ')}`);

  const ownerRejected = validateBusinessEnv({
    ...validEnv,
    DATABASE_URL_APP: 'postgresql://neondb_owner:secretvalue@ep-prod.ap-southeast-1.aws.neon.tech/trainlive',
  });
  assert.equal(ownerRejected.ok, false);
  assert.ok(ownerRejected.errors.some(e => /restricted runtime login/.test(e)));

  const sameAsAdmin = validateBusinessEnv({
    ...validEnv,
    DATABASE_URL_ADMIN: validEnv.DATABASE_URL_APP,
  });
  assert.equal(sameAsAdmin.ok, false);
  assert.ok(sameAsAdmin.errors.some(e => /NEVER equal DATABASE_URL_ADMIN/.test(e)));

  const runtime = {runtimeOnly:true};
  assert.equal(validateBusinessEnv(validEnv,runtime).ok,true);
  for (const extra of [
    {DATABASE_URL_ADMIN:'postgresql://owner:fixture@ep-prod.ap-southeast-1.aws.neon.tech/trainlive'},
    {TRAINLIVE_APP_DB_PASSWORD:'fixture'},
    {TRAINLIVE_BACKUP_AGE_IDENTITY:'private-file'},
    {DATABASE_URL_APP:'postgresql://trainlive_web@ep-prod.ap-southeast-1.aws.neon.tech/trainlive'}
  ]) assert.equal(validateBusinessEnv({...validEnv,...extra},runtime).ok,false);
  const oidc = {...validEnv,TRAINLIVE_ADMIN_LOCAL_2FA:'false',
    TRAINLIVE_OIDC_ISSUER:'https://tenant.auth0.com',
    TRAINLIVE_OIDC_CLIENT_ID:'fixture-client',TRAINLIVE_OIDC_ALLOWED_EMAIL_DOMAINS:'rtiinstitute.id'};
  assert.equal(validateBusinessEnv(oidc,runtime).ok,false);
  assert.equal(validateBusinessEnv({...oidc,TRAINLIVE_OIDC_CLIENT_SECRET:'fixture-secret'},runtime).ok,true);
  assert.equal(validateBusinessEnv({...oidc,TRAINLIVE_OIDC_ISSUER:'http://issuer.invalid'},runtime).ok,false);
  assert.equal(validateBusinessEnv({...oidc,TRAINLIVE_OIDC_ISSUER:'https://issuer.invalid',TRAINLIVE_OIDC_ALLOWED_EMAIL_DOMAINS:'not-a-domain'},runtime).ok,false);

  const noMfa = validateBusinessEnv({
    ...validEnv,
    TRAINLIVE_ADMIN_LOCAL_2FA: 'false',
  });
  assert.equal(noMfa.ok, false);
  assert.ok(noMfa.errors.some(e => /Staff MFA required/.test(e)));

  const weakJwt = validateBusinessEnv({
    ...validEnv,
    TRAINLIVE_JWT_SECRET: 'short',
  });
  assert.equal(weakJwt.ok, false);
  assert.ok(weakJwt.errors.some(e => /at least 32 characters/.test(e)));

  const badOrigin = validateBusinessEnv({
    ...validEnv,
    TRAINLIVE_APP_ORIGIN: 'https://trainlive.rtiinstitute.id/',
  });
  assert.equal(badOrigin.ok, false);
  assert.ok(badOrigin.errors.some(e => /no trailing slash/.test(e)));

  for (const overrides of [
    { NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED: 'true' },
    { TRAINLIVE_APP_ORIGIN: 'https://user:password@trainlive.rtiinstitute.id' },
    { DATABASE_URL_NOTIFY: 'postgresql://trainlive_web:secretvalue@ep-other.ap-southeast-1.aws.neon.tech/trainlive' },
  ]) {
    assert.equal(validateBusinessEnv({...validEnv,...overrides}).ok, false);
  }
  assert.equal(validateBusinessEnv({
    ...validEnv,
    DATABASE_URL_APP: 'postgresql://trainlive_web:secretvalue@ep-prod-pooler.ap-southeast-1.aws.neon.tech/trainlive',
    DATABASE_URL_NOTIFY: validEnv.DATABASE_URL_APP,
  }).ok,true);

  const badNotify = validateBusinessEnv({
    ...validEnv,
    DATABASE_URL_NOTIFY: 'postgresql://trainlive_web:secretvalue@ep-prod-pooler.ap-southeast-1.aws.neon.tech/trainlive',
  });
  assert.equal(badNotify.ok, false);
  assert.ok(badNotify.errors.some(e => /direct \(non-pooled\) endpoint/.test(e)));
}

// Proxy backend TLS may be false even when the client TLS socket is authorized.
assert.equal(verifiedClientTls({connection:{stream:{encrypted:true,authorized:true}}},'verify-full'),true);
assert.equal(verifiedClientTls({connection:{stream:{encrypted:true,authorized:false}}},'verify-full'),false);
assert.equal(verifiedClientTls({connection:{stream:{encrypted:false,authorized:true}}},'verify-full'),false);
assert.equal(verifiedClientTls({connection:{stream:{encrypted:true,authorized:true}}},'require'),false);
assert.equal(verifiedClientTls({},'verify-full'),false);
{
  const env={
    DATABASE_URL_ADMIN:'postgresql://trainlive_owner:fixture@ep-prod.ap-southeast-1.aws.neon.tech/trainlive?sslmode=disable',
    DATABASE_URL_APP:'postgresql://trainlive_web:fixture@ep-prod.ap-southeast-1.aws.neon.tech/trainlive',
    TRAINLIVE_JWT_SECRET:'f'.repeat(64),
    TRAINLIVE_APP_ORIGIN:'https://trainlive.rtiinstitute.id',
    TRAINLIVE_ADMIN_LOCAL_2FA:'true',
    TRAINLIVE_DB_SSL:'verify-full',
    TRAINLIVE_BACKUP_CA_FILE:fileURLToPath(import.meta.url), // file existence only; no external execution
    TRAINLIVE_BACKUP_AGE_RECIPIENT:'age1'+'q'.repeat(58),
    TRAINLIVE_BACKUP_OFFSITE_TARGET:'approved:trainlive/backup',
    TRAINLIVE_BACKUP_DIR:'private-fixture',
    PGOPTIONS:'-c ssl=off',
  };
  assert.equal(validateBusinessEnv(env).ok,true);
  assert.equal(validateBusinessEnv({...env,DATABASE_URL_APP:env.DATABASE_URL_APP.replace('ep-prod','ep-staging')}).ok,false);
  assert.equal(validateBusinessEnv({...env,DATABASE_URL_APP:env.DATABASE_URL_APP.replace('trainlive_web','trainlive_owner')}).ok,false);
  assert.equal(validateBusinessEnv({...env,DATABASE_URL_NOTIFY:env.DATABASE_URL_APP.replace('.tech/','.tech:5433/')}).ok,false);
  // Shape validation accepts both native recipient types; encryption itself
  // rejects an invalid key checksum before any offsite transfer.
  const pqRecipient='age1pq1'+'q'.repeat(1952);
  assert.equal(backupConfig({...env,TRAINLIVE_BACKUP_AGE_RECIPIENT:pqRecipient}).recipient,pqRecipient);
  for (const bad of ['age1pq1q','age1pq1'+'q'.repeat(4097),'AGE-SECRET-KEY-PQ-1fixture',pqRecipient+'\n'+env.TRAINLIVE_BACKUP_AGE_RECIPIENT])
    assert.throws(()=>backupConfig({...env,TRAINLIVE_BACKUP_AGE_RECIPIENT:bad}),/Valid native age public recipient/);
  assert.equal(backupConfig(env).major,'16');
  assert.equal(backupConfig({...env,TRAINLIVE_BACKUP_PG_MAJOR:'18'}).major,'18');
  for(const major of ['','17','19','18-alpine','18;echo unsafe'])
    assert.throws(()=>backupConfig({...env,TRAINLIVE_BACKUP_PG_MAJOR:major}),/Select PostgreSQL 16 or 18/);
  const cfg=backupConfig(env);
  assert.equal(cfg.pgEnv.PGSSLMODE,'verify-full');
  assert.equal(cfg.pgEnv.PGOPTIONS,undefined);
  assert.equal(cfg.safeEnv.DATABASE_URL_ADMIN,undefined);
  assert.equal(cfg.safeEnv.TRAINLIVE_JWT_SECRET,undefined);
  assert.equal(cfg.safeEnv.PGPASSWORD,undefined);
  assert.throws(()=>backupConfig({...env,TRAINLIVE_BACKUP_OFFSITE_TARGET:'C:/backups'}),/offsite/);
  assert.throws(()=>backupConfig({...env,DATABASE_URL_ADMIN:env.DATABASE_URL_ADMIN.replace('ep-prod','ep-prod-pooler')}),/Direct Neon/);
  assert.throws(()=>backupConfig({...env,TRAINLIVE_DB_SSL:'require'}),/verify-full/);
}
console.log('PASS: Hostinger Business + Neon operator TLS, smoke, and preflight contract tests');
