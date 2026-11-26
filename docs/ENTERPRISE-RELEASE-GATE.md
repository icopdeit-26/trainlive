# TrainLive Enterprise Release Gate

**Status:** `NO-GO` for Production Release (Implementation & Stabilization Branch `fix/master-remediation-b01-b04` — not yet production-approved).  
**Last Verified:** 2026-11-26  
**Candidate Branch:** `fix/master-remediation-b01-b04` (PR #1)  
**Target Production Domain:** `https://trainlive.rtiinstitute.id` (Hostinger KVM VPS)

---

## Mandatory Evidence Required Before Production GO

1. **Exact candidate commit & green CI run:** Full `TrainLive integration` GitHub Actions run PASS with zero skipped mandatory steps on the exact release SHA.
2. **Database migrations & SQL regression:** All **60 migrations (`001`–`060`)** and **49 SQL tests (`01`–`49`, including enterprise suite `14`–`49`)** PASS on fresh DB and upgrade path; migration checksums and advisory lock verified.
3. **Application quality & unit tests:** `tsc --noEmit` (0 errors), `next build` (0 warnings/errors), `validate-seed.mjs`, and all **14 unit & security audit suites** (`admin-2fa.mjs`, `oidc-issuer.mjs`, `oidc-google.mjs`, `themes.mjs`, `operations-telemetry.mjs`, `operations-backup.mjs`, `certificate-pdf.mjs`, `csv-security.mjs`, `csv-import.mjs`, `ics-calendar.mjs`, `live-state.mjs`, `pii-mask.mjs`, `xlsx-export.mjs`, `repo-security-audit.mjs`) PASS.
4. **Dependency security:** Zero critical vulnerabilities (`npm audit --omit=dev --audit-level=critical` PASS); `zod@4.6.7` remediated and `exceljs` replaced with zero-dependency OOXML generator (removing 188 packages & `uuid` advisory); remaining build-time `postcss` advisory (`BL-007`) tracked for Next.js 16 wave.
5. **Security & Isolation:** Tenant/class RLS isolation, maker-checker enforcement (attendance, certificates, retention, DSR, legal hold, privacy notice, incident closure, Kirkpatrick L3/L4), local TOTP opt-in fail-closed (`404` when disabled), `certificate_only` JWT scope isolation, and public `/verify-certificate` privacy verified.
6. **Hostinger KVM VPS Infrastructure:** Migrate `trainlive.rtiinstitute.id` to dedicated Hostinger KVM VPS running `deploy/hostinger/compose.yaml` (two-network architecture: `edge` + `private_db internal: true`), Caddy TLS, PostgreSQL 16, local TOTP 2FA.
7. **Backup & Restore Drill:** Verified `backup.sh` archive checksum, `age`/`gpg` encrypted offsite replication (fail-closed if unencrypted), isolated `restore-drill.sh` execution with recorded `elapsedSec` RTO/RPO, and active `trainlive-backup.timer`.
8. **UAT & Capacity:** Mandatory scenarios in `docs/testing/MASTER-UAT-MATRIX.md` (470 scenarios) executed on staging, 25-browser UAT PASS, 600-user load capacity validated on representative VPS.
9. **LMS Gate (Independent):** Keep `NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=false` (verified `404` on all LMS pages/APIs) until dedicated PH21 LMS release gate is signed off.

---

## Live Production Observation (2026-11-26)

Read-only HTTPS inspection of `https://trainlive.rtiinstitute.id/api/health` returned:
- **HTTP Status:** `503 Service Unavailable`
- **Response Body:** `{"service":"trainlive","status":"setup_required","ready":false}`
- **Observed Headers:** `platform: hostinger`, `panel: hpanel`, `Server: hcdn`

**Conclusion:** Live production is currently **NO-GO** (`setup_required` on Hostinger hPanel/hCDN) and must be provisioned on dedicated Hostinger KVM VPS per `AGENTS.md` and `deploy/hostinger/README.md` before opening participant access.

---

## Production Deployment Procedure (Hostinger KVM VPS)

1. Confirm exact candidate SHA, green CI, approved UAT, maintenance window, and named rollback owner.
2. Inspect VPS via `bash deploy/hostinger/preflight.sh --check-dns` (never print secrets).
3. Configure `TRAINLIVE_BACKUP_ENCRYPTION=age` (or `gpg`) and `TRAINLIVE_BACKUP_OFFSITE_TARGET` in `hostinger.env`; run `bash deploy/hostinger/backup.sh` and validate the archive with `bash deploy/hostinger/restore-drill.sh` on isolated infrastructure. Record `elapsedSec` and archive SHA-256.
4. Verify migration status with `db-setup.mjs status`. Never baseline an unverified schema.
5. Run `bash deploy/hostinger/bootstrap.sh` (first installation) or `bash deploy/hostinger/upgrade.sh` (existing deployment) only after approval.
6. Provision/verify Super Admin 2FA (`setup-admin-2fa.mjs`) and install backup scheduler (`sudo bash deploy/hostinger/install-backup-timer.sh`).
7. Run `bash deploy/hostinger/smoke.sh` and verify public HTTPS, `/api/health` `ready:true`, real MFA admin login/logout, synthetic tenant isolation, participant join, live session, certificate PDF/QR, and reporting. Never use real customer data in smoke tests.
8. Stop immediately on any failure. Preserve evidence and execute approved rollback plan.


## Current evidence
Prior tested candidate 5e51c9d2c688a20a6df33aeed5a06934d406fcaf passed both CI runs 45850843080 and 45850834183. Any new commit requires fresh CI. Branch protection remains mandatory and blocked by repository plan/integration permissions. No merge or deployment until owner approval, exact SHA checks and full staging evidence. See [UAT ledger](testing/UAT-CI-EVIDENCE-470.md).
