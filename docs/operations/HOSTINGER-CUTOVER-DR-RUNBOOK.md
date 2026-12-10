# TrainLive Enterprise — Hostinger KVM VPS Cutover & Disaster Recovery Runbook

**Production Domain:** `https://trainlive.rtiinstitute.id`  
**Git Source:** `icopdeit-26/trainlive` (branch `main` after PR #8 CI green & merge)  
**Target Infrastructure:** Hostinger KVM VPS (Ubuntu 24.04 LTS + Docker Engine + Docker Compose v2 + PostgreSQL 16 + Caddy TLS)  
**LMS Flag Policy:** `NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=false` (kept OFF until separate PH21 LMS release gate)

---

## 1. Pre-Cutover Checklist (Must All Be TRUE Before Touching Production DNS)

- [ ] GitHub Actions `TrainLive integration` workflow is **GREEN** on the exact release commit SHA (60 migrations `001`–`060`, 49 SQL tests `01`–`49`, 14 unit/security suites, `test-backup.sh`, Docker build, Playwright UAT).
- [ ] PR #8 merged cleanly into `main`; release SHA recorded in change ticket.
- [ ] Named Release Owner & Rollback Owner assigned; maintenance window approved.
- [ ] Dedicated Hostinger KVM VPS provisioned (minimum 4 GiB RAM / 2 vCPU for 600-user load; SSH key-only access; firewall allowing only TCP 22 from operator IPs and TCP 80/443 publicly; ports 5432 and 3000 NEVER exposed).
- [ ] Offsite backup storage bucket/remote configured (`s3://...` or `rclone` remote) and an offline **`age` keypair** generated (`age-keygen -o trainlive-backup.key`; private key stored offline in RTI Institute secure vault, public recipient key placed in `hostinger.env`).

---

## 2. First-Time VPS Provisioning (`bootstrap.sh`)

```bash
git clone --branch main https://github.com/icopdeit-26/trainlive.git /opt/trainlive
cd /opt/trainlive
cp deploy/hostinger/hostinger.env.example deploy/hostinger/hostinger.env
chmod 600 deploy/hostinger/hostinger.env

# Generate 3 independent 64-hex secrets (NEVER reuse across variables or share in chat):
openssl rand -hex 32   # -> POSTGRES_PASSWORD
openssl rand -hex 32   # -> TRAINLIVE_APP_DB_PASSWORD
openssl rand -hex 32   # -> TRAINLIVE_JWT_SECRET
```

Configure `deploy/hostinger/hostinger.env`:
- `TRAINLIVE_DOMAIN=trainlive.rtiinstitute.id`
- `TRAINLIVE_EXPECTED_VPS_IPV4=<VPS_PUBLIC_IPV4>`
- `TRAINLIVE_ADMIN_LOCAL_2FA=true`
- `NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=false`
- `TRAINLIVE_BACKUP_ENCRYPTION=age`
- `TRAINLIVE_BACKUP_AGE_RECIPIENT=age1...`
- `TRAINLIVE_BACKUP_OFFSITE_TARGET=s3://...` (or `rclone-remote:bucket/trainlive`)

Execute guarded bootstrap:
```bash
bash deploy/hostinger/preflight.sh
bash deploy/hostinger/bootstrap.sh
```

Provision Super Admin TOTP 2FA:
```bash
docker compose --env-file deploy/hostinger/hostinger.env -f deploy/hostinger/compose.yaml \
  run --rm tools node tools/trainlive/setup-admin-2fa.mjs
```

---

## 3. Automated Encrypted Backup & Timed Restore Drill Evidence (`BL-017`)

Install daily systemd backup timer:
```bash
sudo bash deploy/hostinger/install-backup-timer.sh
systemctl status trainlive-backup.timer
```

Run immediate encrypted backup + offsite sync + isolated restore drill:
```bash
sudo bash deploy/hostinger/backup.sh
ls -la /var/lib/trainlive/backups/

# Copy the offline private key temporarily to a root-only tmpfs path during drill, then shred it:
TRAINLIVE_BACKUP_AGE_IDENTITY=/run/trainlive-drill.key \
  bash deploy/hostinger/restore-drill.sh /var/lib/trainlive/backups/trainlive-<STAMP>.dump.age
shred -u /run/trainlive-drill.key
```

Record the following evidence before GO-LIVE:
| Field | Value to Record |
|---|---|
| Candidate Git SHA | `<40-char SHA>` |
| Backup Filename | `trainlive-<STAMP>.dump.age` |
| SHA-256 Checksum | `<from .sha256 file>` |
| Offsite Sync Verified | `Yes (encrypted .age + .sha256)` |
| Restore Drill Result | `PASS (elapsedSec=<N>)` |
| Observed RTO / RPO | `<N> seconds / 24 hours (daily timer)` |
| Operator Sign-Off & Timestamp (WIB) | `<Name> / <YYYY-MM-DD HH:MM WIB>` |

---

## 4. Controlled DNS Cutover (hPanel/hCDN -> Hostinger KVM VPS)

1. Verify `rtiinstitute.id` root `@` and `www` DNS records remain **untouched**.
2. In Hostinger hPanel -> Domains -> `rtiinstitute.id` -> DNS Records:
   - Remove any hPanel/hCDN `CNAME`/`AAAA` record for subdomain `trainlive`.
   - Set `A` record: **Name:** `trainlive`, **Points to:** `<VPS_PUBLIC_IPV4>`, **TTL:** `300`.
3. Verify DNS propagation and Caddy TLS issuance:
   ```bash
   bash deploy/hostinger/preflight.sh --check-dns
   bash deploy/hostinger/smoke.sh
   ```
4. Confirm public HTTPS checks:
   - `GET https://trainlive.rtiinstitute.id/api/health` -> `HTTP 200 {"service":"trainlive","status":"ready","ready":true}`
   - `GET https://trainlive.rtiinstitute.id/lms` -> `HTTP 404` (LMS default-OFF confirmed)
   - Admin login via `/admin/login` with real TOTP 2FA -> PASS
   - Synthetic class creation, participant join, live activity, attendance approval, Unicode PDF certificate + QR verification, and report export (normal + masked PII) -> PASS.

---

## 5. Upgrades & Rollback Procedure

### Controlled Upgrade (Existing Production DB — NEVER wipe volumes)
```bash
cd /opt/trainlive
sudo bash deploy/hostinger/backup.sh
git fetch origin main && git checkout main && git pull --ff-only origin main
bash deploy/hostinger/upgrade.sh
bash deploy/hostinger/smoke.sh
```

### Emergency Rollback
1. **Application-only regression (no incompatible schema change):**
   ```bash
   git checkout <PREVIOUS_KNOWN_GOOD_SHA>
   docker compose --env-file deploy/hostinger/hostinger.env -f deploy/hostinger/compose.yaml up -d --build app
   bash deploy/hostinger/smoke.sh
   ```
2. **Database recovery from encrypted archive (only with Release Owner + DPO authorization):**
   - Stop `app` container first (`docker compose ... stop app`) to halt writes.
   - Verify `.sha256` checksum of the pre-upgrade encrypted dump.
   - Decrypt archive into `chmod 600` temp file, restore into a fresh staging DB to confirm completeness, then perform controlled swap and re-run `db-setup.mjs verify` + `smoke.sh`.
   - Shred temporary decrypted dump immediately after restore.
