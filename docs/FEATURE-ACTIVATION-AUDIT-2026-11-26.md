# TrainLive feature activation audit — Batch 01 (2026-11-26)

Baseline: eb0efa2c2e9358166fe0019d499c0005d4228991. Scope: Interactive Live Training. LMS is explicitly excluded from activation. Code inventory and previous CI evidence do not prove live functionality.

| Area | Code evidence / next release gate |
|---|---|
| 01 Core and database | numbered migrations; apply and verify checksums |
| 02 Authentication | configured local TOTP and optional OIDC; real MFA login/logout UAT |
| 03 RBAC | staff role/capability routes and RLS; negative role tests |
| 04 Tenant and class isolation | PostgreSQL RLS and cross-class tests; verify runtime role |
| 05 Administrator workspace | host admin route; verify authenticated controls |
| 06 Class management | create/lifecycle API; verify create/start/close |
| 07 Participant portal | join/items/respond/heartbeat; browser UAT |
| 08 Facilitator portal | host console, capabilities and actions; browser UAT |
| 09 Interactive training | existing session simulation; full live session acceptance |
| 10 Pre/post/quiz | verify scoring, retries, reveal and timing |
| 11 Poll/chat/leaderboard | verify moderation, anonymity and point isolation |
| 12 Digital worksheet | verify draft/save/submit/lock and isolation |
| 13 Reports/exports | verify CSV/XLSX/PDF and authorized download |
| 14 Class flow | migration 022 and test 14 added to CI coverage; reorder/save/lock browser UAT |
| 15 Branding/theme | existing class-specific controls; visual and negative role UAT |
| 16 Enterprise workspace | role assignment SQL test; readiness procedure checks |
| 17 Realtime | polling remains; measure latency/capacity before deciding transport |
| 18 Follow-up automation | pending design for consent, retention, delivery and opt-out |
| 19 LMS | intentionally default OFF; no activation in this batch |
| 20 Production hardening | verify VPS SHA, TLS, health, backups, MFA, staging load, rollback |

## Release criteria
- Integration CI must pass on the exact candidate SHA. Migration runner must actually apply all files; no artificial baseline for a fresh CI DB.
- Verify class-flow and enterprise workspace permissions and authenticated browser interactions. Use synthetic participants in staging; 25-browser session and 600-user capacity tests.
- Record action/button-level evidence and negative role cases. No unverified feature may be marked production active.
- Hostinger operator must confirm actual deployed commit, backup/restore, migration status, configured MFA and HTTPS/health smoke. Use approved change and rollback plan.
- Keep NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=false. No production secrets or personal data in Git/CI.
- Do not merge or deploy until all applicable gates pass. This batch does not implement WebSockets, notification delivery, or independent LMS.
