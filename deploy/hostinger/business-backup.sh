#!/usr/bin/env bash
# Trusted operator only. Native Neon export; no Docker, no plaintext dump on disk.
# Configure a direct owner connection in a protected libpq service/pass file.
# Supply the public age recipient, never the decryption identity.
set -euo pipefail
set +x
umask 077
[[ $# -eq 2 ]] || { echo "Usage: business-backup.sh OUTPUT_DIRECTORY AGE_PUBLIC_RECIPIENT" >&2; exit 1; }
out="$1"; recipient="$2"
[[ -d "$out" && ! -L "$out" ]] || { echo "NO-GO: provide an existing private output directory" >&2; exit 1; }
[[ "${PGSERVICE:-}" =~ ^[a-zA-Z0-9_-]+$ ]] || { echo "NO-GO: configure operator PGSERVICE" >&2; exit 1; }
[[ -n "${PGSERVICEFILE:-}" && -f "$PGSERVICEFILE" && ! -L "$PGSERVICEFILE" ]] || { echo "NO-GO: protected PGSERVICEFILE required" >&2; exit 1; }
[[ "$(stat -c '%a' "$PGSERVICEFILE")" == 600 ]] || { echo "NO-GO: service file must be mode 600" >&2; exit 1; }
if [[ -n "${PGPASSFILE:-}" ]]; then
 [[ -f "$PGPASSFILE" && ! -L "$PGPASSFILE" && "$(stat -c '%a' "$PGPASSFILE")" == 600 ]] || { echo "NO-GO: passfile must be mode 600" >&2; exit 1; }
fi
[[ "$recipient" =~ ^age1[0-9a-z]+$ ]] || { echo "NO-GO: age public recipient required" >&2; exit 1; }
for cmd in psql pg_dump age sha256sum mktemp stat; do command -v "$cmd" >/dev/null || { echo "NO-GO: missing $cmd" >&2; exit 1; }; done
[[ "$(stat -c '%a' "$out")" == 700 ]] || { echo "NO-GO: output directory must be mode 700" >&2; exit 1; }
major="${TRAINLIVE_BACKUP_PG_MAJOR:-16}"
[[ "$major" == 16 || "$major" == 18 ]] || { echo "NO-GO: select PostgreSQL 16 or 18" >&2; exit 2; }
[[ "$(pg_dump --version)" == *"PostgreSQL) $major."* ]] || { echo "NO-GO: use matching PostgreSQL $major pg_dump" >&2; exit 1; }
expected_db="${TRAINLIVE_BACKUP_EXPECTED_DB:-trainlive}"
[[ "$expected_db" == trainlive || "$expected_db" == neondb ]] || { echo "NO-GO: select approved database name" >&2; exit 2; }
conn="service=$PGSERVICE sslmode=verify-full"
# The operator must independently verify the service points to the approved
# source branch and direct endpoint. No credential is passed in argv.
check="$(psql --no-password --dbname="$conn" -X -At -v ON_ERROR_STOP=1 -c "SELECT current_database()='$expected_db' AND current_setting('server_version_num')::integer / 10000 = $major AND EXISTS (SELECT 1 FROM pg_stat_ssl WHERE pid=pg_backend_pid() AND ssl) AND to_regclass('trainlive_meta.schema_migration') IS NOT NULL")"
[[ "$check" == t ]] || { echo "NO-GO: database/TLS/ledger check failed" >&2; exit 1; }
work="$(mktemp -d "$out/.trainlive-backup.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
archive="$work/trainlive.dump.age"
pg_dump --no-password --dbname="$conn" --format=custom --compress=6 | age -r "$recipient" -o "$archive"
[[ -s "$archive" ]] || { echo "NO-GO: empty encrypted archive" >&2; exit 1; }
(cd "$work"; sha256sum trainlive.dump.age > SHA256SUMS; sha256sum -c SHA256SUMS; cp SHA256SUMS trainlive.dump.age.sha256)
final="$out/trainlive-$(date -u +%Y%m%dT%H%M%SZ)-${work##*.}"
[[ ! -e "$final" ]] || { echo "NO-GO: backup destination exists" >&2; exit 1; }
mv -- "$work" "$final"
trap - EXIT
echo "PASS: encrypted export and ciphertext checksum created at $final"
echo "PENDING: copy to approved independent offsite storage, verify decryption and restore into an isolated database, record RTO/RPO."
