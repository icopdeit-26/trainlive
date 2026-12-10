# TrainLive Enterprise — Architecture, Security, Privacy & RBAC Reference

**Version:** 5.0 (Baseline Audit & Backlog Stabilization — 2026-11-26)  
**Repository:** `serayamg/trainlive` (Branch: `feat/m01-m05-integration`)  
**Production Target:** `https://trainlive.rtiinstitute.id` (Hostinger KVM VPS)  
**Product Owner:** RTI Institute

---

## 1. Enterprise Application Architecture Diagram

```mermaid
flowchart LR
  subgraph Internet["Public Internet (HTTPS / TLS 1.3)"]
    P["Participants (Mobile-First Browser)"]
    F["Facilitators / Co-hosts / Observers"]
    A["Platform Super Admin / Tenant Admin / Auditor"]
    V["Public Certificate Verifier (/verify-certificate)"]
  end

  subgraph Edge["Hostinger KVM VPS — Edge Network (Docker: edge)"]
    Caddy["Caddy 2 Reverse Proxy\n(TLS, HSTS, HTTP->HTTPS, X-Forwarded-For)"]
  end

  subgraph AppTier["Hostinger KVM VPS — Application Tier (edge + private_db)"]
    Next["Next.js 15.5.29 App Router (Node 22, non-root)\n- SSR Pages & API Routes\n- Zod Input Validation\n- Origin/Fetch-Metadata CSRF Guard\n- JWT Session & TOTP 2FA / Optional OIDC\n- PDF-lib + Fontkit + DejaVu Unicode + QR Engine"]
  end

  subgraph DataTier["Hostinger KVM VPS — Private Database Network (Docker: private_db, internal: true)"]
    PG[("PostgreSQL 16\n- Role: trainlive_web (NOBYPASSRLS)\n- Row Level Security (RLS)\n- SECURITY DEFINER RPCs (search_path=trainlive,pg_temp)\n- 57 Versioned Migrations + SHA-256 Checksum\n- Advisory Migration Lock")]
  end

  subgraph Ops["Hostinger VPS Host Operations (Root-Owned)"]
    Backup["systemd Daily Backup Timer (02:00 WIB)\nbackup.sh -> Encrypted Offsite Sync\nrestore-drill.sh (Isolated Validation)"]
    OpsStatus["Sanitized Read-Only Status Mount\n/run/trainlive-ops:ro"]
  end

  P --> Caddy
  F --> Caddy
  A --> Caddy
  V --> Caddy
  Caddy --> Next
  Next -->|"SET LOCAL ROLE trainlive_app\nSET LOCAL trainlive.class_id / staff_id / participant_id"| PG
  OpsStatus -.->|"Read-Only Telemetry"| Next
  Backup -->|"pg_dump --format=custom"| PG
  Backup --> OpsStatus
```

---

