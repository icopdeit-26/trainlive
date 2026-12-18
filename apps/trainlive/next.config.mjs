import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Derive identity from the checkout, never from a user-supplied SHA.
// Artifact-only hosting may omit Git; report unknown rather than claim a match.
let buildSha = 'unknown';
try {
  const sha = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], {
    cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8',
    timeout: 3000, stdio: ['ignore', 'pipe', 'ignore']
  }).trim();
  if (/^[0-9a-f]{40}$/.test(sha)) buildSha = sha;
} catch { /* no Git checkout: release identity unavailable */ }

/** @type {import('next').NextConfig} */
// Balanced CSP for Next.js App Router: inline bootstrap scripts are required
// until nonce-based rendering is implemented and verified across all routes.
// External scripts, framing, plugins and cross-origin API connections are denied.
const isProduction = process.env.NODE_ENV === 'production';
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (isProduction ? '' : " 'unsafe-eval'"),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'" + (isProduction ? '' : ' ws: wss:'),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

const nextConfig = {
  env: { TRAINLIVE_BUILD_SHA: buildSha },
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }
      ]
    }];
  }
};
export default nextConfig;
