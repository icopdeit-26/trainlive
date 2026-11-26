#!/usr/bin/env bash
# Synthetic test only: no real database, no Docker daemon, no production paths.
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/archives" "$tmp/status"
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
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH" TRAINLIVE_HOSTINGER_ENV="$tmp/env" TRAINLIVE_BACKUP_DIR="$tmp/archives" TRAINLIVE_OPS_DIR="$tmp/status"
script="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/backup.sh"
bash "$script"
[[ "$(find "$tmp/archives" -maxdepth 1 -name '*.dump' | wc -l)" == 1 ]]
(cd "$tmp/archives" && sha256sum -c ./*.sha256 >/dev/null)
grep -q '"status":"success"' "$tmp/status/backup-status.json"
[[ "$(stat -c %a "$tmp/archives")" == 700 ]]
[[ "$(stat -c %a "$tmp/status/backup-status.json")" == 644 ]]
previous="$(sed -n 's/.*"lastSuccessAt":"\([^"]*\)".*/\1/p' "$tmp/status/backup-status.json")"
[[ -n "$previous" ]]
if MOCK_FAIL=1 bash "$script"; then echo "Expected simulated backup failure" >&2; exit 1; fi
grep -q '"status":"failure"' "$tmp/status/backup-status.json"
grep -Fq "\"lastSuccessAt\":\"$previous\"" "$tmp/status/backup-status.json"
[[ "$(find "$tmp/archives" -maxdepth 1 -name '*.dump' | wc -l)" == 1 ]]
[[ "$(find "$tmp/archives" -maxdepth 1 -name '*.tmp*' | wc -l)" == 0 ]]
# Lock held by another backup: refuse without overwriting previous evidence.
(
 flock -n 9
 if bash "$script"; then echo "Expected lock rejection" >&2; exit 1; fi
) 9>"$tmp/archives/.backup.lock"
grep -q '"status":"failure"' "$tmp/status/backup-status.json"
echo "PASS: synthetic backup checksum, permission, failure evidence and concurrency guard"
