#!/usr/bin/env bash
# Operator/cron local backup with archive verification, SHA-256 checksum and
# retention pruning. ALSO replicate encrypted copies offsite and test restores.
set -euo pipefail
set +x
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
env_file="${TRAINLIVE_HOSTINGER_ENV:-$script_dir/hostinger.env}"
if [[ ! -f "$env_file" ]]; then echo "Missing Hostinger env file" >&2; exit 1; fi
umask 077
read_var() { sed -n "s/^$1=//p" "$env_file" | tail -n 1 | tr -d '\r'; }
backup_dir="${TRAINLIVE_BACKUP_DIR:-$(read_var TRAINLIVE_BACKUP_DIR)}"
backup_dir="${backup_dir:-/var/lib/trainlive/backups}"
retention_days="${TRAINLIVE_BACKUP_RETENTION_DAYS:-$(read_var TRAINLIVE_BACKUP_RETENTION_DAYS)}"
retention_days="${retention_days:-14}"
if [[ ! "$retention_days" =~ ^[0-9]+$ ]] || (( retention_days < 1 )); then
  echo "TRAINLIVE_BACKUP_RETENTION_DAYS must be a positive integer" >&2
  exit 1
fi
[[ ! -L "$backup_dir" ]] || { echo "Unsafe backup directory" >&2; exit 1; }
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"
command -v flock >/dev/null || { echo "flock is required" >&2; exit 1; }
command -v sha256sum >/dev/null || { echo "sha256sum is required" >&2; exit 1; }
exec 9>"$backup_dir/.backup.lock"
flock -n 9 || { echo "Another backup is running" >&2; exit 1; }
ops_dir="${TRAINLIVE_OPS_DIR:-$(read_var TRAINLIVE_OPS_DIR)}"
ops_dir="${ops_dir:-/var/lib/trainlive/ops}"
[[ ! -L "$ops_dir" ]] || { echo "Unsafe status directory" >&2; exit 1; }
backup_real="$(realpath -m "$backup_dir")"; ops_real="$(realpath -m "$ops_dir")"
case "$backup_real/" in "$ops_real/"*) echo "Backup directory overlaps status mount" >&2; exit 1;; esac
case "$ops_real/" in "$backup_real/"*) echo "Status directory overlaps backup directory" >&2; exit 1;; esac
mkdir -p "$ops_dir"
chmod 755 "$ops_dir"
status_file="$ops_dir/backup-status.json"
last_success=""
if [[ -f "$status_file" && ! -L "$status_file" ]]; then
  last_success="$(sed -n 's/.*"lastSuccessAt":"\([0-9TZ:.-]*\)".*/\1/p' "$status_file")"
  [[ "$last_success" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] || last_success=""
fi
backup_success=false
status_tmp=""
write_status() {
  local rc="$?" checked status previous
  trap - EXIT
  rm -f "$tmp_dest" "${tmp_dest}.sha256"
  checked="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  status=failure
  if [[ "$backup_success" == true && "$rc" == 0 ]]; then status=success; last_success="$checked"; fi
  previous=null
  [[ -z "$last_success" ]] || previous="\"$last_success\""
  status_tmp="$(mktemp "$ops_dir/.backup-status.XXXXXX")" || exit 1
  if ! printf '{"status":"%s","checkedAt":"%s","lastSuccessAt":%s}\n' "$status" "$checked" "$previous" > "$status_tmp" || ! chmod 644 "$status_tmp" || ! mv -f "$status_tmp" "$status_file"; then
    rm -f "$status_tmp"; echo "Backup status publication failed" >&2; exit 1
  fi
  exit "$rc"
}
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tmp_dest="$backup_dir/.trainlive-${stamp}.dump.tmp"
dest="$backup_dir/trainlive-${stamp}.dump"
trap write_status EXIT

compose() { docker compose --env-file "$env_file" -f "$script_dir/compose.yaml" "$@"; }

if ! compose exec -T db pg_dump -U trainlive_owner -d trainlive -Fc > "$tmp_dest"; then
  echo "Backup failed during pg_dump" >&2
  exit 1
fi
if [[ ! -s "$tmp_dest" ]]; then
  echo "Backup file is empty" >&2
  exit 1
fi
if ! compose exec -T db pg_restore --list < "$tmp_dest" >/dev/null 2>&1; then
  echo "Backup integrity check (pg_restore --list) failed" >&2
  exit 1
fi

test ! -e "$dest" || { echo "Backup timestamp collision" >&2; exit 1; }
# Publish the checksum before marking the archive complete.
sha256sum "$tmp_dest" | sed "s|  .*|  $(basename "$dest")|" > "${tmp_dest}.sha256"
mv "${tmp_dest}.sha256" "${dest}.sha256"
mv "$tmp_dest" "$dest"
(cd "$backup_dir" && sha256sum -c "$(basename "$dest").sha256" >/dev/null)
backup_success=true

# Prune local backups older than retention_days so VPS disk does not fill up.
find "$backup_dir" -maxdepth 1 -type f \( -name 'trainlive-*.dump' -o -name 'trainlive-*.dump.sha256' \) \
  -mtime "+${retention_days}" -delete 2>/dev/null || true

echo "Backup created and verified at $dest (local retention: ${retention_days} days)."
echo "Next: encrypt and replicate offsite, and run restore-drill.sh periodically."
