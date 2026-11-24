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
backup_dir="${TRAINLIVE_BACKUP_DIR:-$HOME/trainlive-backups}"
retention_days="${TRAINLIVE_BACKUP_RETENTION_DAYS:-$(read_var TRAINLIVE_BACKUP_RETENTION_DAYS)}"
retention_days="${retention_days:-14}"
if [[ ! "$retention_days" =~ ^[0-9]+$ ]] || (( retention_days < 1 )); then
  echo "TRAINLIVE_BACKUP_RETENTION_DAYS must be a positive integer" >&2
  exit 1
fi
mkdir -p "$backup_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tmp_dest="$backup_dir/.trainlive-${stamp}.dump.tmp"
dest="$backup_dir/trainlive-${stamp}.dump"
cleanup() { rm -f "$tmp_dest"; }
trap cleanup EXIT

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

mv -f "$tmp_dest" "$dest"
if command -v sha256sum >/dev/null; then
  sha256sum "$dest" > "${dest}.sha256"
fi

# Prune local backups older than retention_days so VPS disk does not fill up.
find "$backup_dir" -maxdepth 1 -type f \( -name 'trainlive-*.dump' -o -name 'trainlive-*.dump.sha256' \) \
  -mtime "+${retention_days}" -delete 2>/dev/null || true

echo "Backup created and verified at $dest (local retention: ${retention_days} days)."
echo "Next: encrypt and replicate offsite, and run restore-drill.sh periodically."
