# TrainLive on Hostinger VPS — trainlive.rtiinstitute.id

Status: **deployment package ready for an authorized Hostinger VPS operator**, NOT an active installation. No Hostinger
server, hPanel account, DNS zone, or production secrets have been accessed by this change.

## Supported hosting options

- **Recommended: Hostinger KVM VPS** (Ubuntu 24.04 + Docker/Compose template).
  Runs Next.js 15, PostgreSQL 16, Caddy automatic HTTPS, and maintenance tooling.
- Hostinger Business/Cloud managed Node.js supports Next.js apps, but this Docker
  bundle does **not** target managed web hosting. It would require an independently
  managed PostgreSQL 16 database, different process/secret configuration, and
  a separate evaluation of realtime requirements.
- Ordinary static/PHP hosting cannot run the TrainLive full-stack app as-is.

This pack does not claim that subsecond WebSocket broadcast is implemented:
the current application uses polling. Implement and test a class-scoped WebSocket service on the same Hostinger VPS before claiming realtime readiness.

## Prerequisites

1. Own/control `rtiinstitute.id` DNS; add an A record: host `trainlive` -> **VPS public IPv4**.
   Do not change the main website's root A record.
2. A Hostinger VPS with Docker Engine and `docker compose` installed.
   If Hostinger already runs another website on TCP 80/443 on the **same VPS**,
   integrate this application's reverse-proxy route into the existing ingress
   rather than running a second public Caddy instance.
3. Open inbound TCP 80 and TCP 443 for Caddy/ACME; allow UDP 443 only if using HTTP/3.
   Restrict SSH to operator IPs, use SSH keys, and do NOT expose PostgreSQL 5432 or
   Next.js 3000 to the public internet.
4. A production-approved PostgreSQL hosting location, DPA/privacy assessment and
   retention policy for participant names, answers, attendance and scores.
5. For standalone admin use local password + TOTP 2FA. For optional external staff SSO, use a company OIDC identity provider configured for verified email and enforced MFA.
   Register **HTTPS callback** `https://trainlive.rtiinstitute.id/api/auth/staff/callback`.
   Record issuer URL, client ID, optional client secret, and approved staff email domains.
   The provider's verified ID token must include `amr` factors that prove MFA,
   or an approved `acr` listed in `TRAINLIVE_OIDC_MFA_ACR`.
6. Keep a tested **nonproduction** environment for migrations and 25-user browser UAT.
   Never point this Compose stack to an existing data-bearing database or run fixture
   scripts on production.

## Architecture and minimum operator baseline