## 2. High-Level Database Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
  ORGANIZATION ||--o{ PROGRAM : owns
  ORGANIZATION ||--o{ ORG_UNIT : defines
  ORGANIZATION ||--o{ EMPLOYEE : employs
  ORGANIZATION ||--o{ TENANT_ROLE_ASSIGNMENT : scopes
  ORGANIZATION ||--o{ PRIVACY_RETENTION_VERSION : governs
  ORGANIZATION ||--o{ PRIVACY_SUBJECT_REQUEST : tracks
  PROGRAM ||--o{ CONTENT_VERSION : versions
  PROGRAM ||--o{ CLASS_SESSION : schedules
  CONTENT_VERSION ||--o{ CLASS_SESSION : snapshot
  CLASS_SESSION ||--o{ CLASS_ITEM : contains
  CLASS_SESSION ||--o{ CLASS_WORKSHEET : contains
  CLASS_SESSION ||--o{ CLASS_STAFF : assigns
  CLASS_SESSION ||--o{ PARTICIPANT : enrolls
  STAFF_USER ||--o{ CLASS_STAFF : serves
  STAFF_USER ||--o{ TENANT_ROLE_ASSIGNMENT : holds
  PARTICIPANT ||--o{ RESPONSE : submits
  PARTICIPANT ||--o{ WORKSHEET_SUBMISSION : submits
  PARTICIPANT ||--o| ATTENDANCE_APPROVAL : verified_by
  PARTICIPANT ||--o| COMPLETION_CERTIFICATE : earns
  COMPLETION_CERTIFICATE ||--o{ CERTIFICATE_CLAIM_TOKEN : recovers_via
  CLASS_SESSION ||--o{ AUDIT_LOG : records
```

### Core Database Dictionary Summary (Migrations `001`–`057`)

| Migration Range | Domain | Key Tables / Procedures | Security Controls |
|---|---|---|---|
| `001`–`005` | Core Live Classroom | `organization`, `program`, `content_version`, `class_session`, `class_item`, `participant`, `response`, `class_worksheet`, `worksheet_submission`, `audit_log` | RLS on all tenant/class tables; `trainlive_app` least privilege; `SECURITY DEFINER` with `SET search_path=trainlive,pg_temp` |
| `006`, `009` | Join Throttling | `join_throttle`, `allow_join_attempt(text,text)` | Secret-keyed HMAC IP shards (16 shards for shared NAT) + per-code cap; no plaintext IP stored |
| `007`, `013`, `019` | Staff Auth & MFA | `staff_user`, `admin_local_credential`, `lookup_super_admin_2fa`, `enroll_admin_totp`, `complete_admin_2fa_login` | Scrypt passwords, AES-256-GCM encrypted TOTP secrets, replay-protected step tracking, lockout after failed attempts |
| `008`, `010`–`012`, `014`, `015`, `018`, `022` | Class Lifecycle, Branding & Flow | `production_preflight`, `admin_create_class`, `manage_class`, `lock_live_class_for_response`, `public_class_branding`, `class_flow_config`, `save_class_flow` | Atomic closure stops late answers; immutable published content snapshots |
| `016`, `017`, `034` | LMS Domain (Default OFF) | `lms_course`, `lms_module`, `lms_enrollment`, `lms_progress`, `enterprise_learning_overview` | Separate domain boundary + `NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=false` hard `404` gate |
| `020`–`021`, `023`–`030` | M01–M05 Enterprise Core & Granular RBAC | `enterprise_role`, `enterprise_permission`, `enterprise_role_permission`, `organization_unit`, `employee_directory`, `has_enterprise_permission` | Database-enforced permission matrix + tenant scoping |
| `031`–`045`, `046`–`048` | M06–M20 Enterprise Modules | `training_program`, `training_calendar`, `tna_competency`, `worksheet_review`, `completion_certificate`, `survey_scale_analytics`, `enterprise_reporting`, `enterprise_governance`, `authorize_system_operations` | Maker-checker, small-sample suppression (`n<5`), super-admin ops isolation |
| `049`–`051`, `056` | M14 Attendance & M16 Certificates | `attendance_approval`, `certificate_document`, `verify_certificate`, `own_certificates`, `certificate_claim_token`, `issue_certificate_claim_token`, `redeem_certificate_claim_token` | Formal attendance trigger gate on certificates; status-only public verification; SHA-256 single-use recovery tokens; 15-min `certificate_only` JWT scope |
| `052`–`055`, `057` | M19 Data Privacy & Governance | `privacy_retention_policy`, `privacy_retention_version`, `privacy_subject_request`, `privacy_retention_register_query`, `privacy_subject_request_register_query` | Maker-checker retention approval; zero automatic deletion; bounded global server-side search/filter/sort; manual-only DSR fulfillment |

---

## 3. Enterprise RBAC Matrix (Database-Enforced)

Authorization is enforced in **PostgreSQL (`has_enterprise_permission`, `staff_scope`, `can_create_class`, `own_scope`, RLS)** and **server-side API guards (`guardClass`)**, never merely hidden in UI.

| Role | Scope | Live Class Control | Class Creation / Lifecycle | Attendance & Cert Approval (Checker) | Enterprise M01–M08 / M18 Read | Retention / DSR Approval | System Operations (M20) |
|---|---|---|---|---|---|---|---|
| `platform_super_admin` | Platform / Tenant | Full (when assigned) | Yes | Yes (independent from maker) | Full | Yes (independent from maker) | **Yes (Restricted)** |
| `tenant_admin` | Tenant | Class-assigned | Scoped | Scoped (independent) | Full tenant | Yes (independent from maker) | No |
| `hrd` / `corp_univ_admin` | Tenant | Read / Assigned | No | No | M01, M03, M04, M06–M08, M18 | No | No |
| `training_program_admin` | Program / Tenant | Assigned | No | No | M06, M07, M10 | No | No |
| `facilitator` | Class | Full live session | Start/Close assigned | Maker (submit/request) | Class-scoped | No | No |
| `cohost` | Class | Assisted live | No | Maker (submit/request) | Class-scoped | No | No |
| `observer` | Class | Read-only | No | No | Class report only | No | No |
| `executive` | Tenant | No | No | No | M01, M18 aggregate | No | No |
| `auditor` | Tenant | Read-only audit | No | No | M19 Governance & Privacy Read | Read-only | No |
| `participant` | Own records in class | Respond / Worksheet | No | No | Own certificates only | No | No |

---

## 4. Feature Activation Matrix

| Feature / Domain | Default State | Feature Flag / Control | Release Scope |
|---|---|---|---|
| Interactive Live Training (M11, M12, M13, M15) | **Enabled** | Core runtime | Release 1 (Flagship) |
| Standalone Admin Email + Password + TOTP 2FA | **Configurable (`true` on Hostinger)** | `TRAINLIVE_ADMIN_LOCAL_2FA` (server-side fail-closed `404` when `!== 'true'`) | Release 1 (Hostinger) |
| External OIDC SSO + MFA | **Optional** | `TRAINLIVE_OIDC_ISSUER`, `TRAINLIVE_OIDC_CLIENT_ID`, `TRAINLIVE_OIDC_ALLOWED_EMAIL_DOMAINS` | Release 1 (Optional) |
| Formal Attendance Approval & Certificate PDF/QR/Recovery (M14, M16) | **Enabled** | Trigger-enforced formal attendance + maker-checker + embedded DejaVu Unicode TTF | Release 1 |
| Privacy Inventory, Retention Approval Register & DSR Register (M19) | **Enabled (Non-Destructive)** | `enforcement: 'disabled'`, `fulfillment: 'manual_only'` | Release 1 |
| Automatic Data Deletion / Retention Enforcement | **HARD OFF** | No deletion job exists; blocked until Legal Hold + backup + legal sign-off | Future Release |
| Learning Management System (M09) | **HARD OFF** | `NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=false` (returns `404` on all routes/APIs) | Separate PH21 Gate |

---

## 5. Security Control Matrix (OWASP Baseline)

References verified against **OWASP Top 10:2021**, **OWASP ASVS v4.0.3**, and **OWASP API Security Top 10:2023**.

| Threat / Category | OWASP Mapping | Implemented TrainLive Control | Verification Method |
|---|---|---|---|
| Broken Access Control / BOLA / Cross-Tenant Leak | Top 10 A01 / API1:2023 / ASVS V4 | PostgreSQL RLS (`002_rls.sql`), `NOBYPASSRLS` runtime role `trainlive_web`, session-bound `trainlive.class_id`/`staff_id`/`participant_id`, `guardClass`, `has_enterprise_permission` | SQL tests `01`, `04`, `07`–`46`; cross-class REST & browser UAT |
| Broken Authentication / Session Hijacking | Top 10 A07 / API2:2023 / ASVS V2, V3 | HS256 JWT with issuer/audience/expiry (`8h` staff, `72h` participant, `15m` `certificate_only`), `HttpOnly`/`SameSite=Lax`/`Secure` cookies, Scrypt + RFC 6238 TOTP replay protection + lockout, manual bearer JWT rejected in production | `admin-2fa.mjs`, `oidc-issuer.mjs`, `oidc-google.mjs`, `certificate-pdf.mjs`, CI Hostinger guard |
| CSRF | ASVS V4.2.2 | `requireSameOrigin(req)` validates `Sec-Fetch-Site` and pinned `Origin` on all state-changing endpoints | CI cross-site POST `403` check |
| SQL Injection | Top 10 A03 / ASVS V5.3 | 100% parameterized `pg` queries (`$1`, `$2`), `SECURITY DEFINER` functions with `SET search_path=trainlive,pg_temp`, safe `strpos` search (no `LIKE` wildcard/dynamic SQL) | Code audit + SQL test `46` |
| Security Headers / Clickjacking / XSS | Top 10 A05 / ASVS V14.4 | `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin` | `next.config.mjs`, `smoke.sh`, CI header check |
| Rate Limiting / Brute Force | API4:2023 / ASVS V2.2 | Distributed DB-backed HMAC-sharded join & certificate recovery throttling (`allow_join_attempt`); admin 2FA account lockout | SQL tests `03`, `06`; recovery route throttle |
| Answer Leakage / Business Logic Abuse | API6:2023 / ASVS V11 | Server-side state machine (`idle -> open -> closed -> revealed`); correct answers never returned before reveal; atomic class close stops late answers; maker-checker (`CHECK(decided_by IS DISTINCT FROM requested_by)`) | SQL tests `01`, `31`, `37`, `40`, `42`, `43`; CI lifecycle test |
| Sensitive Data Exposure | Top 10 A02 / API3:2023 | Public `/verify-certificate` returns status/dates only (zero PII, zero scores); `privateError()` emits bounded SQLSTATE only; `/api/health` exposes no DB strings or errors; recovery tokens stored as SHA-256 hash only | SQL tests `39`, `45`; `verify-certificate` audit |
| Dependency & Build Integrity | Top 10 A06 / A08 | Committed `package-lock.json`, `npm ci` in Dockerfile & CI, `next@15.5.29` patched, `npm audit --omit=dev --audit-level=critical` gate | CI audit step; `BL-006`, `BL-007` |

---

## 6. Privacy Control Matrix (UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi — UU PDP)

> **Compliance Notice:** Application controls support organizational compliance with UU No. 27 Tahun 2022 (UU PDP) and relevant OJK/financial-sector governance expectations, but **technical features alone do not constitute legal certification or full regulatory compliance**. Organizational DPO appointment, legal basis documentation, DPIA, processor agreements, and offline procedures remain mandatory.

| UU PDP Obligation | Reference | Implemented Application Control | Status / Remaining Gap |
|---|---|---|---|
| Data Minimization & Purpose Limitation | Pasal 16 ayat (2) | Participant join collects minimal fields (`displayName`, `unit`, optional `email`, explicit consent); public verification exposes zero PII; small-sample evaluation suppression (`n<5`) | Active; review export masking in M18 |
| Data Processing & Inventory Visibility | Pasal 31 | Tenant-scoped aggregate Personal Data Inventory (`052`, `/privacy`) covering 7 data categories | Active (aggregate); full platform backup/log inventory documented operationally |
| Retention Period Governance | Pasal 16 ayat (2) huruf e, Pasal 44 | Versioned retention policy proposals with independent maker-checker approval, global search/filter/sort, version comparison (`053`, `055`, `057`); automatic deletion strictly **DISABLED** | Active (non-destructive); Legal Hold required before any enforcement |
| Data Subject Rights (Access, Correction, Erasure, Restriction, Withdrawal, Portability, Objection) | Pasal 5–13 | Tenant-scoped Data Subject Request register (`054`, `055`, `057`) with intake, identity verification reference, independent approval/rejection, manual-only fulfillment, SLA due-date & overdue monitoring | Active (manual fulfillment); no automated destructive export/delete |
| Security of Personal Data & Access Control | Pasal 35, Pasal 39 | PostgreSQL RLS, tenant isolation, MFA/TOTP, HTTPS/TLS, encrypted TOTP secrets, audit trail (`audit_log`), private internal DB network | Active in code; requires Hostinger VPS deployment verification |
| Privacy Notice Versioning, Consent Register, Legal Hold & Breach Notification (3x24 hours) | Pasal 20, Pasal 30, Pasal 46 | Operational runbook exists; dedicated in-app Legal Hold, Notice Versioning, Consent Register & Incident Register tracked in `BL-011` | Planned (Batch 02) |

---

## 7. Certificate Font Licensing Compliance

- **Default Bundled Font Package:** `dejavu-fonts-ttf@2.37.3` (`DejaVuSans.ttf`, `DejaVuSans-Bold.ttf`).
- **License:** Bitstream Vera Fonts Copyright (2003, Bitstream Inc.) + Arev Fonts Copyright (2006, Tavmjong Bah) + DejaVu changes in public domain — permissive open-source license allowing free commercial redistribution and PDF embedding/subsetting as part of TrainLive Enterprise (full license text retained in `apps/trainlive/node_modules/dejavu-fonts-ttf/LICENSE`).
- **Custom Enterprise Fonts:** Operators may override via `TRAINLIVE_CERTIFICATE_FONT_PATH` and `TRAINLIVE_CERTIFICATE_FONT_BOLD_PATH` on Hostinger VPS only with properly licensed TTF/OTF fonts owned by RTI Institute or the respective tenant.
- **Character Coverage Enforcement:** `renderCertificatePdf()` checks every Unicode code point of participant name and training title against the embedded font's `getCharacterSet()` and fails closed (`HTTP 422`) rather than silently dropping or corrupting legal names.
