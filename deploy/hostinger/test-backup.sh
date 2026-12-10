#!/usr/bin/env bash
# Synthetic test only: no real database, no Docker daemon, no production paths.
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/archives" "$tmp/status" "$tmp/offsite"
printf 'TRAINLIVE_BACKUP_RETENTION_DAYS=14\n' > "$tmp/env"
cat > "$tmp/bin/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
case " $* " in
 *" pg_dump "*) [[ "${MOCK_FAIL:-0}" == 0 ]] || exit 1; printf 'synthetic archive data';;
 *" pg_restore "*) cat >/dev/null;;
 *) exit 1;;
esac
EOF
cat > "$tmp/bin/age" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
out=""
in=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -o) out="$2"; shift 2;;
    -r|-R|--encrypt) [[ "$1" == "--encrypt" ]] && shift || shift 2;;
    *) in="$1"; shift;;
  esac
done
printf 'AGE-SYNTHETIC:' > "$out"
cat "$in" >> "$out"
EOF
cat > "$tmp/bin/rclone" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
[[ "$1" == "copyto" ]] || exit 1
src="$2"
dst="$3"
mkdir -p "$(dirname "$dst")"
cp "$src" "$dst"
EOF
chmod +x "$tmp/bin/docker" "$tmp/bin/age" "$tmp/bin/rclone"
export PATH="$tmp/bin:$PATH" TRAINLIVE_HOSTINGER_ENV="$tmp/env" TRAINLIVE_BACKUP_DIR="$tmp/archives" TRAINLIVE_OPS_DIR="$tmp/status"
script="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/backup.sh"

# 1. Plaintext local backup, checksum, permissions, and status evidence
bash "$script"
[[ "$(find "$tmp/archives" -maxdepth 1 -name '*.dump' | wc -l)" == 1 ]]
(cd "$tmp/archives" && sha256sum -c ./*.sha256 >/dev/null)
grep -q '"status":"success"' "$tmp/status/backup-status.json"
grep -q '"encrypted":false' "$tmp/status/backup-status.json"
grep -q '"offsiteSynced":false' "$tmp/status/backup-status.json"
[[ "$(stat -c %a "$tmp/archives")" == 700 ]]
[[ "$(stat -c %a "$tmp/status/backup-status.json")" == 644 ]]
previous="$(sed -n 's/.*"lastSuccessAt":"\([^"]*\)".*/\1/p' "$tmp/status/backup-status.json")"
[[ -n "$previous" ]]

# 2. Failure preserves previous lastSuccessAt and leaves no temp artifacts
if MOCK_FAIL=1 bash "$script"; then echo "Expected simulated backup failure" >&2; exit 1; fi
grep -q '"status":"failure"' "$tmp/status/backup-status.json"
grep -Fq "\"lastSuccessAt\":\"$previous\"" "$tmp/status/backup-status.json"
[[ "$(find "$tmp/archives" -maxdepth 1 -name '*.dump' | wc -l)" == 1 ]]
[[ "$(find "$tmp/archives" -maxdepth 1 -name '*.tmp*' | wc -l)" == 0 ]]

# 3. Lock held by another backup: refuse without overwriting previous evidence
(
 flock -n 9
 if bash "$script"; then echo "Expected lock rejection" >&2; exit 1; fi
) 9>"$tmp/archives/.backup.lock"
grep -q '"status":"failure"' "$tmp/status/backup-status.json"

# 4. Fail-closed: offsite sync without encryption must be rejected
if TRAINLIVE_BACKUP_OFFSITE_TARGET="$tmp/offsite" bash "$script"; then
  echo "Expected unencrypted offsite backup rejection" >&2
  exit 1
fi

# 5. Encrypted (age) + offsite replicated backup removes plaintext dump and syncs archive + checksum
sleep 1
TRAINLIVE_BACKUP_ENCRYPTION=age \
TRAINLIVE_BACKUP_AGE_RECIPIENT="age1syntheticrecipient000000000000000000000000000000000000000000" \
TRAINLIVE_BACKUP_OFFSITE_TARGET="$tmp/offsite" \
bash "$script"
[[ "$(find "$tmp/archives" -maxdepth 1 -name '*.dump.age' | wc -l)" == 1 ]]
[[ "$(find "$tmp/offsite" -maxdepth 1 -name '*.dump.age' | wc -l)" == 1 ]]
[[ "$(find "$tmp/offsite" -maxdepth 1 -name '*.dump.age.sha256' | wc -l)" == 1 ]]
(cd "$tmp/offsite" && sha256sum -c ./*.dump.age.sha256 >/dev/null)
grep -q '"status":"success"' "$tmp/status/backup-status.json"
grep -q '"encrypted":true' "$tmp/status/backup-status.json"
grep -q '"encryptionMode":"age"' "$tmp/status/backup-status.json"
grep -q '"offsiteSynced":true' "$tmp/status/backup-status.json"
echo "PASS: synthetic backup checksum, permission, failure evidence, concurrency guard, age encryption and offsite guard"
