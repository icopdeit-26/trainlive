#!/usr/bin/env bash
# First-time, trusted-operator provisioning on an EMPTY Hostinger VPS database.
# Does not wipe an existing database, print passwords or issue staff tokens.
set -euo pipefail
set +x
umask 077
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/../.." && pwd)"
env_file="${TRAINLIVE_HOSTINGER_ENV:-$script_dir/hostinger.env}"
compose_file="$script_dir/compose.yaml"
cd "$repo_root"

if [[ ! -f "$env_file" ]]; then
  echo "Missing $env_file; copy hostinger.env.example and set real values." >&2
  exit 1
fi
chmod 600 "$env_file"
# Operator environment/Compose validation must PASS before writing any data.
# Require explicit environment selection; production cannot accidentally use staging checks.
release_domain="$(sed -n 's/^TRAINLIVE_DOMAIN=//p' "$env_file" | tail -n 1 | tr -d '\r')"
case "$release_domain" in
 staging-trainlive.rtiinstitute.id) bash "$script_dir/preflight.sh" --staging-check ;;
 trainlive.rtiinstitute.id) bash "$script_dir/preflight.sh" --release-check ;;
 *) echo "NO-GO: unapproved TrainLive release hostname" >&2; exit 1 ;;
esac
read_var() { sed -n "s/^$1=//p" "$env_file" | tail -n 1 | tr -d '\r'; }
db_owner_pass="$(read_var POSTGRES_PASSWORD)"
db_app_pass="$(read_var TRAINLIVE_APP_DB_PASSWORD)"
jwt_secret="$(read_var TRAINLIVE_JWT_SECRET)"
local_2fa="$(read_var TRAINLIVE_ADMIN_LOCAL_2FA)"
issuer="$(read_var TRAINLIVE_OIDC_ISSUER)"
client_id="$(read_var TRAINLIVE_OIDC_CLIENT_ID)"
domains="$(read_var TRAINLIVE_OIDC_ALLOWED_EMAIL_DOMAINS)"
domain="$(read_var TRAINLIVE_DOMAIN)"
if [[ ! "$db_owner_pass" =~ ^[0-9a-f]{64}$ ||
      ! "$db_app_pass" =~ ^[0-9a-f]{64}$ ||
      "$db_owner_pass" == "$db_app_pass" ]]; then
  echo "Use two DIFFERENT 64-character lowercase hex DB passwords (openssl rand -hex 32)." >&2
  exit 1
fi
if [[ "${#jwt_secret}" -lt 32 || "$jwt_secret" == *REPLACE* ]]; then
  echo "Set a real 64-hex JWT signing secret first." >&2
  exit 1
fi
if [[ "$local_2fa" != "true" && ( -z "$issuer" || "$issuer" == *example.org* || "$client_id" == *REPLACE* || "$domains" == *example.org* ) ]]; then
  echo "Enable TRAINLIVE_ADMIN_LOCAL_2FA=true or configure a real MFA-backed OIDC provider first." >&2
  exit 1
fi
proxy_mode="$(sed -n 's/^TRAINLIVE_HOSTINGER_PROXY_MODE=//p' "$env_file" | tail -n 1 | tr -d '\r')"
proxy_mode="${proxy_mode:-bundled}"
compose_files=(-f "$compose_file")
services=(app proxy)
case "$proxy_mode" in
  bundled) ;;
  shared) compose_files+=(-f "$script_dir/compose.shared-proxy.yaml"); services=(app) ;;
  *) echo "NO-GO: invalid proxy mode" >&2; exit 1 ;;
esac
compose() { docker compose --env-file "$env_file" "${compose_files[@]}" "$@"; }
compose config --quiet
compose up -d db

for i in $(seq 1 30); do
  if compose exec -T db pg_isready -U trainlive_owner -d trainlive >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
compose exec -T db pg_isready -U trainlive_owner -d trainlive >/dev/null
schema_exists="$(compose exec -T db psql -X -At -U trainlive_owner -d trainlive -c "SELECT to_regclass('trainlive.organization') IS NOT NULL" | tr -d '\r')"
if [[ "$schema_exists" != "f" ]]; then
  echo "Database is already initialized/partial. Stop: do not replay first-time bootstrap." >&2
  echo "For ongoing releases on an existing database, use bash deploy/hostinger/upgrade.sh." >&2
  exit 1
fi

# Build maintenance tooling first so migrations are tracked with SHA-256 checksums.
compose build tools
compose run --rm tools tools/trainlive/db-setup.mjs migrate

# Create restricted non-owner runtime login scoped to the single command.
compose exec -T -e TRAINLIVE_APP_DB_PASSWORD="$db_app_pass" db sh -c \
  'exec psql -X -v ON_ERROR_STOP=1 -v "app_password=$TRAINLIVE_APP_DB_PASSWORD" -U trainlive_owner -d trainlive' \
  < "$script_dir/create-runtime-role.sql"
unset db_owner_pass db_app_pass jwt_secret

compose run --rm tools tools/trainlive/validate-seed.mjs
compose run --rm tools tools/trainlive/seed.mjs
compose run --rm tools tools/trainlive/db-setup.mjs verify
compose run --rm tools tools/trainlive/db-setup.mjs status

compose up -d --build "${services[@]}"

app_ready=false
for i in $(seq 1 30); do
  if compose exec -T app node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    app_ready=true
    break
  fi
  sleep 3
done
if [[ "$app_ready" != true ]]; then
  echo "WARNING: app container did not report /api/health 200 within 90s. Inspect: docker compose --env-file $env_file -f $compose_file logs --tail=100 app" >&2
  exit 1
fi

echo "Bootstrap complete and internal health verified. Run: bash deploy/hostinger/smoke.sh"
echo "Public URL: https://${domain}/api/health"
echo "Admin Login: https://${domain}/admin/login"
echo "Next: create your first class, run assign-staff.mjs + promote-admin.mjs + setup-admin-2fa.mjs, then verify 2FA login and backup/restore."
