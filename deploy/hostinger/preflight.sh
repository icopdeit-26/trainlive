#!/usr/bin/env bash
# Read-only VPS readiness gate. Never print the resolved Compose environment.
set -euo pipefail
set +x
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/../.." && pwd)"
env_file="${TRAINLIVE_HOSTINGER_ENV:-$script_dir/hostinger.env}"
check_dns=false
release_check=false
staging_check=false
for arg in "$@"; do
 case "$arg" in
  --check-dns) check_dns=true ;;
  --release-check) release_check=true; check_dns=true ;;
  --staging-check) staging_check=true; release_check=true; check_dns=true ;;
  *) echo "Usage: bash deploy/hostinger/preflight.sh [--check-dns] [--release-check|--staging-check]" >&2; exit 2 ;;
 esac
done

die() { printf 'NO-GO: %s\n' "$1" >&2; exit 1; }
note() { printf 'CHECK: %s\n' "$1"; }
command -v docker >/dev/null || die "Install Docker Engine on the VPS"
docker compose version >/dev/null 2>&1 || die "Install Docker Compose plugin"
docker info >/dev/null 2>&1 || die "Docker daemon is not available to this operator"
command -v curl >/dev/null || die "Install curl"
[[ -f "$env_file" && ! -L "$env_file" ]] || die "Create a regular private hostinger.env from hostinger.env.example"
permission="$(stat -c %a "$env_file")"
[[ "$permission" =~ ^[0-7]{3,4}$ ]] || die "Cannot evaluate permissions on hostinger.env"
(( (8#$permission & 077) == 0 )) || die "Restrict hostinger.env permissions: chmod 600 (or 400)"
read_var() { sed -n "s/^$1=//p" "$env_file" | tail -n 1 | tr -d '\r'; }
owner="$(read_var POSTGRES_PASSWORD)"
runtime="$(read_var TRAINLIVE_APP_DB_PASSWORD)"
jwt="$(read_var TRAINLIVE_JWT_SECRET)"
domain="$(read_var TRAINLIVE_DOMAIN)"
local_2fa="$(read_var TRAINLIVE_ADMIN_LOCAL_2FA)"
issuer="$(read_var TRAINLIVE_OIDC_ISSUER)"
client="$(read_var TRAINLIVE_OIDC_CLIENT_ID)"
client_secret="$(read_var TRAINLIVE_OIDC_CLIENT_SECRET)"
token_auth="$(read_var TRAINLIVE_OIDC_TOKEN_AUTH)"
domains="$(read_var TRAINLIVE_OIDC_ALLOWED_EMAIL_DOMAINS)"
pool_max="$(read_var TRAINLIVE_DB_POOL_MAX)"
[[ "$owner" =~ ^[0-9a-f]{64}$ && "$runtime" =~ ^[0-9a-f]{64}$ && "$owner" != "$runtime" ]] ||
 die "Set two different 64-hex PostgreSQL passwords with openssl rand -hex 32"
[[ "$jwt" =~ ^[0-9a-f]{64}$ && "$jwt" != "$owner" && "$jwt" != "$runtime" ]] ||
 die "Set a third independent 64-hex JWT signing secret"
[[ "$domain" =~ ^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$ && "$domain" != *example* && "$domain" != *localhost* ]] ||
 die "Set a real hostname such as trainlive.rtiinstitute.id"

oidc_partial=false
if [[ -n "$issuer" || -n "$client" || -n "$domains" ]]; then oidc_partial=true; fi

if [[ "$local_2fa" != "true" && "$oidc_partial" != true ]]; then
 die "Enable TRAINLIVE_ADMIN_LOCAL_2FA=true (standalone 2FA) OR configure a real HTTPS OIDC IdP"
fi

if [[ "$oidc_partial" == true || "$local_2fa" != "true" ]]; then
 [[ "$issuer" == https://* && "$issuer" != *example.* && "$issuer" != *localhost* &&
    "$client" != "" && "$client" != *REPLACE* &&
    "$domains" != "" && "$domains" != *example.* && "$domains" != *REPLACE* ]] ||
  die "Configure a real HTTPS OIDC issuer, client ID and approved email domains"
 [[ "$domains" =~ ^[a-z0-9.-]+(\.[a-z]{2,})(,[a-z0-9.-]+(\.[a-z]{2,}))*$ ]] ||
  die "Allowed email domains must be a comma-separated list of real domains"
 issuer_no_slash="${issuer%/}"
 if [[ "$issuer_no_slash" == *.auth0.com && -z "$client_secret" ]]; then
  die "Auth0 Regular Web Applications require TRAINLIVE_OIDC_CLIENT_SECRET"
 fi
fi

if [[ -n "$token_auth" && "$token_auth" != "client_secret_post" && "$token_auth" != "client_secret_basic" ]]; then
 die "TRAINLIVE_OIDC_TOKEN_AUTH must be client_secret_post or client_secret_basic"
fi
if [[ -n "$pool_max" ]]; then
 [[ "$pool_max" =~ ^[0-9]+$ ]] && (( pool_max >= 1 && pool_max <= 50 )) ||
  die "TRAINLIVE_DB_POOL_MAX must be an integer between 1 and 50"
fi
lms_enabled="$(read_var NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED)"
if [[ -n "$lms_enabled" && "$lms_enabled" != "false" && "$lms_enabled" != "true" ]]; then
 die "NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED must be false or true"
fi
if [[ "$lms_enabled" == "true" ]]; then
 note "WARNING: NEXT_PUBLIC_TRAINLIVE_LMS_ENABLED=true requires separate PH21 LMS release approval"
fi
backup_days="$(read_var TRAINLIVE_BACKUP_RETENTION_DAYS)"
if [[ -n "$backup_days" ]]; then
 [[ "$backup_days" =~ ^[0-9]+$ ]] && (( backup_days >= 1 )) ||
  die "TRAINLIVE_BACKUP_RETENTION_DAYS must be a positive integer"
fi
enc_mode="$(read_var TRAINLIVE_BACKUP_ENCRYPTION)"
enc_mode="${enc_mode:-none}"
case "$enc_mode" in
 none|age|gpg) ;;
 *) die "TRAINLIVE_BACKUP_ENCRYPTION must be none, age or gpg" ;;
esac
age_rec="$(read_var TRAINLIVE_BACKUP_AGE_RECIPIENT)"
gpg_rec="$(read_var TRAINLIVE_BACKUP_GPG_RECIPIENT)"
offsite_tgt="$(read_var TRAINLIVE_BACKUP_OFFSITE_TARGET)"
if [[ -n "$offsite_tgt" && "$enc_mode" == "none" ]]; then
 die "Refusing offsite backup configuration without encryption (set TRAINLIVE_BACKUP_ENCRYPTION=age or gpg)"
fi
if [[ "$enc_mode" == "age" && -z "$age_rec" ]]; then
 die "TRAINLIVE_BACKUP_AGE_RECIPIENT is required when TRAINLIVE_BACKUP_ENCRYPTION=age"
fi
if [[ "$enc_mode" == "gpg" && -z "$gpg_rec" ]]; then
 die "TRAINLIVE_BACKUP_GPG_RECIPIENT is required when TRAINLIVE_BACKUP_ENCRYPTION=gpg"
fi
if [[ "$release_check" == true ]]; then
 [[ "$lms_enabled" == "false" ]] || die "Release requires explicit LMS=false"
 [[ "$enc_mode" != "none" && -n "$offsite_tgt" ]] || die "Release requires encrypted offsite backup configuration"
 [[ -n "$(read_var TRAINLIVE_EXPECTED_VPS_IPV4)" ]] || die "Release requires approved VPS IPv4"
fi
if [[ "$staging_check" == true ]]; then
 [[ "$domain" == "staging-trainlive.rtiinstitute.id" ]] || die "Staging hostname must be staging-trainlive.rtiinstitute.id"
fi
proxy_mode="$(read_var TRAINLIVE_HOSTINGER_PROXY_MODE)"
proxy_mode="${proxy_mode:-bundled}"
compose_files=(-f "$script_dir/compose.yaml")
case "$proxy_mode" in
 bundled) ;;
 shared) compose_files+=(-f "$script_dir/compose.shared-proxy.yaml") ;;
 *) die "Proxy mode must be bundled or shared" ;;
