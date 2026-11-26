#!/usr/bin/env bash
# Run explicitly as root on the dedicated Hostinger VPS, from a trusted checkout.
set -euo pipefail
set +x
umask 077
[[ "$(id -u)" == 0 ]] || { echo "Run as root on the VPS" >&2; exit 1; }
command -v systemctl >/dev/null && command -v flock >/dev/null && command -v sha256sum >/dev/null || { echo "systemd, flock and sha256sum required" >&2; exit 1; }
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)"
env_file="${TRAINLIVE_HOSTINGER_ENV:-$root/deploy/hostinger/hostinger.env}"
[[ -f "$env_file" && ! -L "$env_file" ]] || { echo "Missing private environment file" >&2; exit 1; }
read_var() { sed -n "s/^$1=//p" "$env_file" | tail -n 1 | tr -d '\r'; }
backup_dir="${TRAINLIVE_BACKUP_DIR:-$(read_var TRAINLIVE_BACKUP_DIR)}"
backup_dir="${backup_dir:-/var/lib/trainlive/backups}"
ops_dir="${TRAINLIVE_OPS_DIR:-$(read_var TRAINLIVE_OPS_DIR)}"
ops_dir="${ops_dir:-/var/lib/trainlive/ops}"
# Restrict interpolation into systemd unit syntax; no spaces, escapes or specifiers.
for p in "$root" "$env_file" "$backup_dir" "$ops_dir"; do
 [[ "$p" =~ ^/[a-zA-Z0-9_./-]+$ && "$p" != / ]] || { echo "Unsafe scheduler path" >&2; exit 1; }
done
[[ -f "$env_file" && ! -L "$env_file" ]] || { echo "Missing private environment file" >&2; exit 1; }
[[ "$(stat -c %u "$env_file")" == 0 && "$(stat -c %a "$env_file")" == 600 ]] || { echo "Environment file must be root-owned mode 600" >&2; exit 1; }
# Root scheduled code must not be writable by non-root users.
for p in "$root" "$root/deploy" "$root/deploy/hostinger" "$root/deploy/hostinger/backup.sh" "$env_file"; do
 [[ ! -L "$p" && "$(stat -c %u "$p")" == 0 ]] || { echo "Checkout must be root-owned, not symlinked" >&2; exit 1; }
 mode="$(stat -c %a "$p")"
 (( (8#$mode & 0022) == 0 )) || { echo "Checkout must not be group/world writable" >&2; exit 1; }
done
[[ ! -L "$backup_dir" && ! -L "$ops_dir" && "$backup_dir" != "$ops_dir" ]] || { echo "Unsafe storage directories" >&2; exit 1; }
backup_real="$(realpath -m "$backup_dir")"; ops_real="$(realpath -m "$ops_dir")"
case "$backup_real/" in "$ops_real/"*) echo "Backup directory must not be inside status mount" >&2; exit 1;; esac
case "$ops_real/" in "$backup_real/"*) echo "Status directory must not be inside backup directory" >&2; exit 1;; esac
# Compose reads the mounted directory from its env file; require consistent configuration.
configured_ops="$(sed -n 's/^TRAINLIVE_OPS_DIR=//p' "$env_file" | tail -n 1 | tr -d '\r')"
configured_ops="${configured_ops:-/var/lib/trainlive/ops}"
[[ "$ops_dir" == "$configured_ops" ]] || { echo "TRAINLIVE_OPS_DIR must match Compose environment" >&2; exit 1; }
# Every existing ancestor of the checkout, environment and storage paths must
# be root-owned and non-writable by other users; reject symlink traversal.
for target in "$root" "$env_file" "$backup_dir" "$ops_dir"; do
 p="$target"
 while [[ "$p" != / ]]; do
  if [[ -e "$p" || -L "$p" ]]; then
   [[ ! -L "$p" && "$(stat -c %u "$p")" == 0 ]] || { echo "Unsafe path ownership" >&2; exit 1; }
   mode="$(stat -c %a "$p")"
   (( (8#$mode & 0022) == 0 )) || { echo "Unsafe writable path ancestor" >&2; exit 1; }
  fi
  p="$(dirname "$p")"
 done
done
# Unit paths must be canonical; reject '..' and alternate symlink paths.
for p in "$root" "$env_file" "$backup_dir" "$ops_dir"; do
 [[ "$(realpath -m "$p")" == "$p" ]] || { echo "Noncanonical scheduler path" >&2; exit 1; }
done
install -d -m 700 "$backup_dir"
install -d -m 755 "$ops_dir"
cat > /etc/systemd/system/trainlive-backup.service <<EOF
[Unit]
Description=TrainLive verified local database backup
After=docker.service
Requires=docker.service
[Service]
Type=oneshot
User=root
UMask=0077
WorkingDirectory=$root
Environment=TRAINLIVE_HOSTINGER_ENV=$env_file
Environment=TRAINLIVE_BACKUP_DIR=$backup_dir
Environment=TRAINLIVE_OPS_DIR=$ops_dir
ExecStart=/bin/bash $root/deploy/hostinger/backup.sh
TimeoutStartSec=3600
NoNewPrivileges=true
EOF
cat > /etc/systemd/system/trainlive-backup.timer <<'EOF'
[Unit]
Description=Daily TrainLive database backup
[Timer]
OnCalendar=*-*-* 02:00:00 Asia/Jakarta
Persistent=true
RandomizedDelaySec=0
Unit=trainlive-backup.service
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now trainlive-backup.timer
systemctl list-timers trainlive-backup.timer --no-pager
echo "Timer enabled. Run systemctl start trainlive-backup.service for initial verified backup."
