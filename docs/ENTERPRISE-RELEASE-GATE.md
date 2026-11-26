# TrainLive enterprise release gate

Status: implementation branch; not a production approval.

## Mandatory evidence
- Exact candidate commit and successful GitHub Actions run (no skipped required tests).
- Migration sequence 001–044 and SQL test sequence 14–34; validate checksums and upgrade from existing schema in a disposable environment.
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
CI runner failures without step logs; confirm account billing/runner status. Full enterprise functional coverage and security hardening remain pending, including formal attendance approval, certificate PDF/QR, configurable rubric/rewards, compliance and retention workflow, telemetry and backup scheduling. No production readiness claim until tested.
