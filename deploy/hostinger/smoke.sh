#!/usr/bin/env bash
# Public, read-only acceptance probe. Requires valid DNS + TLS; no login needed.
set -euo pipefail
set +x
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# Native managed-hosting probe uses no private environment file or credentials.
# The legacy VPS invocation continues to read its private environment.
if [[ "${1:-}" == "--domain" && "$#" -eq 2 ]]; then
 domain="$2"
 lms_enabled=false
 local_totp=true
elif [[ "$#" -eq 0 ]]; then
 env_file="${TRAINLIVE_HOSTINGER_ENV:-$script_dir/hostinger.env}"
 [[ -f "$env_file" ]] || { echo "NO-GO: private hostinger.env not found" >&2; exit 1; }
 domain="$(sed -n 's/^TRAINLIVE_DOMAIN=//p' "$env_file" | tail -n 1 | tr -d '\r')"
 lms_enabled="$(sed -n 's/^NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=//p' "$env_file" | tail -n 1 | tr -d '\r')"
 local_totp="$(sed -n 's/^TRAINLIVE_ADMIN_LOCAL_2FA=//p' "$env_file" | tail -n 1 | tr -d '\r')"
 local_totp="${local_totp:-true}"
else
 echo "Usage: smoke.sh [--domain approved-public-domain]" >&2; exit 1
fi
command -v curl >/dev/null || { echo "NO-GO: curl missing" >&2; exit 1; }
[[ "$domain" =~ ^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$ && "$domain" != *example* ]] ||
 { echo "NO-GO: invalid public hostname" >&2; exit 1; }
base="https://$domain"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT

# Verify HTTP redirects to HTTPS.
http_code="$(curl --silent --show-error --max-time 15 --output /dev/null \
 --dump-header "$tmp/http-headers" --write-out '%{http_code}' "http://$domain/")" ||
 { echo "NO-GO: public HTTP port 80 is unreachable" >&2; exit 1; }
[[ "$http_code" == 301 || "$http_code" == 308 ]] ||
 { echo "NO-GO: expected HTTP->HTTPS redirect (301/308), got HTTP $http_code" >&2; exit 1; }
# Require the exact approved host, not a prefix that also matches a foreign host.
redirect="$(awk 'tolower($1)=="location:" {sub(/^[^:]+:[[:space:]]*/, ""); sub(/\r$/, ""); print}' "$tmp/http-headers" | tail -n 1)"
[[ "$redirect" == "https://$domain" || "$redirect" == "https://$domain/" ]] ||
 { echo "NO-GO: HTTP redirect does not target https://$domain" >&2; exit 1; }

# curl verifies the certificate and DNS by default. Do not use -k.
root_code="$(curl --silent --show-error --max-time 20 --output "$tmp/root" \
 --dump-header "$tmp/headers" --write-out '%{http_code}' "$base/")" ||
 { echo "NO-GO: public HTTPS root is unreachable or TLS invalid" >&2; exit 1; }
[[ "$root_code" == 200 ]] || { echo "NO-GO: root HTTP $root_code" >&2; exit 1; }
grep -q 'TrainLive' "$tmp/root" || { echo "NO-GO: root is not the TrainLive UI" >&2; exit 1; }
grep -qi '^content-security-policy:' "$tmp/headers" ||
 { echo "NO-GO: Content Security Policy missing" >&2; exit 1; }
grep -qi '^strict-transport-security:' "$tmp/headers" ||
 { echo "NO-GO: Strict-Transport-Security (HSTS) missing" >&2; exit 1; }
grep -qi '^x-content-type-options:[[:space:]]*nosniff' "$tmp/headers" ||
 { echo "NO-GO: X-Content-Type-Options nosniff missing" >&2; exit 1; }
grep -qi '^x-frame-options:[[:space:]]*DENY' "$tmp/headers" ||
 { echo "NO-GO: clickjacking protection missing" >&2; exit 1; }
