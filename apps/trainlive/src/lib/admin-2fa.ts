import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scrypt,
  scryptSync,
  timingSafeEqual
} from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const CHALLENGE_ISSUER = 'trainlive';
const CHALLENGE_AUDIENCE = 'trainlive-admin-2fa-challenge';

export const ADMIN_2FA_COOKIE_SECURE = '__Host-trainlive-admin-2fa';
export const ADMIN_2FA_COOKIE_DEV = 'trainlive-admin-2fa';

export type Admin2FAChallenge = {
  staffId: string;
  classId: string;
  email: string;
  mode: 'verify' | 'enroll';
  pendingSecretEnc?: string;
};

function jwtSecretBytes(): Uint8Array {
  const secret = process.env.TRAINLIVE_JWT_SECRET || '';
  if (new TextEncoder().encode(secret).length < 32) {
    throw new Error('TRAINLIVE_JWT_SECRET must be configured (at least 32 bytes)');
  }
  return new TextEncoder().encode(secret);
}

function totpEncryptionKey(): Buffer {
  const secret = process.env.TRAINLIVE_JWT_SECRET || '';
  if (Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('TRAINLIVE_JWT_SECRET must be configured (at least 32 bytes)');
  }
  return createHmac('sha256', secret).update('trainlive-admin-totp-v1').digest();
}

export function admin2FACookieName(isSecure: boolean): string {
  return isSecure ? ADMIN_2FA_COOKIE_SECURE : ADMIN_2FA_COOKIE_DEV;
}

export function isSecureRequest(req: Request): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  if (req.headers.get('x-forwarded-proto') === 'https') return true;
  try {
    return new URL(req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

// --- Password Hashing (scrypt) ---
export function hashPassword(plain: string): string {
  const N = 16384;
  const r = 8;
  const p = 1;
  const salt = randomBytes(16);
  const derived = scryptSync(plain, salt, 64, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (!plain || !stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || N < 1024 || N > 131072) {
    return false;
  }
  try {
    const salt = Buffer.from(parts[4], 'hex');
    const expected = Buffer.from(parts[5], 'hex');
    if (salt.length < 16 || expected.length !== 64) return false;
    const actual = await new Promise<Buffer>((resolve, reject) => {
      scrypt(plain, salt, 64, { N, r, p }, (error, key) => {
        if (error) reject(error);
        else resolve(key);
      });
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// --- RFC 4648 Base32 ---
export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid Base32 secret');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

// --- AES-256-GCM Secret Storage ---
export function encryptTotpSecret(base32Secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', totpEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(base32Secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptTotpSecret(encoded: string): string {
  const parts = encoded.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Invalid encrypted TOTP payload');
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const ciphertext = Buffer.from(parts[3], 'base64url');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('Invalid TOTP cipher metadata');
  const decipher = createDecipheriv('aes-256-gcm', totpEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

// --- RFC 6238 TOTP (SHA-1, 6 digits, 30s) ---
export function generateTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function totpStepForTime(nowMs = Date.now()): number {
  return Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
}

export function totpCodeForStep(base32Secret: string, step: number): string {
  const key = decodeBase32(base32Secret);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

export function verifyTotpCode(
  base32Secret: string,
  rawCode: string,
  nowMs = Date.now(),
  lastStep: number | null = null,
  window = 1
): { valid: true; step: number } | { valid: false } {
  const code = rawCode.replace(/[\s-]+/g, '');
  if (!/^\d{6}$/.test(code)) return { valid: false };
  const currentStep = totpStepForTime(nowMs);
  const codeBuf = Buffer.from(code, 'utf8');
  for (let delta = -window; delta <= window; delta++) {
    const candidateStep = currentStep + delta;
    if (candidateStep <= 0) continue;
    if (lastStep !== null && candidateStep <= lastStep) continue;
    const expected = Buffer.from(totpCodeForStep(base32Secret, candidateStep), 'utf8');
    if (timingSafeEqual(codeBuf, expected)) {
      return { valid: true, step: candidateStep };
    }
  }
  return { valid: false };
}

export function formatManualKey(base32Secret: string): string {
  return base32Secret.replace(/(.{4})/g, '$1 ').trim();
}

export function buildOtpAuthUri(email: string, base32Secret: string, issuer = 'TrainLive'): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(email)}`;
  const params = new URLSearchParams({
    secret: base32Secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS)
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// --- Pre-Auth 2FA Challenge Token (5 minutes) ---
export async function signAdmin2FAChallenge(challenge: Admin2FAChallenge): Promise<string> {
  return new SignJWT({ ...challenge })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(CHALLENGE_ISSUER)
    .setAudience(CHALLENGE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(jwtSecretBytes());
}

export async function verifyAdmin2FAChallenge(token: string): Promise<Admin2FAChallenge> {
  const { payload } = await jwtVerify(token, jwtSecretBytes(), {
    issuer: CHALLENGE_ISSUER,
    audience: CHALLENGE_AUDIENCE,
    algorithms: ['HS256']
  });
  if (
    typeof payload.staffId !== 'string' ||
    typeof payload.classId !== 'string' ||
    typeof payload.email !== 'string' ||
    (payload.mode !== 'verify' && payload.mode !== 'enroll')
  ) {
    throw new Error('Invalid 2FA challenge payload');
  }
  return {
    staffId: payload.staffId,
    classId: payload.classId,
    email: payload.email,
    mode: payload.mode,
    pendingSecretEnc: typeof payload.pendingSecretEnc === 'string' ? payload.pendingSecretEnc : undefined
  };
}
