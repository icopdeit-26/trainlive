#!/usr/bin/env bash
# Operator/cron local backup with archive verification, SHA-256 checksum,
# optional at-rest encryption (age/gpg), fail-closed offsite sync and retention pruning.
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
encryption_mode="${TRAINLIVE_BACKUP_ENCRYPTION:-$(read_var TRAINLIVE_BACKUP_ENCRYPTION)}"
encryption_mode="${encryption_mode:-none}"
case "$encryption_mode" in
  none|age|gpg) ;;
  *) echo "TRAINLIVE_BACKUP_ENCRYPTION must be one of: none, age, gpg" >&2; exit 1 ;;
esac
age_recipient="${TRAINLIVE_BACKUP_AGE_RECIPIENT:-$(read_var TRAINLIVE_BACKUP_AGE_RECIPIENT)}"
gpg_recipient="${TRAINLIVE_BACKUP_GPG_RECIPIENT:-$(read_var TRAINLIVE_BACKUP_GPG_RECIPIENT)}"
offsite_target="${TRAINLIVE_BACKUP_OFFSITE_TARGET:-$(read_var TRAINLIVE_BACKUP_OFFSITE_TARGET)}"

# Fail closed: never replicate unencrypted database dumps offsite.
if [[ -n "$offsite_target" && "$encryption_mode" == "none" ]]; then
  echo "Refusing offsite backup without encryption (set TRAINLIVE_BACKUP_ENCRYPTION=age or gpg)" >&2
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
encrypted_ok=false
offsite_synced=false
status_tmp=""
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
tmp_dest="$backup_dir/.trainlive-${stamp}.dump.tmp"
tmp_enc=""
dest="$backup_dir/trainlive-${stamp}.dump"

write_status() {
  local rc="$?" checked status previous
  trap - EXIT
  rm -f "$tmp_dest" "${tmp_dest}.sha256"
  [[ -z "$tmp_enc" ]] || rm -f "$tmp_enc" "${tmp_enc}.sha256"
  checked="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  status=failure
  if [[ "$backup_success" == true && "$rc" == 0 ]]; then status=success; last_success="$checked"; fi
  previous=null
  [[ -z "$last_success" ]] || previous="\"$last_success\""
  status_tmp="$(mktemp "$ops_dir/.backup-status.XXXXXX")" || exit 1
  if ! printf '{"status":"%s","checkedAt":"%s","lastSuccessAt":%s,"encrypted":%s,"encryptionMode":"%s","offsiteSynced":%s}\n' \
    "$status" "$checked" "$previous" "$encrypted_ok" "$encryption_mode" "$offsite_synced" > "$status_tmp" \
    || ! chmod 644 "$status_tmp" || ! mv -f "$status_tmp" "$status_file"; then
    rm -f "$status_tmp"; echo "Backup status publication failed" >&2; exit 1
  fi
  exit "$rc"
}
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

publish_src="$tmp_dest"
if [[ "$encryption_mode" == "age" ]]; then
  [[ -n "$age_recipient" ]] || { echo "TRAINLIVE_BACKUP_AGE_RECIPIENT is required for age encryption" >&2; exit 1; }
  command -v age >/dev/null || { echo "age binary is required for age encryption" >&2; exit 1; }
  tmp_enc="${tmp_dest}.age"
  dest="${dest}.age"
  if [[ -f "$age_recipient" && ! -L "$age_recipient" ]]; then
    age --encrypt -R "$age_recipient" -o "$tmp_enc" "$tmp_dest"
  else
    age --encrypt -r "$age_recipient" -o "$tmp_enc" "$tmp_dest"
  fi
  [[ -s "$tmp_enc" ]] || { echo "Encrypted age backup is empty" >&2; exit 1; }
  rm -f "$tmp_dest"
  publish_src="$tmp_enc"
  encrypted_ok=true
elif [[ "$encryption_mode" == "gpg" ]]; then
  [[ -n "$gpg_recipient" ]] || { echo "TRAINLIVE_BACKUP_GPG_RECIPIENT is required for gpg encryption" >&2; exit 1; }
  command -v gpg >/dev/null || { echo "gpg binary is required for gpg encryption" >&2; exit 1; }
  tmp_enc="${tmp_dest}.gpg"
  dest="${dest}.gpg"
  gpg --batch --yes --trust-model always --encrypt --recipient "$gpg_recipient" --output "$tmp_enc" "$tmp_dest"
  [[ -s "$tmp_enc" ]] || { echo "Encrypted gpg backup is empty" >&2; exit 1; }
  rm -f "$tmp_dest"
  publish_src="$tmp_enc"
  encrypted_ok=true
fi

test ! -e "$dest" || { echo "Backup timestamp collision" >&2; exit 1; }
# Publish the checksum before marking the archive complete.
sha256sum "$publish_src" | sed "s|  .*|  $(basename "$dest")|" > "${publish_src}.sha256"
mv "${publish_src}.sha256" "${dest}.sha256"
mv "$publish_src" "$dest"
(cd "$backup_dir" && sha256sum -c "$(basename "$dest").sha256" >/dev/null)

if [[ -n "$offsite_target" ]]; then
  base="$(basename "$dest")"
  remote_prefix="${offsite_target%/}"
  if [[ "$remote_prefix" == s3://* ]]; then
    command -v aws >/dev/null || { echo "aws CLI is required for s3:// offsite target" >&2; exit 1; }
    aws s3 cp --only-show-errors "$dest" "${remote_prefix}/${base}"
    aws s3 cp --only-show-errors "${dest}.sha256" "${remote_prefix}/${base}.sha256"
  else
    command -v rclone >/dev/null || { echo "rclone is required for offsite target" >&2; exit 1; }
    rclone copyto "$dest" "${remote_prefix}/${base}"
    rclone copyto "${dest}.sha256" "${remote_prefix}/${base}.sha256"
  fi
  offsite_synced=true
fi

backup_success=true

# Prune local backups older than retention_days so VPS disk does not fill up.
find "$backup_dir" -maxdepth 1 -type f \( \
  -name 'trainlive-*.dump' -o -name 'trainlive-*.dump.sha256' \
  -o -name 'trainlive-*.dump.age' -o -name 'trainlive-*.dump.age.sha256' \
  -o -name 'trainlive-*.dump.gpg' -o -name 'trainlive-*.dump.gpg.sha256' \
\) -mtime "+${retention_days}" -delete 2>/dev/null || true

echo "Backup created and verified at $dest (encryption: ${encryption_mode}, offsite: ${offsite_synced}, local retention: ${retention_days} days)."
if [[ "$offsite_synced" != true ]]; then
  echo "Next: enable TRAINLIVE_BACKUP_ENCRYPTION + TRAINLIVE_BACKUP_OFFSITE_TARGET and run restore-drill.sh periodically."
fi
