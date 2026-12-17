# TrainLive V7 — Hostinger Business Node.js + existing Neon PostgreSQL

## Scope and deployment gate
Hostinger Business with Neon is the selected production profile, subject to hosted staging acceptance and release approval. Hostinger Business supports Next.js and GitHub builds but does not provide Docker, inbound WebSockets or always-on workers. Requests are limited to 120 seconds. SSE is best-effort; authenticated polling must remain functional. Keep LMS disabled. Do not run migration owner scripts in the web runtime.

## Verified checkpoint 2026-12-10
Main SHA 80635deb3098759c026b60ea76a3f54fa2b66572, [CI 48455378960](https://github.com/icopdeit-26/trainlive/actions/runs/48455378960), 48/48 reported steps passed. Existing Neon project trainlive-production, PG16, Singapore, database trainlive. Production ledger 15/60 (all 15 exact SHA-256 matches against this checkout), 6 existing classes and 6 participants. Staging ledger originally 13/60; all 13 matched production. Executed migrations 014–060 on existing staging only, each with transactional advisory lock, expected preceding ledger count, exact repository SQL and atomic SHA-256 ledger insertion. No production migration, reset, role rotation or deletion.

Staging after upgrade: 60/60 migrations, 46 tables, 39 RLS-enabled tables; CTC v1 unchanged, CTC v2 and RBAP v1 published. The initial manual staging seed attempt used an invalid enum cast and rolled back; corrected to actual text schema and publication succeeded. Two synthetic RBAP staging batches, 30 seats each, scheduled WIB, 15 activity snapshots and four worksheet snapshots each, zero participants; assigned synthetic facilitator records, not real MFA users. Verified restricted login trainlive_web_staging + SET LOCAL ROLE trainlive_app: database preflight ready=true, rls_ok=true, seed_ok=true, schema_ok=true, runtime_role_ok=true; class A reads 15 own items/4 own worksheets and zero foreign class items/worksheets. This is direct database rehearsal, NOT hosted browser UAT or proof of runtime credential transfer. Production remains at baseline 015 until authorized upgrade with verified recovery.

Neon currently reports 0.25 CU max and 6-hour project recovery history; validate resource sufficiency, backup/restore and data residency before opening a class. Do not change compute plan or incur costs without owner approval.

## AC13 — hPanel native application
Use an isolated staging subdomain first, staging-trainlive.rtiinstitute.id, not a second production deployment against the same DB. In hPanel Websites > Node.js Web App, import icopdeit-26/trainlive; select reviewed candidate/release branch. Framework Next.js; Node.js 22.x; npm; root apps/trainlive; build command npm run build (ensure dev/build dependencies installed; if omitted use npm ci --include=dev && npm run build); output .next; start npm run start if exposed by hPanel. Do not set static export. Managed HTTPS. No Docker/Caddy commands. Do not automatically redeploy unapproved main to production.

## AC14 — trusted operator, separate machine
Use approved exact checkout, Node.js 22, npm install --prefix tools/trainlive --omit=dev. Set DATABASE_URL_ADMIN to direct owner endpoint locally, DATABASE_URL_APP to restricted runtime endpoint, TRAINLIVE_DB_SSL=verify-full. Never publish owner credentials to hPanel, repo, CI logs or chat. On staging:
- node tools/trainlive/db-setup.mjs status
- node tools/trainlive/db-setup.mjs verify
- node tools/trainlive/seed-rbap.mjs --validate
Before production migration: approved maintenance window, encrypted offsite pg_dump (direct endpoint, no owner secret in shell history), restore to isolated DB and verify, record exact release and recovery checkpoint, verify 15 applied migration hashes and data inventory. Then run db-setup.mjs migrate, status, seed.mjs, seed-rbap.mjs --publish, verify, recheck existing data and counts. No --baseline-through for the already tracked database. Do not recreate/reset existing roles. Never run fixtures or synthetic CI throttle resets in production.

## AC15 — runtime
Use business.env.example as the variable inventory. DATABASE_URL_APP uses restricted login; staging uses trainlive_web_staging, production trainlive_web. Start with direct endpoint (pooler currently disabled), pool max 10 is a hypothesis, TLS verify-full. If using pooled endpoint in future, DATABASE_URL_NOTIFY must be direct endpoint of same compute, database and runtime identity; otherwise disable notification bridge with TRAINLIVE_NOTIFY_ENABLED=false and test polling. Never use owner for listener. No DATABASE_URL_ADMIN in runtime. Set distinct random JWT secret per environment, correct HTTPS origin and OIDC MFA or approved local admin MFA. Staging and prod secrets must differ. After deploy verify HTTPS, /api/health ready:true, /admin/login and /lms 404. Inspect actual Hostinger process limits, response errors and DB resource usage. Coordinate per-source throttling for the admin login path at managed ingress where supported. The app bounds password verification concurrency per process. Hostinger rollback does not roll back DB schema.

## AC16 — RBAP
After hosted staging acceptance, production deployment approval and recovery/security gates: use seed-rbap.mjs --create-class with confirmed start date, batch and capacity; assign-staff.mjs with authorized MFA-backed facilitator, inspect-rbap-pilot.mjs. Store output privately. The local TOTP path is for approved Super Admin only; ordinary facilitators need OIDC MFA. Test login and mobile participant flow, all 20-question assessments, workshop/worksheet, analytics, report exports, cross-class denial and SSE/polling fallback on actual hosting. Test repeated p95 <=300ms on approved pilot scope; 600-seat enterprise capacity not certified. Share join code only after business owner approves. Original PowerPoint/Excel remain fallback.

References:
https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/
https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/


## V7.1 pre-production recovery rehearsal — 2026-12-10
PR #8 merged to main at `4b6ab99f4877dc1e4d3ccc8cf7b7657afabf0c5b`; candidate run [48460033505](https://github.com/icopdeit-26/trainlive/actions/runs/48460033505) and main run [48469937381](https://github.com/icopdeit-26/trainlive/actions/runs/48469937381) both completed with 48/48 reported steps successful. Latest main synthetic API p95: RBAP 60 participants 336 ms, CTC 90 participants 281 ms, CTC 600 participants 1522 ms. SSE 90 subscribers max 69 ms, zero foreign events. Strict pilot/enterprise SLA and hosted acceptance remain pending.

Production manual snapshot `snap-shiny-term-b3szmfvn` created before migration. Restored with finalize=false to isolated branch `trainlive-v71-recovery-rehearsal` (br-flat-violet-b3t8n263). Before upgrade: 15 ledger rows, 6 classes, 6 participants, 9633792 bytes; ledger and class/participant identity digests matched production. Applied 016–060 on that restored branch only, using transactional advisory lock, expected preceding ledger count, exact GitHub SQL and same-transaction checksum insert. After: 60 ledger rows, 46 tables, 39 RLS-enabled tables, 6 classes and 6 participants. Identity digests unchanged and ledger digest identical to previously upgraded staging. Restricted login trainlive_web with SET LOCAL ROLE trainlive_app returned ready=true, rls_ok=true, seed_ok=true, schema_ok=true, runtime_role_ok=true. Production itself remained 15/60 with six classes and six participants. Snapshot retained; recovery rehearsal branch is now upgraded and must not be mistaken for an unchanged restore target. Do not connect public staging to the branch containing copied production data. No data dumps or credentials included in this record.

Neon organization is Free, currently 0.25 CU, one manual snapshot slot and 6-hour restore history; no paid plan change made. Snapshot restore is not an encrypted offsite backup and identity digests do not verify every value. Actual backup export, isolated offsite restore, RTO/RPO measurement, reviewed release, approved maintenance window and hosted acceptance remain mandatory. Do not finalize a restore over production without explicit authorized change control. Migration runner now proposes atomic DDL+ledger and pre-validation of applied migration history; CI fault injection must pass before relying on the new runner. No live migration or deployment from this change.


## V7.3 controlled administrator activation and release checkpoint
PR #9 reviewed and merged to main at `00447af4cca6253144b5d4b40bf7ea1f20ba3f0c`. Exact candidate CI [48471396012](https://github.com/icopdeit-26/trainlive/actions/runs/48471396012) passed all 48 steps including intentional ledger rejection/rollback/retry. Direct Neon comparison of all 19 legacy tables using their original columns, counts and ordered row-value hashes matched after migration rehearsal. Exact health-query SQL passed staging and recovery rehearsal but not original production (runtime procedures missing). Original production remains migration 015 pending authorized maintenance and offsite backup. No privileged identity created in this change.

For an already approved Super Admin assigned as a facilitator, use the trusted operator machine with private owner connection and shell tracing disabled. Never put passwords in command arguments, shell history, hPanel variables or logs. Use Bash:
```bash
set +x
read -rsp "Approved admin password: " admin_password; printf '\n'
printf '%s\n' "$admin_password" | node tools/trainlive/setup-admin-2fa.mjs "$CLASS_ID" "$APPROVED_ADMIN_EMAIL" --password-stdin
unset admin_password
```
This requires an existing approved privileged assignment; it does not promote ordinary staff. The reset option is a separately authorized recovery action. Verify successful TOTP enrollment, logout, re-login and class access on the actual staging website before production activation. CI input-validation tests do not constitute real MFA enrollment. Never paste passwords, connection strings, enrollment QR or recovery codes into chat. Use a separate synthetic identity for public staging and do not connect it to the recovery branch containing copied production data.


## V7.4 native operator gates
PR #10 exact head `31c6f86cda4321e10dfd28a48b58cedff73849fd` passed [CI 48487679121](https://github.com/icopdeit-26/trainlive/actions/runs/48487679121) 48/48, including protected stdin input regression, and independently approved and merged to main `29ffca45a59468c5aa0f56ffbf33bc160012e7bc`. PR #9 merged main run [48487173544](https://github.com/icopdeit-26/trainlive/actions/runs/48487173544) passed 48/48. PR #10 synthetic p95 RBAP 60=334 ms, CTC 90=482 ms, CTC 600=1892 ms; SSE 90 max 50 ms, zero foreign events. Pilot performance remains variable; no hosted SLA claim.

### Native encrypted backup
On an approved separate trusted Linux operator machine (not web runtime), install PostgreSQL 16 client and age. Create a private mode-600 libpq service file with the approved direct production Neon endpoint, database trainlive, owner login, TLS verify-full; keep any password in a mode-600 passfile. Verify the project, branch and endpoint independently in Neon Console. Set PGSERVICEFILE, PGSERVICE and PGPASSFILE (paths/service name only). Do not put passwords in the shell command, repository or hPanel. Ensure shell tracing is off. Create a mode-700 output directory. Use the approved recovery custodian's public age recipient:
```bash
mkdir -m 700 -p "$HOME/trainlive-backups"
bash deploy/hostinger/business-backup.sh "$HOME/trainlive-backups" "$APPROVED_AGE_RECIPIENT"
```
The script streams a PostgreSQL custom dump through age without storing plaintext, writes SHA256SUMS and checks the ciphertext. This is an export step only. Copy the encrypted archive and checksum to approved independent offsite storage and verify checksum there. A separate authorized recovery custodian must decrypt and restore into a new isolated database with required roles, never the live database; record row reconciliation, measured RTO/RPO, key custody and recovery evidence. A checksum alone does not establish recoverability. Do not run `pg_restore --clean` against a live database.

### Native public smoke
After staging deployment with its separate database and credentials, no private VPS env file is needed:
```bash
bash deploy/hostinger/smoke.sh --domain staging-trainlive.rtiinstitute.id
```
After the approved production release, run the same command for trainlive.rtiinstitute.id. This probes DNS/TLS, exact HTTP redirect, root UI, security headers, admin page, certificate page, disabled LMS and health ready:true/no-store. Failure is NO-GO; passing is technical smoke only, not a real staff MFA or performance acceptance. Mock HTTP contract test is part of CI. The existing no-argument VPS smoke mode remains supported.

### Cross-platform Node.js operator commands (Windows PowerShell / Linux / macOS)
When operating from a Windows workstation without Bash/curl/psql, use the pure Node.js operator tools (all database tools enforce `TRAINLIVE_DB_SSL=verify-full` automatically for non-loopback hosts via `tools/trainlive/pg-client.mjs`):
```powershell
# 1. Install operator DB dependencies (no devDependencies)
npm.cmd install --prefix tools/trainlive --omit=dev --no-audit --no-fund

# 2. Validate hPanel runtime variables locally (never commit or paste secrets into chat;
#    never copy DATABASE_URL_ADMIN into Hostinger hPanel)
node tools/trainlive/business-preflight.mjs --check-env

# 3. Inspect Neon migration ledger & runtime role readiness (read-only)
node tools/trainlive/business-preflight.mjs --check-db

# 4. After verified encrypted backup & restore drill, run migrations + seeds + verify:
node tools/trainlive/db-setup.mjs status
node tools/trainlive/db-setup.mjs migrate
node tools/trainlive/seed.mjs
node tools/trainlive/seed-rbap.mjs --publish
node tools/trainlive/db-setup.mjs verify

# 5. Provision Super Admin password via protected stdin (no echo, no argv secret):
$sec = Read-Host -AsSecureString "Approved admin password"
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try {
  [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr) |
    node tools/trainlive/setup-admin-2fa.mjs $CLASS_ID $APPROVED_ADMIN_EMAIL --password-stdin
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

# 6. Public production/staging smoke probe (no private env file or secrets required):
node tools/trainlive/business-smoke.mjs --domain trainlive.rtiinstitute.id
```
Note: `business-smoke.mjs` is technical smoke verification only; real MFA admin login/logout, class isolation, and verified offsite encrypted backup/restore remain mandatory before opening participant access.


## V7.5 native offsite backup gate (operator workstation, not Hostinger)
The original production DB is still at 015 (six classes and six participants); staging and recovery rehearsal are at 060. Existing provider snapshot `snap-shiny-term-b3szmfvn` is retained. Do not overwrite it or finalize a restore. Use the native encrypted backup only after an authorized storage destination and operator identity are configured. Never put these operator variables in the website environment.

Install PostgreSQL 16 client tools (`pg_dump`), age and rclone on a trusted Windows/Linux/macOS workstation. Configure an approved encrypted/offsite rclone remote and a trusted CA bundle for the direct Neon endpoint. Configure locally:
- DATABASE_URL_ADMIN: existing direct Neon owner connection, protected secret; no pooler
- TRAINLIVE_DB_SSL=verify-full
- TRAINLIVE_BACKUP_CA_FILE: approved CA bundle file path
- TRAINLIVE_BACKUP_AGE_RECIPIENT: public age recipient (keep private identity separately)
- TRAINLIVE_BACKUP_OFFSITE_TARGET: approved rclone remote:path, not a local directory
- TRAINLIVE_BACKUP_DIR: private non-repository directory with restricted OS permissions

Run `node tools/trainlive/business-backup.mjs --approved-offsite-backup`. The custom archive is streamed through age; no plaintext dump is written. Only encrypted archive and checksum are uploaded; an encrypted copy is downloaded and hash-compared. Record resulting archive hash and status. This is not a restore certification.

On a separate approved operator recovery machine, retrieve the encrypted archive and checksum from offsite, set TRAINLIVE_BACKUP_AGE_IDENTITY to the private key file securely, and run:
```bash
TRAINLIVE_RESTORE_EXPECTED_MIGRATION=015 bash deploy/hostinger/restore-drill.sh /secure/path/trainlive-ARCHIVE.dump.age
```
Docker is required only on the isolated operator recovery machine, NOT Business Hosting. A pre-upgrade backup must be checked against the historical ledger, not fail merely because migration 060 tables are absent. Record restore elapsed time and reconcile class/participant counts and legacy data against the source. Do not claim formal RPO/RTO until measured. If the release has advanced, use the actual approved baseline, not a hard-coded 015.

Preflight now checks operator/runtime target identity, tolerates legacy MFA columns and requires an authorized TLS socket. PostgreSQL backend pg_stat_ssl is reported separately because managed proxies can terminate TLS; it is not proof of the external client connection. The Neon connector returned backend ssl=false on its own sessions; direct workstation/hPanel TLS still needs actual verification. Candidate/main CI and independent release approval remain mandatory. No production migration, external transfer, account change or hosted deployment was executed in this checkpoint.


## V7.9 production setup_required remediation
Public probe on 2026-12-11 12:08 UTC: production DNS resolved, certificate validation passed, /api/health HTTP 503 with setup_required; proposed staging hostname unresolved. Exact main 6846cf24 CI 48/48 success. The application health response intentionally does not disclose which secret is absent. Do not weaken the readiness check or publish credentials.

On the trusted operator computer, prepare a private file OUTSIDE the repo containing only intended hPanel runtime variables (distinct staging/production files). Do not export owner credentials or private backup keys. From the reviewed checkout, run:
```powershell
node --env-file="C:\\secure\\trainlive-runtime.env" tools/trainlive/business-preflight.mjs --check-runtime-env
```
Use a fresh shell without conflicting inherited variables; Node gives inherited env precedence over env-file values. This validates runtime configuration offline and never connects to the database. For an approved local Super Admin path, set TRAINLIVE_ADMIN_LOCAL_2FA=true. OIDC-only setup must satisfy actual issuer/client/domain/origin requirements, including client secret for Auth0. The configuration check does not prove real MFA enrollment. After correcting hPanel values, redeploy the approved SHA, verify /api/health, and keep participant access closed until recovery, migration and acceptance gates are met. Do not rotate an existing JWT secret indiscriminately (existing sessions and encrypted TOTP material may be affected). No actual configuration change, production mutation or deployment was performed in this checkpoint.


## PostgreSQL 18 recovery candidate — matching-major operator gate
The historical PG16 instructions above apply only to the legacy source. For the separately approved PG18 TrainLive target, install matching PostgreSQL 18 client tools (`psql` and `pg_dump`) on the trusted operator machine, and explicitly set `TRAINLIVE_BACKUP_PG_MAJOR=18` for backup and restore. The default remains 16 for backward compatibility. The approved PG18 target database is named `neondb`; for the Bash export explicitly set `TRAINLIVE_BACKUP_EXPECTED_DB=neondb` after independently checking the project and branch. Do not substitute a different database merely to satisfy the guard. Confirm the source project, branch, database, direct endpoint and major independently before export. The backup commands reject a source/client major mismatch. The disposable restore image is selected from the same allowlist (16 or 18), with no network or production credentials. Use the adjacent ciphertext checksum and an independent recovery custodian; record the actual archive SHA, ledger reconciliation and measured RTO/RPO. The PG18 CI drill uses synthetic data and cannot certify an encrypted hosted backup, offsite restore, or production cutover. Never overwrite or repoint the live DB without approved recovery and cutover controls.


## Exact checkout build identity gate
After deployment, run the public probe with the independently approved full lowercase main commit SHA:

```bash
node tools/trainlive/business-smoke.mjs --domain trainlive.rtiinstitute.id --expect-release "$APPROVED_RELEASE_SHA"
```
The health endpoint reports the Git checkout identity baked into the Next.js build as X-TrainLive-Build-SHA. A missing, unknown or mismatched header fails this release-specific probe. Builds without Git metadata report unknown; obtain a supported build checkout or independently verified hPanel build provenance before release sign-off. Do not set a manual SHA to manufacture a pass. This is checkout identity evidence, not a cryptographic artifact attestation or proof that the live database points at the approved branch. The existing smoke without --expect-release remains technical readiness only. All hosted MFA, isolation, recovery and business acceptance gates still apply.
