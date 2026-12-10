# TrainLive V7 — Hostinger Business Node.js + existing Neon PostgreSQL

## Scope and deployment gate
This is an alternative managed-hosting pilot profile, not a replacement of the VPS enterprise architecture or a full production certification. Hostinger Business supports Next.js and GitHub builds but does not provide Docker, inbound WebSockets or always-on workers. Requests are limited to 120 seconds. SSE is best-effort; authenticated polling must remain functional. Keep LMS disabled. Do not run migration owner scripts in the web runtime.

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
Use business.env.example as the variable inventory. DATABASE_URL_APP uses restricted login; staging uses trainlive_web_staging, production trainlive_web. Start with direct endpoint (pooler currently disabled), pool max 10 is a hypothesis, TLS verify-full. If using pooled endpoint in future, DATABASE_URL_NOTIFY must be direct endpoint of same compute, database and runtime identity; otherwise disable notification bridge with TRAINLIVE_NOTIFY_ENABLED=false and test polling. Never use owner for listener. No DATABASE_URL_ADMIN in runtime. Set distinct random JWT secret per environment, correct HTTPS origin and OIDC MFA or approved local admin MFA. Staging and prod secrets must differ. After deploy verify HTTPS, /api/health ready:true, /admin/login and /lms 404. Inspect actual Hostinger process limits, response errors and DB resource usage. Hostinger rollback does not roll back DB schema.

## AC16 — RBAP
After hosted staging acceptance, production deployment approval and recovery/security gates: use seed-rbap.mjs --create-class with confirmed start date, batch and capacity; assign-staff.mjs with authorized MFA-backed facilitator, inspect-rbap-pilot.mjs. Store output privately. The local TOTP path is for approved Super Admin only; ordinary facilitators need OIDC MFA. Test login and mobile participant flow, all 20-question assessments, workshop/worksheet, analytics, report exports, cross-class denial and SSE/polling fallback on actual hosting. Test repeated p95 <=300ms on approved pilot scope; 600-seat enterprise capacity not certified. Share join code only after business owner approves. Original PowerPoint/Excel remain fallback.

References:
https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/
https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/