Use a **Hostinger KVM VPS with Docker and the Compose plugin** (Ubuntu 24.04
recommended). Do **not** use the Hostinger Docker/OS template to reinstall an
existing server without confirming the backup and destruction implications.
[Hostinger Docker VPS guidance](https://www.hostinger.com/support/8306612-how-to-use-the-docker-vps-template-at-hostinger/).

The Compose graph has a **private internal-only database network** between
PostgreSQL, Next.js and the maintenance tool, plus a separate ingress/egress
network for Next.js and Caddy. Only Caddy publishes 80/443; PostgreSQL 5432
and Next.js 3000 must never be public. Logs rotate (10 MiB × 3 per
long-running container). At least 4 GiB RAM is advisable before running a
600-participant capacity exercise; real sizing depends on observed demand.

If the VPS already hosts `rtiinstitute.id` or another app on ports 80/443,
integrate the routing into the **existing** reverse proxy instead of
starting a second Caddy on the same ports. Keep the main website and its
DNS A record unchanged; add a dedicated `trainlive` record.

### Subdomain setup for `trainlive.rtiinstitute.id`

1. **Hostinger hPanel -> Domains -> `rtiinstitute.id` -> DNS / Nameservers -> DNS Records:**
   - Add an `A` record: **Name:** `trainlive`, **Points to:** `<VPS public IPv4>`, **TTL:** `300` (or default).
   - **Do NOT modify** existing `@` or `www` records belonging to the main `rtiinstitute.id` website, and remove any conflicting `CNAME`/`AAAA` record named `trainlive`.
   - TrainLive sets host-only cookies (no `Domain=.rtiinstitute.id` wildcard; OIDC flow uses `__Host-`) and does not emit `includeSubDomains` on HSTS, so sessions remain strictly isolated from `rtiinstitute.id`.
2. **If `trainlive.rtiinstitute.id` runs on a dedicated KVM VPS:** use the standard `compose.yaml` (Caddy automatically obtains Let's Encrypt TLS on ports 80/443).
3. **If `rtiinstitute.id` already owns ports 80/443 on the SAME VPS (existing Nginx/Caddy):**
   Start `db` and `app` using `compose.shared-proxy.yaml` (binds Next.js strictly to `127.0.0.1:3000` and disables the bundled Caddy):
   ```bash
   docker compose --env-file deploy/hostinger/hostinger.env \
     -f deploy/hostinger/compose.yaml \
     -f deploy/hostinger/compose.shared-proxy.yaml \
     up -d --build db app
   ```
   Then configure your existing HTTPS virtual host for `trainlive.rtiinstitute.id` to proxy to `http://127.0.0.1:3000` with verified headers (`Host`, `X-Forwarded-Host`, `X-Forwarded-Proto https`, `X-Forwarded-For $remote_addr`, `X-Real-IP $remote_addr`) and `client_max_body_size 2m;`.

## 1. Clone and provision secrets

```bash
git clone https://github.com/icopdeit-26/trainlive.git
cd trainlive
cp deploy/hostinger/hostinger.env.example deploy/hostinger/hostinger.env
chmod 600 deploy/hostinger/hostinger.env
openssl rand -hex 32  # run 3 times: owner DB, app DB, JWT secret
nano deploy/hostinger/hostinger.env
```

Fill `POSTGRES_PASSWORD`, `TRAINLIVE_APP_DB_PASSWORD` with **different**
64-character lowercase hex values and `TRAINLIVE_JWT_SECRET` with a new
high-entropy secret (hex 64 characters recommended). This format makes the DB
password safe inside the PostgreSQL connection URL. Set `TRAINLIVE_DOMAIN`
and real OIDC values; reject the sample `example.org`/REPLACE placeholders.

Never send passwords, JWT secret, OIDC client secrets or the `hostinger.env`
file through chat, GitHub, screenshots, CI logs, or public support tickets.

## 2. Preflight Compose and first-time bootstrap

Run this only against a **new empty** persistent database volume:

```bash
bash deploy/hostinger/preflight.sh
# After setting the DNS record, verify it resolves to your approved VPS:
# bash deploy/hostinger/preflight.sh --check-dns
bash deploy/hostinger/bootstrap.sh
```

The guarded bootstrap:

1. Confirms secrets/SSO inputs and brings up private PostgreSQL.
2. Refuses to reapply migrations if the schema already exists, protecting data.
3. Applies all numbered SQL migrations (`db/migrations/001_*.sql` through latest) via `tools/trainlive/db-setup.mjs migrate`, recording SHA-256 checksums in `trainlive_meta.schema_migration`.
   (tracked safely for future upgrades via `deploy/hostinger/upgrade.sh`).
4. Provisions a separate `trainlive_web` LOGIN role that can switch only into
   `trainlive_app` for restricted Row-Level Security access.
5. Validates and seeds all immutable TrainLive content versions (`v1`, `v2`, ...) and verifies the restricted runtime login (`db-setup.mjs verify`).
6. Builds/starts Next.js and Caddy. Caddy obtains TLS certificates after DNS
   points to the VPS and HTTP/HTTPS ingress is reachable.

The runtime container **does not receive** `DATABASE_URL_ADMIN`. Only the
one-off maintenance container can use owner credentials. Database volumes are
never published on host ports. A container build succeeding is **not** go-live.

## 3. Check runtime and prepare a real class

```bash
# Check status without printing the resolved Compose config (which contains secrets).
docker compose --env-file deploy/hostinger/hostinger.env \
  -f deploy/hostinger/compose.yaml ps
curl -i https://trainlive.rtiinstitute.id/api/health
bash deploy/hostinger/smoke.sh
```

Go-live requires HTTP **200** and `{"service":"trainlive","status":"ready","ready":true}`.
Any HTTP **503** is a blocker, even if the registration page returns HTTP 200.

Create a scheduled class in the Asia/Makassar (WITA) timezone (use a future date):

```bash
docker compose --env-file deploy/hostinger/hostinger.env \
  -f deploy/hostinger/compose.yaml run --rm tools \
  tools/trainlive/create-class.mjs 2026-11-10 BATCH-01
```

It prints `class_id` and **a new random join_code**. Treat the code as a
class access credential; distribute it only within its scheduled registration
window. Never treat UI placeholder `ABC234` as a real code.

Assign an approved OIDC-backed facilitator, without creating insecure JWTs:

```bash
docker compose --env-file deploy/hostinger/hostinger.env \
  -f deploy/hostinger/compose.yaml run --rm tools \
  tools/trainlive/assign-staff.mjs CLASS_UUID trainer@approved-domain.id facilitator "Training Host"
```

The email domain must match `TRAINLIVE_OIDC_ALLOWED_EMAIL_DOMAINS`. The staff
member opens `https://trainlive.rtiinstitute.id/host/CLASS_UUID` and signs in with
the trusted identity provider and MFA; the class must first be activated through
authorized lifecycle controls. **Do not use**
`tools/trainlive/provision-facilitator.mjs` for production: that staging-only
tool prints a bearer token.

For an authorized master admin, a trusted operator promotes the assigned facilitator and sets a strong password for Standalone Email + Password + TOTP 2FA (migration `019_admin_local_2fa.sql`):

```bash
docker compose --env-file deploy/hostinger/hostinger.env \
  -f deploy/hostinger/compose.yaml run --rm tools \
  tools/trainlive/promote-admin.mjs CLASS_UUID admin@rtiinstitute.id APPROVE-TRAINLIVE-SUPER-ADMIN

set +x
read -rsp "Approved admin password: " admin_password; printf "\n"
printf "%s\n" "$admin_password" | docker compose --env-file deploy/hostinger/hostinger.env \
  -f deploy/hostinger/compose.yaml run --rm -T tools \
  tools/trainlive/setup-admin-2fa.mjs CLASS_UUID admin@rtiinstitute.id --password-stdin
unset admin_password
```

On the first sign-in at `https://trainlive.rtiinstitute.id/admin/login`, TrainLive displays a TOTP QR code to enroll Google Authenticator / Authy / Microsoft Authenticator. All subsequent logins require email, password and a live 6-digit 2FA code.

*(Optional: for external OIDC SSO + MFA, configure `TRAINLIVE_OIDC_*` in `hostinger.env`.)*



## Login Administrator (satu URL tanpa mengetahui ID kelas)

Buka `https://trainlive.rtiinstitute.id/admin/login` setelah domain dan aplikasi
siap. Gunakan akun staf yang sudah dipromosikan menjadi Super Admin dengan
SSO/MFA; peserta menggunakan halaman utama. Migration 013 menambahkan resolver
admin terbatas, bukan user atau password default. Operator perlu menjalankan
`tools/trainlive/assign-staff.mjs` dan `tools/trainlive/promote-admin.mjs`
terhadap kelas sumber, menggunakan database owner di lingkungan aman. Callback
OIDC yang perlu didaftarkan tetap `https://trainlive.rtiinstitute.id/api/auth/staff/callback`.

## 4. Mandatory release tests

- Public HTTPS certificate valid; HTTP redirects; no public access to 3000/5432.
- `/api/health` 200/ready:true and actual DB connection with non-owner role.
- Staff SSO: verified email + MFA + assigned class, unauthorized and wrong-class denied.
- 25 mobile participants join in the permitted registration window and work
  end-to-end: pre/post tests, polls, 11 scenarios, 5 worksheets, chat,
  leaderboard, and CSV/XLSX/PDF exports.
- Separate simultaneous classes must never see each other's participants or scores.
- Confirm rate limiting behind Caddy: untrusted `X-Vercel-Forwarded-For` cannot
  override the real client IP on Hostinger.
- Backup, offsite encrypted copy, successful restore in a disposable environment.
- Load-test in staging against representative class counts. Do not claim 600
  concurrent production users without capacity evidence and monitoring.
- Complete OJK/PDP data residency review and participant privacy documentation.

## 5. Operations, upgrades, backups and rollback

### Hostinger KVM VPS hardening baseline (Ubuntu 24.04)

```bash
# 1. Firewall: allow SSH, HTTP (ACME redirect) and HTTPS only.
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable

# 2. Optional 2 GiB swapfile (recommended on 2-4 GiB KVM plans):
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# 3. Schedule daily verified backups (02:00 UTC / 10:00 WITA):
(crontab -l 2>/dev/null; echo "0 2 * * * /bin/bash $PWD/deploy/hostinger/backup.sh >> $HOME/trainlive-backups/backup.log 2>&1") | crontab -
```

### Safe production upgrades (existing database)

Never re-run `bootstrap.sh` on an existing database. Use `upgrade.sh` (creates a verified pre-upgrade backup, checks migration SHA-256 checksums, applies pending migrations, syncs seeds, rebuilds containers and runs `smoke.sh`):

```bash
git fetch origin
git checkout main
git pull --ff-only origin main
bash deploy/hostinger/upgrade.sh
```

### Manual backup, restore drill and logs

```bash
bash deploy/hostinger/backup.sh
# Replace with the path printed by backup.sh; never put real dumps in Git.
bash deploy/hostinger/restore-drill.sh /secure/path/trainlive-YYYYmmddTHHMMSSZ.dump
docker compose --env-file deploy/hostinger/hostinger.env \
  -f deploy/hostinger/compose.yaml logs --tail=100 app
```

The restore drill starts a **temporary isolated PostgreSQL 16 container with
no published port or network access**, verifies restored schema and training
content, and removes the container. It does not touch or overwrite production.
It does not replace a documented RPO/RTO, point-in-time recovery exercise,
or **encrypted offsite** backups.

Keep backup copies encrypted **outside the same VPS** and test point-in-time
recovery/restore. Preserve the last known-good application image and verified
database restore point before upgrades. For updates, pin a reviewed Git commit,
run CI, build the image, and promote only after staging smoke tests. **Never**
run initial `bootstrap.sh` against an existing production database or delete
`trainlive_data` with `docker compose down -v`.

For additional requirements, see `docs/PRODUCTION-READINESS.md`,
`docs/RUNBOOK.md`, and the existing integration workflow.

## Hostinger release checklist (printable)

- [ ] VPS operator can run `docker compose version` and Docker daemon.
- [ ] Private `hostinger.env` mode 600, independent strong secrets, verified
  OIDC HTTPS issuer/client/domains (no placeholder credentials).
- [ ] DNS `trainlive.rtiinstitute.id` matches the VPS public IPv4. No conflicting
  public reverse proxy on TCP 80/443.
- [ ] `preflight.sh --check-dns` and first-time `bootstrap.sh` succeed on an
  **empty** production volume; no database migration is replayed blindly.
- [ ] `smoke.sh` passes HTTPS, security headers and health `ready:true`.
- [ ] One valid MFA staff login and one unauthorized staff login are manually
  verified; no copied production bearer JWTs.
- [ ] A controlled classroom with 25 participants passes end-to-end exercises,
  worksheet submissions, scoring and PDF/XLSX/CSV exports.
- [ ] A private backup is created, restored in a disposable environment, then
  encrypted/offloaded to an approved offsite location. Restore objective tested.
- [ ] UAT, data-processing approval, monitoring, incident response, recovery
  owner and explicit go-live sign-off are recorded.

Passing CI, building images or getting HTTP 200 from a landing page is not a
substitute for these operating checks. Real-time WebSocket delivery and
automated H+1/H+7/H+30/H+60 follow-up are separate P1/P2 deliverables.

## Hosting-provider boundaries

This change cannot change DNS, buy a VPS, read Hostinger secrets, provision
an enterprise identity provider, or certify the application as live. The operator
must perform those steps in the Hostinger/DNS/IdP accounts and supply test evidence.

### Shared proxy operator mode
Set `TRAINLIVE_HOSTINGER_PROXY_MODE=shared` in the private environment file before preflight, bootstrap or upgrade. The scripts use the loopback-only override and do not start bundled Caddy. Before switching an existing installation, the operator must separately stop any existing bundled proxy and confirm the trusted HTTPS ingress overwrites forwarding headers. No automatic proxy cutover is performed.
