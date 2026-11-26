# TrainLive Enterprise Release Gate

**Status:** `NO-GO` for Production Release (Implementation & Stabilization Branch `fix/master-remediation-b01-b04` — not yet production-approved).  
**Last Verified:** 2026-11-27 (repository/CI metadata)  
**Candidate Branch:** `fix/master-remediation-b01-b04` (PR #1)  
**Target Production Domain:** `https://trainlive.rtiinstitute.id` (Hostinger KVM VPS)

---

## Mandatory Evidence Required Before Production GO

1. **Exact candidate commit & green CI run:** Full `TrainLive integration` GitHub Actions run PASS with zero skipped mandatory steps on the exact release SHA.
2. **Database migrations & SQL regression:** All **60 migrations (`001`–`060`)** and **49 SQL tests (`01`–`49`, including enterprise suite `14`–`49`)** PASS on fresh DB and upgrade path; migration checksums and advisory lock verified.
3. **Application quality & unit tests:** `tsc --noEmit` (0 errors), `next build` (0 warnings/errors), `validate-seed.mjs`, and all **14 unit & security audit suites** (`admin-2fa.mjs`, `oidc-issuer.mjs`, `oidc-google.mjs`, `themes.mjs`, `operations-telemetry.mjs`, `operations-backup.mjs`, `certificate-pdf.mjs`, `csv-security.mjs`, `csv-import.mjs`, `ics-calendar.mjs`, `live-state.mjs`, `pii-mask.mjs`, `xlsx-export.mjs`, `repo-security-audit.mjs`) PASS.
4. **Dependency security:** Zero high or critical vulnerabilities; CI enforces `npm audit --audit-level=high`. Prior candidate 2820b0f reported zero vulnerabilities after PostCSS override 8.5.33; revalidate exact release SHA. Independent VAPT remains mandatory.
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
Prior tested candidate `2820b0f39152af63dbf2d128c9d091b43b223db1` passed CI runs 45868988914 and 45868979725. Candidate `0b3639ae5b9d0b94e509e93d0abe41825b2aeac8` failed both runs 45871335848 and 45871326805 twice, no runner name/step records; root cause unconfirmed. No release waiver. Prior 30/30 distributed SSE maximum 16 ms; 600-participant API p95 1787 ms, target 300 ms NOT MET. Strict staging benchmark must set TRAINLIVE_ENFORCE_SLA=true. Branch protection, 470 exact UAT, independent VAPT, actual staging and DR remain open. No merge or deployment until all mandatory gates and approval. See [UAT ledger](testing/UAT-CI-EVIDENCE-470.md).
