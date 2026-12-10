#!/usr/bin/env bash
# Safe, repeatable production upgrade on an EXISTING Hostinger VPS deployment.
# Takes a verified pre-upgrade backup, checks migration checksums, applies only
# pending migrations, publishes any new immutable seed versions, rebuilds app,
# verifies health and runs the public HTTPS smoke probe.
set -euo pipefail
set +x
umask 077
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/../.." && pwd)"
env_file="${TRAINLIVE_HOSTINGER_ENV:-$script_dir/hostinger.env}"
compose_file="$script_dir/compose.yaml"
cd "$repo_root"

[[ -f "$env_file" ]] || { echo "NO-GO: missing $env_file" >&2; exit 1; }
# Require explicit environment selection; production cannot accidentally use staging checks.
release_domain="$(sed -n 's/^TRAINLIVE_DOMAIN=//p' "$env_file" | tail -n 1 | tr -d '\r')"
case "$release_domain" in
 staging-trainlive.rtiinstitute.id) bash "$script_dir/preflight.sh" --staging-check ;;
 trainlive.rtiinstitute.id) bash "$script_dir/preflight.sh" --release-check ;;
 *) echo "NO-GO: unapproved TrainLive release hostname" >&2; exit 1 ;;
esac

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

compose exec -T db pg_isready -U trainlive_owner -d trainlive >/dev/null 2>&1 || {
  echo "NO-GO: PostgreSQL container is not running/healthy. Start db first or inspect logs." >&2
  exit 1
}

schema_exists="$(compose exec -T db psql -X -At -U trainlive_owner -d trainlive -c "SELECT to_regclass('trainlive.organization') IS NOT NULL" | tr -d '\r')"
if [[ "$schema_exists" != "t" ]]; then
  echo "NO-GO: schema trainlive is not initialized yet. Run bash deploy/hostinger/bootstrap.sh first." >&2
  exit 1
fi

echo "Step 1/6: Creating mandatory pre-upgrade database backup..."
bash "$script_dir/backup.sh"

echo "Step 2/6: Building maintenance tools and checking migration integrity..."
compose build tools
status_out="$(mktemp)"
trap 'rm -f "$status_out"' EXIT
status_rc=0
compose run --rm tools tools/trainlive/db-setup.mjs status > "$status_out" 2>&1 || status_rc=$?
cat "$status_out"
if grep -q 'CHANGED-AFTER-APPLY' "$status_out"; then
  echo "NO-GO: an already-applied migration file was modified. Stop and investigate before upgrading." >&2
  exit 1
fi
if grep -q 'Migration tracking table is not initialized.' "$status_out"; then
  echo "NO-GO: legacy database has no trainlive_meta.schema_migration tracking rows." >&2
  echo "Review the last applied migration number (e.g. 015) and baseline once:" >&2
  echo "  docker compose --env-file $env_file -f $compose_file run --rm tools tools/trainlive/db-setup.mjs migrate --baseline-through=NNN" >&2
  exit 1
fi
if [[ "$status_rc" -ne 0 && "$status_rc" -ne 2 ]]; then
  echo "NO-GO: db-setup status failed (exit $status_rc)." >&2
  exit 1
fi

echo "Step 3/6: Applying any pending migrations..."
compose run --rm tools tools/trainlive/db-setup.mjs migrate

echo "Step 4/6: Validating and syncing immutable seed versions..."
compose run --rm tools tools/trainlive/validate-seed.mjs
compose run --rm tools tools/trainlive/seed.mjs
compose run --rm tools tools/trainlive/db-setup.mjs verify

echo "Step 5/6: Rebuilding and restarting app and proxy..."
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
  echo "NO-GO: app container failed internal /api/health check after upgrade." >&2
  exit 1
fi

echo "Step 6/6: Running public HTTPS smoke verification..."
bash "$script_dir/smoke.sh"
echo "PASS: Hostinger production upgrade completed and verified."