grep -qi '^cross-origin-opener-policy:' "$tmp/headers" ||
 { echo "NO-GO: Cross-Origin-Opener-Policy missing" >&2; exit 1; }
grep -qi '^cross-origin-resource-policy:[[:space:]]*same-origin' "$tmp/headers" ||
 { echo "NO-GO: Cross-Origin-Resource-Policy same-origin missing" >&2; exit 1; }

# Standalone Super Admin login route must render cleanly.
admin_code="$(curl --silent --show-error --max-time 20 --output "$tmp/admin" \
 --write-out '%{http_code}' "$base/admin/login")" ||
 { echo "NO-GO: /admin/login unreachable" >&2; exit 1; }
[[ "$admin_code" == 200 ]] || { echo "NO-GO: /admin/login HTTP $admin_code" >&2; exit 1; }
grep -q 'Login Administrator' "$tmp/admin" ||
 { echo "NO-GO: /admin/login did not render expected TrainLive administrator page" >&2; exit 1; }

if [[ "$local_totp" == true ]]; then
 grep -q 'data-auth-mode="local-totp"' "$tmp/admin" &&
 grep -q 'id="admin-email"' "$tmp/admin" &&
 grep -q 'id="admin-password"' "$tmp/admin" ||
  { echo "NO-GO: local TOTP login form is unavailable" >&2; exit 1; }
fi

# Public certificate status lookup page must render without PII leakage.
verify_code="$(curl --silent --show-error --max-time 20 --output "$tmp/verify" \
 --write-out '%{http_code}' "$base/verify-certificate")" ||
 { echo "NO-GO: /verify-certificate unreachable" >&2; exit 1; }
[[ "$verify_code" == 200 ]] || { echo "NO-GO: /verify-certificate HTTP $verify_code" >&2; exit 1; }
grep -q 'Verifikasi Sertifikat' "$tmp/verify" ||
 { echo "NO-GO: /verify-certificate did not render expected TrainLive page" >&2; exit 1; }

# Verify default-OFF LMS gate unless explicitly enabled.
if [[ "$lms_enabled" != "true" ]]; then
 probe_class=00000000-0000-0000-0000-000000000000
 for path in "/host/$probe_class/lms" "/class/$probe_class/learn" \
             "/api/class/$probe_class/lms" "/api/class/$probe_class/learn"; do
  lms_code="$(curl --silent --show-error --max-time 20 --output /dev/null --write-out '%{http_code}' "$base$path")" ||
   { echo "NO-GO: $path check failed" >&2; exit 1; }
  [[ "$lms_code" == 404 ]] || { echo "NO-GO: expected 404 at $path, got $lms_code" >&2; exit 1; }
 done
fi

# Deep runtime health (DB role, RLS, migrations, seed and IdP configuration).
code="$(curl --silent --show-error --max-time 20 --output "$tmp/health" \
 --dump-header "$tmp/health-headers" --write-out '%{http_code}' "$base/api/health")" ||
 { echo "NO-GO: health endpoint unreachable" >&2; exit 1; }
[[ "$code" == 200 ]] || { echo "NO-GO: health HTTP $code (database, migrations, seed or IdP not ready)" >&2; exit 1; }
grep -Eq '"service"[[:space:]]*:[[:space:]]*"trainlive"' "$tmp/health" &&
grep -Eq '"status"[[:space:]]*:[[:space:]]*"ready"' "$tmp/health" &&
grep -Eq '"ready"[[:space:]]*:[[:space:]]*true' "$tmp/health" ||
 { echo "NO-GO: health response is not trainlive ready:true" >&2; exit 1; }
grep -qi '^cache-control:.*no-store' "$tmp/health-headers" ||
 { echo "NO-GO: health endpoint must not be cached" >&2; exit 1; }
echo "PASS: TrainLive HTTPS redirect, TLS, frontend, /admin/login, security headers and technical health at $base"
echo "Next: verify a real MFA staff login/logout, 25-person browser UAT, backups and owner approval before granting participant access."
