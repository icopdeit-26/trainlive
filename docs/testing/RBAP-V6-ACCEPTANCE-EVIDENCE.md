# V6.0 evidence snapshot and RBAP pilot acceptance — 2026-12-10

Baseline candidate `9fc2e98061df570919d66329c2b53b76a023efae`, [CI 48446470161](https://github.com/icopdeit-26/trainlive/actions/runs/48446470161), job 148811301466: 48 reported steps successful, including setup/cleanup, no failed/skipped steps. Functional CI success is not production certification. No hosted environment verified. PR #1 has no recorded independent review at snapshot.

## Scope-specific RBAP supplementary cases

IDs below are supplemental pilot IDs; reconcile semantic overlap with the 470-ID master matrix before counting toward the 500 unique enterprise target. PASS means verified assertion in this synthetic baseline only, not staging or follow-up SHA acceptance. No historical ledger statuses are overwritten.

| ID | Assertion | Baseline CI status | Evidence / required gate |
|---|---|---|---|
| RBAP-V6-01 | 20 PRE + 20 POST shape and correct option validation | PASS | Seed validation |
| RBAP-V6-02 | Publish exact v1 and repeat publication | PASS | RBAP PostgreSQL acceptance |
| RBAP-V6-03 | Two independent snapshots of 15 items and 4 worksheets | PASS | RBAP PostgreSQL acceptance |
| RBAP-V6-04 | Reject duplicate batch | PASS | RBAP PostgreSQL acceptance |
| RBAP-V6-05 | Three-day WIB duration and unique join codes | PASS | RBAP PostgreSQL acceptance |
| RBAP-V6-06 | Score 9/20 = 45, 16/20 = 80 | PASS | RBAP PostgreSQL acceptance |
| RBAP-V6-07 | Restricted role cannot see other class items | PASS | RBAP PostgreSQL acceptance |
| RBAP-V6-08 | 60 concurrent joins across 2 RBAP classes | PASS | RBAP full-session API |
| RBAP-V6-09 | Open, close, reveal all 15 activities | PASS | RBAP full-session API |
| RBAP-V6-10 | Withhold correct answers before reveal | PASS | RBAP full-session API |
| RBAP-V6-11 | Reject late response | PASS | RBAP full-session API |
| RBAP-V6-12 | Save worksheet draft, submit and reject duplicate | PASS | RBAP full-session API |
| RBAP-V6-13 | Leaderboard points reconcile | PASS | RBAP full-session API |
| RBAP-V6-14 | Class report means 45/80 and gain 35 pp | PASS | RBAP full-session API |
| RBAP-V6-15 | Normalized gain 0.636 and targets met | PASS | RBAP full-session API |
| RBAP-V6-16 | CSV/XLSX/PDF report endpoints return success | PASS | RBAP full-session API |
| RBAP-V6-17 | Cross-class staff/participant API access denied | PASS | RBAP full-session API |
| RBAP-V6-18 | Mobile join POST succeeds and class page loads | PENDING | Follow-up browser suite |
| RBAP-V6-19 | Mobile rendition of 20-question PRE and POST | PENDING | Follow-up browser suite |
| RBAP-V6-20 | Mobile quiz reveal and workshop debrief | PENDING | Follow-up browser suite |
| RBAP-V6-21 | Mobile four worksheets draft and submit | PENDING | Follow-up browser suite |
| RBAP-V6-22 | Trainer browser sees normalized gain | PENDING | Follow-up browser suite |
| RBAP-V6-23 | RBAP API p95 <=300 ms at 60 seats | FAIL | 487 ms baseline |
| RBAP-V6-24 | RBAP trainer production login and MFA | PENDING | Hosted staging |
| RBAP-V6-25 | Public HTTPS and ready health endpoint | PENDING | Hosted staging |
| RBAP-V6-26 | Trainer assignment to exact pilot class | PENDING | Hosted staging |
| RBAP-V6-27 | Join QR, consent and actual participant access | PENDING | Hosted staging |
| RBAP-V6-28 | Trainer reviews workbook-assisted workshop artifacts | PENDING | Business UAT |
| RBAP-V6-29 | Production backup/restore and rollback | PENDING | Hosted staging |
| RBAP-V6-30 | Business owner signs controlled pilot acceptance | PENDING | Business UAT |

## Performance (baseline, same run)
| Scenario | API p95 ms | Target ms | Strict SLA |
|---|---:|---:|---|
| RBAP 60 / 2 classes | 487 | 300 | FAIL |
| CTC 90 / 3 classes | 564 | 300 | FAIL |
| CTC 600 / 20 classes | 2652 | 300 | FAIL |

600-seat p95: join 6302, worksheet POST 2894, worksheet GET 2714, export 2361, leaderboard 2244, lifecycle 2098, report 1955, heartbeat 1786, items 1479, respond 1395 ms. Join throttle must retain separate committed accounting on rejected attempts. Compare identical load and runner class before attributing improvements. Run strict SLA on representative VPS with `TRAINLIVE_ENFORCE_SLA=true`; no assertion relaxation.

## Enterprise UAT reconciliation
The existing 470-ID ledger lists 31 historical CI_MATCH, 433 RELATED_ONLY and 6 STAGING_REQUIRED. The new run passed relevant gates but each ID requires exact assertion mapping; do not bulk promote 433 rows. The 30 supplementary RBAP cases above do not imply 500 unique accepted cases.

## Pilot release gates
Independent review and protected integration; exact release CI; browser pilot; security assessment; approved scope and performance acceptance; verified VPS/database/HTTPS; tested backup/restore and rollback; actual trainer MFA and class assignment; business acceptance before distribution of join code. LMS remains OFF. Use original PowerPoint and Excel for workbook-assisted pilot; no native conversion claimed.


## Follow-up evidence — PR #3 exact SHA be6aca36 (2026-12-10)

[CI run 48449788157](https://github.com/icopdeit-26/trainlive/actions/runs/48449788157), job 148822741726, completed success, 48/48 recorded steps. RBAP two classes x 30 participants, two actual browser participants per class, completed all activities, worksheet actions and trainer report/export. The following are supplemental synthetic CI evidence, not hosted UAT:

| ID | Follow-up status | Scope |
|---|---|---|
| RBAP-V6-18 | PASS | Join HTTP 200 and authenticated class UI navigation |
| RBAP-V6-19 | PASS | Browser PRE/POST all 20 questions |
| RBAP-V6-20 | PASS | Browser quizzes and workshop debrief |
| RBAP-V6-21 | PASS | Four worksheet draft and submit flows |
| RBAP-V6-22 | PASS | Trainer normalized gain visible |
| RBAP-V6-23 | FAIL | API p95 313 ms vs 300 ms strict SLA |

Cumulative supplemental evidence: 22/30 synthetic assertion PASS, 1 SLA FAIL, 7 hosted/business cases pending; no production status inferred. Baseline table above remains an immutable historical record. CTC 90 seats p95 336 ms and CTC 600 seats p95 1606 ms; SSE 90 subscribers max 38 ms and zero foreign events. Runner variability prevents attributing the entire reduction to code. Follow-up changes to heartbeat and items require fresh exact-SHA CI and representative staging benchmark. Do not promote the original 470 ledger en masse or claim unique target 500 reached until deduplication.


## V6.5 verification — 2026-12-10
Exact PR #6 SHA dace6577dfdb7cf43c971016ed3d101ba2c4f2d4, [CI 48453207204](https://github.com/icopdeit-26/trainlive/actions/runs/48453207204), job 148834396877: 48/48 recorded steps successful. Merged main SHA 2cd648beb23e0e6aaaf86eea24801a01977ba442; its push CI [48454482343](https://github.com/icopdeit-26/trainlive/actions/runs/48454482343) was still running at this checkpoint.

| Scenario | API p95 ms | Target ms | Observed CI outcome |
|---|---:|---:|---|
| RBAP 60 / 2 classes | 294 | 300 | PASS on one run |
| CTC 90 / 3 classes | 270 | 300 | PASS on one run |
| CTC 600 / 20 classes | 1532 | 300 | FAIL |
| SSE 90 subscribers, max broadcast | 43 | 1000 | PASS; zero foreign events |

RBAP-V6-23: one synthetic measurement meets SLA; stability and hosted acceptance remain pending. Prior failures remain in history. Supplementary ledger: 23/30 with a matching successful synthetic assertion at least once, 7 hosted/business acceptance pending; this is NOT a release gate closure. No 500 unique UAT claim.

Additional exact core mapping from this run: UAT-LIVE-047 (25 independent Chromium form submissions, scenario answers, reveal, worksheet and class isolation; not exhaustive every activity); UAT-WS-004 (LK2 generated after four RF responses and scoring reconciled); UAT-WS-020 (worksheet execution across parallel classes and RBAP participant cross-class worksheet request denied). These mappings support CI assertion coverage only; keep historical master UAT statuses and separately validate full scenario scope. UAT-LIVE-046 remains partial because capacity harness alone establishes concurrent join/seat rejection, not full class completion.

Remaining critical endpoints: RBAP join p95 515 ms, items 314 ms, respond 277 ms; CTC 600 join 4749 ms, heartbeat 3896 ms, worksheet GET 1615 ms and POST 1580 ms. Maintain separate committed throttle accounting even if enrollment fails; do not weaken join throttles. Preserve response class-close locking and revalidation. Compare repeated equivalent workloads on representative VPS before changing capacity approval.

Hosted runtime: public health was not verified; no VPS or production DB access in this execution. Preflight, DB backup and migration verification, MFA, class inspection, hosted strict performance, independent security, restore drill and business owner approval remain mandatory.
