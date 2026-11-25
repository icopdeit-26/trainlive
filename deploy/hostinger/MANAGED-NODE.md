# TrainLive — Hostinger managed Node.js deployment

Target: https://trainlive.rtiinstitute.id/ | Source: serayamg/trainlive | branch: main.
This is a deployment contract, not evidence of a live installation.

## HPanel build settings

Use Websites → Create site → Web App (Node.js), import the **private** GitHub repository with Hostinger GitHub App access. Do not deploy the legacy root index.html or alter the main site's DNS.

| Setting | Value |
| --- | --- |
| Repository | serayamg/trainlive |
| Branch | main (after release approval; feature branch for isolated staging) |
| Framework | Next.js |
| Root directory | apps/trainlive |
| Node | 22.x |
| Package manager | npm |
| Build | npm run build |
| Output | .next |
| Start | npm run start (when the platform exposes this setting) |

Hostinger manages the process and PORT. Do not force a fixed public port. Use `managed.env.example` as the nonsecret environment checklist. Low-memory build is opt-in and does not change feature behavior. Do not set `NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=true` for new TrainLive production unless existing LMS users require it and separately approve; preserve existing data, routes and source. A new LMS is a separate repository, domain, deployment, database, credentials, cookie scope and identity configuration.

## PostgreSQL and identity

Managed Node.js does not use the Compose PostgreSQL container. Provision or reuse an approved PostgreSQL 16 service with verified TLS, restricted `trainlive_web` login (member of `trainlive_app`) and tested RLS; do not replace it with MySQL. Use a separate trusted operator environment to run migration tools (`tools/trainlive/db-setup.mjs status`, review checksums, backup/restore, then authorized migrate, seed, verify). Never run first-time bootstrap on a data-bearing database. Never put the owner URL in the web runtime. Set pool size conservatively based on worker count and DB limits. Preserve existing signing secret during migration; rotating it can invalidate sessions and encrypted 2FA data. For fresh installs generate independent high-entropy secrets in the approved secret manager.

Set the exact public origin and `TRAINLIVE_DB_SSL=verify-full`. For local admin MFA provision authorized staff via existing tools; never create a default credential. For optional OIDC register the exact callback https://trainlive.rtiinstitute.id/api/auth/staff/callback, validate issuer, audience, state, nonce, verified email and MFA. Keep host-only cookies.

## Reverse proxy validation

Set `TRAINLIVE_TRUST_PROXY=hostinger` only for managed hosting. Verify HTTPS and that Host, X-Forwarded-Host and X-Forwarded-Proto accurately identify the configured origin; the application rejects inconsistent forwarding for OIDC. Ensure the app is not directly exposed on a separate public origin or port. Keep `TRAINLIVE_TRUST_CLIENT_IP=false` unless controlled ingress verification demonstrates that untrusted X-Forwarded-For is overwritten with exactly one valid client IP. Otherwise the shared conservative throttle bucket applies and capacity must be validated. Do not bypass CSRF, TLS or rate limiting to fix a proxy issue.

## Release checklist and rollback

1. Require current-head integration CI and review; no production DB mutations from PR tests.
2. Deploy first to a separate approved staging URL/DB; use an exact staging APP_ORIGIN and IdP callback. Run build, typecheck, security checks, migration/seed, browser and multi-class tests.
3. Confirm Hostinger's selected commit and runtime logs, DNS routing to the correct app, and TLS. Run `bash deploy/hostinger/smoke.sh --domain trainlive.rtiinstitute.id` from a trusted terminal. Expect UI, HTTPS redirect, security headers, admin login and health 200 ready:true.
4. Verify 2FA/SSO manually, reject cross-class access, verify join/poll/quiz/report/export and logout. Load-test 25 seats and 600 concurrent synthetic participants in staging before claiming capacity. Confirm backup restore, monitoring, privacy approval and acceptance.
5. Keep last known-good deployment and securely backed-up environment configuration; if a release fails, redeploy the previously reviewed commit via hPanel after confirming schema compatibility. Database rollback requires DBA review; do not drop data, replay non-idempotent migrations or rotate secrets indiscriminately. Preserve the legacy Vercel deployment separately.

Reference: https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/ and https://www.hostinger.com/support/how-to-deploy-monorepos-with-npm-yarn-or-pnpm-on-hostinger/.
