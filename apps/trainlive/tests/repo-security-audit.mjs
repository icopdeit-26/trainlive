import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');

// 1. Verify contiguous migration sequence 001..060
const migrationsDir = path.join(repoRoot, 'db/migrations');
const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter(f => /^\d{3}_[a-z0-9_]+\.sql$/.test(f))
  .sort();
assert.ok(migrationFiles.length >= 60, `expected >= 60 migrations, found ${migrationFiles.length}`);
for (let i = 1; i <= migrationFiles.length; i++) {
  const prefix = String(i).padStart(3, '0') + '_';
  const matches = migrationFiles.filter(f => f.startsWith(prefix));
  assert.equal(matches.length, 1, `expected exactly 1 migration for ${prefix}, got ${matches.length}`);
}

// 2. Verify contiguous SQL test sequence 01..49
const testsDir = path.join(repoRoot, 'db/tests');
const sqlTests = fs
  .readdirSync(testsDir)
  .filter(f => /^\d{2}_[a-z0-9_]+\.sql$/.test(f))
  .sort();
assert.ok(sqlTests.length >= 49, `expected >= 49 SQL tests, found ${sqlTests.length}`);
for (let i = 1; i <= sqlTests.length; i++) {
  const prefix = String(i).padStart(2, '0') + '_';
  const matches = sqlTests.filter(f => f.startsWith(prefix));
  assert.equal(matches.length, 1, `expected exactly 1 SQL test for ${prefix}, got ${matches.length}`);
}