esac
(
 cd "$repo_root"
 docker compose --env-file "$env_file" "${compose_files[@]}" config --quiet >/dev/null
) || die "Invalid private Docker Compose configuration"
if [[ "$local_2fa" == "true" && "$oidc_partial" != true ]]; then
 note "Secrets, DNS hostname, Standalone Admin 2FA mode and Compose configuration are valid"
else
 note "Secrets, DNS hostname, OIDC SSO field shape and Compose configuration are valid"
fi
[[ -d /proc ]] && command -v free >/dev/null && {
 ram_mb="$(free -m | awk '/^Mem:/ {print $2}')"
 if [[ "$ram_mb" =~ ^[0-9]+$ ]] && (( ram_mb < 4096 )); then
  note "WARNING: Under 4 GiB RAM (${ram_mb} MiB); configure swap and verify memory sizing before load testing"
 fi
}
command -v df >/dev/null && {
 free_mb="$(df -Pm "$repo_root" | awk 'NR==2 {print $4}')"
 if [[ "$free_mb" =~ ^[0-9]+$ ]] && (( free_mb < 5120 )); then
  note "WARNING: Under 5 GiB free disk (${free_mb} MiB); ensure space for container images, PostgreSQL WAL and backups"
 fi
}
if [[ "$check_dns" == true ]]; then
 command -v getent >/dev/null || die "DNS check requires getent"
 resolved="$(getent ahostsv4 "$domain" | awk 'NR==1 {print $1}')" || true
 [[ -n "$resolved" ]] || die "Domain does not resolve to an IPv4 address yet"
 expected="$(read_var TRAINLIVE_EXPECTED_VPS_IPV4)"
 if [[ -n "$expected" && "$resolved" != "$expected" ]]; then
  die "DNS does not resolve to the approved VPS IPv4"
 fi
 note "Domain DNS resolves to $resolved. Independently confirm it points to YOUR VPS, not another server"
fi
note "PASS: environment, secrets and Compose configuration satisfy Hostinger preflight checks"
note "This is not a production go-live certificate; admin 2FA login, restore drill, UAT and privacy approval remain mandatory"
