#!/usr/bin/env bash
# Network-free contract test for managed hosting smoke command.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
cat > "$tmp/curl" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
body=/dev/null; headers=/dev/null; url=''
while (($#)); do
 case "$1" in
 --output) body="$2"; shift 2;;
 --dump-header) headers="$2"; shift 2;;
 --write-out|--max-time) shift 2;;
 --silent|--show-error) shift;;
 http://*|https://*) url="$1"; shift;;
 *) exit 2;;
 esac
done
case "$url" in
 http://training.test.invalid/)
  printf 'HTTP/1.1 301 Moved Permanently\r\nLocation: %s\r\n\r\n' "${TEST_REDIRECT:-https://training.test.invalid/}" >"$headers"; printf 301;;
 https://training.test.invalid/)
  printf 'TrainLive' >"$body"
  printf 'content-security-policy: default-src self\nstrict-transport-security: max-age=31536000\nx-content-type-options: nosniff\nx-frame-options: DENY\ncross-origin-opener-policy: same-origin-allow-popups\ncross-origin-resource-policy: same-origin\n' >"$headers"; printf 200;;
 https://training.test.invalid/admin/login)
  if [[ "${TEST_MFA_MODE:-local}" == 'missing' ]]; then printf 'Login Administrator' >"$body"; printf 200; exit; fi
  printf 'Login Administrator <div data-auth-mode="local-totp"><input id="admin-email"><input id="admin-password"></div>' >"$body"; printf 200;;
 https://training.test.invalid/verify-certificate) printf 'Verifikasi Sertifikat' >"$body"; printf 200;;
 https://training.test.invalid/host/*/lms|https://training.test.invalid/class/*/learn|https://training.test.invalid/api/class/*/lms|https://training.test.invalid/api/class/*/learn) printf '%s' "${TEST_LMS_STATUS:-404}";;
 https://training.test.invalid/api/health)
  printf 'cache-control: no-store\n' >"$headers"
  if [[ "${TEST_UNREADY:-false}" == true ]]; then printf '{"service":"trainlive","status":"migration_required","ready":false}' >"$body"; printf 503
  else printf '{"service":"trainlive","status":"ready","ready":true}' >"$body"; printf 200; fi;;
 *) exit 2;;
esac
MOCK
chmod 700 "$tmp/curl"
export PATH="$tmp:$PATH"
bash "$root/smoke.sh" --domain training.test.invalid
if TEST_REDIRECT=https://training.test.invalid.evil.test/ bash "$root/smoke.sh" --domain training.test.invalid; then
 echo "Foreign host redirect accepted"; exit 1
fi
if TEST_UNREADY=true bash "$root/smoke.sh" --domain training.test.invalid; then
 echo "Unready application accepted"; exit 1
fi
if bash "$root/smoke.sh" --domain 'https://training.test.invalid'; then
 echo "Malformed hostname accepted"; exit 1
fi

if TEST_MFA_MODE=missing bash "$root/smoke.sh" --domain training.test.invalid >"$tmp/missing-mfa" 2>&1; then
  echo "Expected missing local TOTP form to fail smoke" >&2; exit 1
fi
grep -q "local TOTP login form is unavailable" "$tmp/missing-mfa"
if TEST_LMS_STATUS=200 bash "$root/smoke.sh" --domain training.test.invalid >"$tmp/enabled-lms" 2>&1; then
  echo "Expected active LMS routes to fail smoke" >&2; exit 1
fi
grep -q "expected 404 at" "$tmp/enabled-lms"
echo "PASS: native smoke contract (mocked HTTP; no hosted acceptance implied)"