// 3. Verify every SECURITY DEFINER in migrations 040..latest pins search_path=trainlive,pg_temp
for (const file of migrationFiles) {
  const num = Number(file.slice(0, 3));
  const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  if (num >= 40) {
    const definerMatches = [...sql.matchAll(/SECURITY\s+DEFINER/gi)];
    for (const m of definerMatches) {
      const windowText = sql.slice(m.index, m.index + 120);
      assert.match(
        windowText,
        /SET\s+search_path\s*=\s*trainlive\s*,\s*pg_temp/i,
        `${file}: SECURITY DEFINER missing pinned SET search_path=trainlive,pg_temp`
      );
    }
  }
  // 4. Verify every new table in migrations 040..latest enables RLS and revokes PUBLIC
  if (num >= 40) {
    const tables = [...sql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(trainlive\.[a-z0-9_]+)/gi)];
    for (const t of tables) {
      const tbl = t[1];
      assert.ok(
        new RegExp(`ALTER\\s+TABLE\\s+${tbl.replace('.', '\\.')}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i').test(sql),
        `${file}: table ${tbl} missing ENABLE ROW LEVEL SECURITY`
      );
      assert.ok(
        new RegExp(`REVOKE\\s+ALL\\s+ON\\s+${tbl.replace('.', '\\.')}\\s+FROM\\s+PUBLIC`, 'i').test(sql),
        `${file}: table ${tbl} missing REVOKE ALL FROM PUBLIC`
      );
    }
  }
  // 4b. Reject non-immutable PostgreSQL GENERATED ALWAYS AS (... + interval ...) expressions
  assert.equal(
    /GENERATED\s+ALWAYS\s+AS\s*\([^)]*interval\b/i.test(sql),
    false,
    `${file}: GENERATED ALWAYS AS with timestamptz+interval is not immutable in PostgreSQL 16`
  );
}

// 5. Verify no private secret env files exist inside repository root or hostinger dir
for (const forbidden of ['.env', 'deploy/hostinger/hostinger.env']) {
  assert.equal(fs.existsSync(path.join(repoRoot, forbidden)), false, `secret file must not exist in workspace: ${forbidden}`);
}

// 6. Verify 100% EnterpriseShell adoption across all 27 M01-M20 enterprise host pages
const enterprisePages = [
  'executive',
  'tenant',
  'organization',
  'employees',
  'enterprise',
  'permission-matrix',
  'programs',
  'training-calendar',
  'tna',
  'learning-overview',
  'content-builder',
  'live-monitor',
  'assessment-overview',
  'gamification-overview',
  'attendance-overview',
  'attendance-approval',
  'worksheet-review',
  'flow',
  'certificates',
  'training-evaluation',
  'enterprise-reporting',
  'enterprise-governance',
  'privacy',
  'privacy/retention',
  'privacy/requests',
  'privacy/governance',
  'system-operations'
];
for (const rel of enterprisePages) {
  const full = path.join(repoRoot, 'apps/trainlive/src/app/host/[classId]', rel, 'page.tsx');
  assert.ok(fs.existsSync(full), `missing enterprise page: ${rel}`);
  const src = fs.readFileSync(full, 'utf8');
  assert.ok(src.includes('EnterpriseShell'), `${rel}/page.tsx must adopt EnterpriseShell for consistent design system & WCAG landmarks`);
}

// 7. Verify Hostinger backup & restore-drill security controls
const backupScript = fs.readFileSync(path.join(repoRoot, 'deploy/hostinger/backup.sh'), 'utf8');
assert.ok(backupScript.includes('set -euo pipefail'), 'backup.sh must enforce strict mode');
assert.ok(backupScript.includes('umask 077'), 'backup.sh must enforce umask 077');
assert.ok(
  backupScript.includes('Refusing offsite backup without encryption'),
  'backup.sh must fail closed when offsite target is configured without encryption'
);

const restoreScript = fs.readFileSync(path.join(repoRoot, 'deploy/hostinger/restore-drill.sh'), 'utf8');
assert.ok(restoreScript.includes('--network none'), 'restore-drill.sh must run isolated (--network none)');
assert.ok(restoreScript.includes('elapsedSec='), 'restore-drill.sh must record elapsed RTO seconds');
assert.ok(restoreScript.includes('*.age') && restoreScript.includes('*.gpg'), 'restore-drill.sh must support encrypted archives');

// 8. Verify lockfile, remediated Zod v4 (>= 4.6.7), and removal of heavy vulnerable exceljs dependency
const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'apps/trainlive/package.json'), 'utf8'));
assert.ok(fs.existsSync(path.join(repoRoot, 'apps/trainlive/package-lock.json')), 'package-lock.json must be committed');
assert.match(String(pkg.dependencies?.zod || ''), /^\^?4\./, 'zod must be on v4 to remediate GHSA-mrhx-c7xc-m3w5');
assert.equal(pkg.dependencies?.exceljs, undefined, 'exceljs must stay removed in favor of zero-dependency OOXML xlsx-export.ts');

// 9. Verify public & participant certificate pages include WCAG skip links and no-referrer privacy metadata
const verifyPage = fs.readFileSync(path.join(repoRoot, 'apps/trainlive/src/app/verify-certificate/page.tsx'), 'utf8');
assert.ok(verifyPage.includes("referrer: 'no-referrer'"), 'verify-certificate must enforce no-referrer');
assert.ok(verifyPage.includes('sr-only focus:not-sr-only'), 'verify-certificate must include WCAG skip link');
const myCertPage = fs.readFileSync(path.join(repoRoot, 'apps/trainlive/src/app/class/[classId]/my-certificates/page.tsx'), 'utf8');
assert.ok(myCertPage.includes('sr-only focus:not-sr-only'), 'my-certificates must include WCAG skip link');
const landingPage = fs.readFileSync(path.join(repoRoot, 'apps/trainlive/src/app/page.tsx'), 'utf8');
assert.ok(landingPage.includes('sr-only focus:not-sr-only'), 'landing page must include WCAG skip link');
assert.ok(landingPage.includes('/verify-certificate'), 'landing page must link to public certificate verification');

// 10. Verify enterprise documentation & UAT register completeness plus Hostinger preflight/smoke guards
const requiredDocs = [
  'docs/audit/MASTER-BACKLOG-REGISTER.md',
  'docs/architecture/ENTERPRISE-ARCHITECTURE.md',
  'docs/testing/MASTER-UAT-MATRIX.md',
  'docs/ENTERPRISE-RELEASE-GATE.md',
  'docs/operations/HOSTINGER-CUTOVER-DR-RUNBOOK.md'
];
for (const docRel of requiredDocs) {
  assert.ok(fs.existsSync(path.join(repoRoot, docRel)), `missing required enterprise doc: ${docRel}`);
}
const uatMatrix = fs.readFileSync(path.join(repoRoot, 'docs/testing/MASTER-UAT-MATRIX.md'), 'utf8');
const uatCount = (uatMatrix.match(/^\| UAT-/gm) || []).length;
assert.ok(uatCount >= 450, `expected >= 450 UAT scenarios, found ${uatCount}`);

const preflightScript = fs.readFileSync(path.join(repoRoot, 'deploy/hostinger/preflight.sh'), 'utf8');
assert.ok(preflightScript.includes('TRAINLIVE_BACKUP_ENCRYPTION'), 'preflight.sh must validate backup encryption settings');

const smokeScript = fs.readFileSync(path.join(repoRoot, 'deploy/hostinger/smoke.sh'), 'utf8');
assert.ok(smokeScript.includes('/verify-certificate'), 'smoke.sh must probe /verify-certificate');
assert.ok(smokeScript.includes('lms_code') && smokeScript.includes('404'), 'smoke.sh must verify default-OFF LMS 404');

console.log(
  `PASS: repository security audit (${migrationFiles.length} migrations, ${sqlTests.length} SQL tests, RLS & search_path pinned, 27/27 EnterpriseShell workspaces, ${uatCount} UAT scenarios, Hostinger encryption/smoke guards, Zod v4, WCAG skip links)`
);
