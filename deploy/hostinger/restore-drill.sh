#!/usr/bin/env bash
# Prove that a pg_dump custom-format backup (.dump, .dump.age, or .dump.gpg) can be
# verified, decrypted if needed, and restored into an isolated, disposable PostgreSQL 16 or 18
# container. Never touches the TrainLive production DB.
set -euo pipefail
set +x
umask 077
backup="${1:-}"
if [[ $# -ne 1 || ! -f "$backup" || -L "$backup" ]]; then
  echo "Usage: bash deploy/hostinger/restore-drill.sh /secure/path/trainlive-YYYYmmdd.dump[.age|.gpg]" >&2
  exit 2
fi
major="${TRAINLIVE_BACKUP_PG_MAJOR:-16}"
[[ "$major" == 16 || "$major" == 18 ]] || { echo "NO-GO: select PostgreSQL 16 or 18" >&2; exit 2; }
command -v docker >/dev/null || { echo "Docker Engine is required" >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker daemon unavailable" >&2; exit 1; }
backup="$(realpath "$backup")"
backup_dir="$(dirname "$backup")"
backup_base="$(basename "$backup")"
if [[ -f "${backup}.sha256" && ! -L "${backup}.sha256" ]]; then
  command -v sha256sum >/dev/null || { echo "sha256sum is required to verify adjacent checksum" >&2; exit 1; }
  (cd "$backup_dir" && sha256sum -c "${backup_base}.sha256" >/dev/null)
elif [[ "$backup_base" == *.age || "$backup_base" == *.gpg ]]; then
  echo "NO-GO: encrypted backup requires adjacent checksum" >&2; exit 2
fi

work_dir="$(mktemp -d)"
chmod 700 "$work_dir"
container="trainlive-restore-drill-${RANDOM}-${BASHPID}"
restore_log="$work_dir/restore.log"
cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; rm -rf "$work_dir"; }
trap cleanup EXIT

start_epoch="$(date +%s)"
mount_backup="$backup"
if [[ "$backup_base" == *.age ]]; then
  identity="${TRAINLIVE_BACKUP_AGE_IDENTITY:-}"
  if [[ -z "$identity" || ! -f "$identity" || -L "$identity" ]]; then
    echo "NO-GO: TRAINLIVE_BACKUP_AGE_IDENTITY file is required to decrypt .age archive" >&2
    exit 2
  fi
  command -v age >/dev/null || { echo "age binary is required to decrypt .age archive" >&2; exit 1; }
  mount_backup="$work_dir/decrypted.dump"
  age --decrypt -i "$identity" -o "$mount_backup" "$backup"
  chmod 600 "$mount_backup"
elif [[ "$backup_base" == *.gpg ]]; then
  command -v gpg >/dev/null || { echo "gpg binary is required to decrypt .gpg archive" >&2; exit 1; }
  mount_backup="$work_dir/decrypted.dump"
  gpg --batch --yes --decrypt --output "$mount_backup" "$backup"
  chmod 600 "$mount_backup"
fi

# Network isolation and an unbound Postgres port prevent this recovery test
# from ever accepting external connections.
docker run --detach --name "$container" --network none \
  --env POSTGRES_HOST_AUTH_METHOD=trust \
  --env POSTGRES_DB=trainlive_restore \
  --volume "$mount_backup:/backup.dump:ro" "postgres:${major}-alpine" >/dev/null
ready=false
for i in $(seq 1 40); do
  # pg_isready can return success during entrypoint bootstrap before the
  # requested database exists. Require an actual SQL query against that DB.
  if docker exec "$container" psql -X -At -U postgres -d trainlive_restore \
      -c 'SELECT 1' 2>/dev/null | grep -qx '1'; then
    ready=true; break
  fi
  sleep 1
done
[[ "$ready" == true ]] || { echo "NO-GO: disposable recovery database did not start" >&2; exit 1; }
# RLS policy objects refer to the application role. Recreate its NAME only in
# this disposable instance; the production credential is never used or copied.
docker exec "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d trainlive_restore \
  -c 'CREATE ROLE trainlive_app NOLOGIN' >/dev/null
if ! docker exec "$container" pg_restore --exit-on-error --no-owner --no-acl \
  -U postgres -d trainlive_restore /backup.dump >/dev/null 2>"$restore_log"; then
  echo "NO-GO: backup could not be fully restored to the disposable database" >&2
  # Production backup contents must not be echoed to logs. Synthetic GitHub CI
  # may safely print the first bounded error summary for diagnosis.
  if [[ "${CI:-false}" == true ]]; then
    grep -m 3 '^pg_restore: error:' "$restore_log" | cut -c 1-240 >&2 || true
  fi
  exit 1
fi
# A pre-upgrade archive intentionally lacks later tables. Require an explicit
# baseline selection to verify the correct historical ledger instead.
baseline="${TRAINLIVE_RESTORE_EXPECTED_MIGRATION:-}"
if [[ -n "$baseline" ]]; then
  [[ "$baseline" =~ ^[0-9]{3}$ ]] && (( 10#$baseline >= 1 )) || { echo "Invalid expected migration" >&2; exit 2; }
  count="$((10#$baseline))"
  if ! docker exec "$container" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d trainlive_restore \
      -c "SELECT (SELECT count(*) FROM trainlive_meta.schema_migration) = $count
          AND (SELECT max(filename) FROM trainlive_meta.schema_migration) LIKE '${baseline}_%'
          AND (SELECT min(left(filename,3)) FROM trainlive_meta.schema_migration) = '001'
          AND (SELECT count(DISTINCT left(filename,3)) FROM trainlive_meta.schema_migration) = $count
          AND (SELECT bool_and(filename ~ '^[0-9]{3}_[a-z0-9_]+[.]sql$' AND sha256 ~ '^[0-9a-f]{64}$') FROM trainlive_meta.schema_migration)
          AND to_regclass('trainlive.class_session') IS NOT NULL
          AND (SELECT count(*) FROM trainlive.content_item) >= 16" | grep -qx 't'; then
    echo "NO-GO: restored historical ledger or core seed mismatch" >&2; exit 1
  fi
else
if ! docker exec "$container" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d trainlive_restore \
  -c "SELECT (to_regclass('trainlive.organization') IS NOT NULL)
        AND (to_regclass('trainlive.class_session') IS NOT NULL)
        AND (to_regclass('trainlive.certificate_claim_token') IS NOT NULL)
        AND (to_regclass('trainlive.privacy_legal_hold') IS NOT NULL)
        AND (SELECT count(*) FROM trainlive.content_item) >= 16
        AND (SELECT count(*) FROM trainlive.worksheet_template) >= 5" \
  | grep -qx 't'; then
  echo "NO-GO: restored schema or published content is incomplete" >&2
  exit 1
fi
fi
elapsed_sec="$(( $(date +%s) - start_epoch ))"
echo "PASS: private backup was fully restored and checked in a network-isolated disposable PostgreSQL ${major} container (elapsedSec=${elapsed_sec})"
echo "The disposable database has been scheduled for removal. Record elapsedSec and archive SHA-256 in the operations log."
