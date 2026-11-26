# TrainLive enterprise release gate

Status: implementation branch; not a production approval.

## Mandatory evidence
- Exact candidate commit and successful GitHub Actions run (no skipped required tests).
- Migration sequence 001–045 and SQL test sequence 14–35; validate checksums and upgrade from existing schema in a disposable environment.
- Typecheck, production build, dependency audit and browser/API integration tests.
- Tenant and class isolation, participant privacy, role enforcement and independent certificate approval.
- Hostinger Compose configuration, private database networking, TLS and staff MFA.
- Verified backup and isolated restore drill. Record elapsed recovery time, recovery point, backup checksum and operator sign-off separately; no RTO/RPO claim without evidence.
- Close unresolved critical/high security findings and obtain business UAT approval.

## Production procedure
1. Confirm the exact candidate SHA, green CI, approved UAT, maintenance window and named rollback owner.
2. Inspect existing deployment via deploy/hostinger/preflight.sh; check disk capacity and secure secret configuration. Do not print credentials.
3. Run backup.sh and validate its artifact using restore-drill.sh on isolated infrastructure. Preserve offsite encrypted backup under approved retention.
4. Verify migration status with db-setup.mjs status. Never baseline an unverified schema.
5. Use bootstrap.sh for new installations or upgrade.sh for an existing deployment only after approval.
6. Verify internal and public HTTPS health, staff MFA, synthetic tenant isolation, participant join, live session and reporting. Do not use real customer data in smoke tests.
7. Stop on failure. Preserve evidence. Do not automatically restore over production: assess data written since backup, compatibility and approved recovery plan. Recover in isolation first.

## Known unresolved items
CI runner failures without step logs; confirm account billing/runner status. Full enterprise functional coverage and security hardening remain pending, including formal attendance approval, certificate PDF/QR, configurable rubric/rewards, compliance and retention workflow, distributed telemetry, offsite backup replication and live scheduler activation. No production readiness claim until tested.

## M20 operations and scheduling
- On a dedicated Hostinger VPS with systemd and Docker, use a root-owned trusted checkout (for example /opt/trainlive), root-owned hostinger.env mode 600, and private root-owned archive directory. The app receives only a read-only mount of the separate status directory.
- After release approval and deployment, run `sudo bash deploy/hostinger/install-backup-timer.sh` from that checkout. It installs and enables a daily 02:00 Asia/Jakarta persistent timer. This is not supported on managed Node.js shared hosting.
- Run `sudo systemctl start trainlive-backup.service` to generate initial evidence, then `sudo systemctl status trainlive-backup.service --no-pager` and `sudo systemctl list-timers trainlive-backup.timer --no-pager`.
- Check the archive checksum and exercise restore-drill.sh using a private backup. Schedule encrypted offsite replication separately. Retention 14 days is a default, not regulatory certification.
- The dashboard at /host/{classId}/system-operations is restricted to assigned platform super admins. Telemetry is per application process, includes failed/rejected transactions and probe transactions, and resets on restart. Backup status is local evidence only; a stale or unknown status requires investigation. There is no browser-triggered backup or restore.
- Disable scheduling using `sudo systemctl disable --now trainlive-backup.timer`; do not delete archives as part of disabling the timer.
- CI exercises synthetic backup success/failure, checksum, lock rejection, telemetry expiry and SQL authorization. Live systemd activation and recovery tests still require VPS access.
