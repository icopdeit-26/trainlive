# RBAP controlled pilot — authorized Hostinger KVM VPS operator
Checkpoint 2026-12-10. Scope: workbook-assisted three-day RBAP–ERM–RED training, up to 30 participants per class unless a different tested scope is approved. No production activation by this document.

## Evidence
PR #3 exact SHA be6aca36f278b801789278d18b867989b1bcbfd6: [run 48449788157](https://github.com/icopdeit-26/trainlive/actions/runs/48449788157), 48 successful reported steps, no skipped/failed steps. RBAP API two classes x30, browser two classes x30 (2 browser users per class), CTC 600 functional, SSE 90 subscribers 38 ms maximum with zero foreign events. API p95 RBAP 313 ms, CTC 90 seats 336 ms, CTC 600 seats 1606 ms; all above strict 300 ms target. Main merge 56d1197bcf99f3ce2a0c437ba0e9751562aaea8e. Validate actual release SHA independently; no SLA waiver implied.

## Before deployment
- Confirm authorized operator, approved exact release SHA, successful full CI, independent review, staging security and accepted pilot performance, privacy approval, backup/restore and rollback owner. Enterprise WebSocket/600-seat gate remains separate only with an approved pilot scope.
- Confirm Hostinger **KVM VPS**, not managed Node hosting, and existing ingress ownership. Do not alter root website DNS. Use the appropriate private env file (0600); never send it through chat.
- Follow README.md and preflight.sh --staging-check for staging; --release-check for production. Run bootstrap only on a new empty volume; upgrade only on existing initialized DB with verified backup. No fixture scripts in production. Verify public health via smoke.sh. LMS remains false.

## Scheduled pilot provisioning (after deployment approval)
From the approved checkout, use an operator terminal with xtrace disabled and private output:
```bash
set +x
umask 077
test "$(git rev-parse HEAD)" = "$APPROVED_RELEASE_SHA" || exit 1
bash deploy/hostinger/preflight.sh --release-check
bash deploy/hostinger/smoke.sh
# Select shared-proxy overlay too if required by the existing VPS.
compose() { docker compose --env-file deploy/hostinger/hostinger.env -f deploy/hostinger/compose.yaml "$@"; }
compose build tools
compose run --rm tools tools/trainlive/seed-rbap.mjs --validate
compose run --rm tools tools/trainlive/seed-rbap.mjs --publish
# Confirm actual three-day start date, batch and capacity before executing.
compose run --rm tools tools/trainlive/seed-rbap.mjs --create-class "$PILOT_START_DATE" "$PILOT_BATCH" 30 > rbap-class.private.json
# Read the class UUID locally, not the join code in shared logs.
compose run --rm tools tools/trainlive/assign-staff.mjs "$CLASS_ID" "$APPROVED_FACILITATOR_EMAIL" facilitator "$APPROVED_FACILITATOR_NAME"
compose run --rm tools tools/trainlive/inspect-rbap-pilot.mjs "$CLASS_ID" "$APPROVED_FACILITATOR_EMAIL"
```
Existing approved MFA staff identity only. For standalone administrator, use documented approved admin enrollment procedure; do not elevate a normal facilitator solely for convenience. The inspect script verifies scheduled empty class, content version, 15 activities, 40 assessment questions, four worksheets, capacity, time window and assignment. It does not authenticate staff, verify runtime SHA, or authorize opening. Do not share private JSON or join code until business owner approves.

## Actual pilot acceptance
1. Verify trainer MFA login/logout and assigned class access, participant consent/privacy notice, mobile join and no cross-class access on staging using synthetic participants.
2. Exercise PRE, one quiz and reveal, workshop worksheet draft/submit/duplicate denial, POST, evaluation, normalized gain, leaderboard, report/export, close. Confirm source Excel and PowerPoint available separately; native workbook and presentation conversion not claimed.
3. Benchmark on representative VPS, record raw aggregate latency and errors, and meet the approved performance gate. For enterprise full release require strict p95 <=300 ms and 600-participant acceptance, independent VAPT, and all other gates.
4. Verify encrypted backup, isolated restore drill, rollback procedure, named facilitator and business owner approval. Only then open scheduled class through authorized host console and distribute the join code/QR through the private training channel.
5. If any mandatory gate fails, keep registration closed; use the original PowerPoint and Excel fallback. No bypass via manual JWT or database status edit.

## Record
Record exact SHA and CI URL, deployment environment, smoke output, class inspection PASS, MFA test, staging UAT results, latency, restore evidence, privacy and business sign-off. Keep secrets and participant information out of evidence.
