// Unit tests for Admin local Email + Password + TOTP 2FA crypto and challenge tokens.
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import {
  buildOtpAuthUri,
  decodeBase32,
  decryptTotpSecret,
  encodeBase32,
  encryptTotpSecret,
  formatManualKey,
  generateTotpSecret,
  hashPassword,
  signAdmin2FAChallenge,
  totpCodeForStep,
  totpStepForTime,
  verifyAdmin2FAChallenge,
  verifyPassword,
  verifyTotpCode
} from '../src/lib/admin-2fa.ts';

process.env.TRAINLIVE_JWT_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';

// 1. Password hashing & verification (scrypt)
const pwHash = hashPassword('RtiAdmin!2026#Secure');
assert.ok(pwHash.startsWith('scrypt$16384$8$1$'), 'scrypt format expected');
assert.equal(await verifyPassword('RtiAdmin!2026#Secure', pwHash), true, 'valid password must pass');
assert.equal(await verifyPassword('wrong-password', pwHash), false, 'wrong password must fail');
const tamperedHash = pwHash.slice(0, -2) + (pwHash.endsWith('00') ? 'ff' : '00');
assert.equal(await verifyPassword('RtiAdmin!2026#Secure', tamperedHash), false, 'tampered hash must fail');

// 2. RFC 4648 Base32 round-trip + known vector
const rfcSecretRaw = Buffer.from('12345678901234567890', 'ascii');
const rfcBase32 = encodeBase32(rfcSecretRaw);
assert.equal(rfcBase32, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
assert.deepEqual(decodeBase32(rfcBase32), rfcSecretRaw);

// 3. RFC 6238 SHA-1 TOTP test vector (t = 59s -> step 1 -> 94287082 -> 6-digit 287082)
assert.equal(totpCodeForStep(rfcBase32, 1), '287082', 'RFC 6238 SHA-1 vector at t=59s');
// t = 1111111109s -> step 37037036 -> 07081804 -> 6-digit 081804
assert.equal(totpCodeForStep(rfcBase32, Math.floor(1111111109 / 30)), '081804', 'RFC 6238 SHA-1 vector at t=1111111109s');

// 4. Secret encryption (AES-256-GCM) + tamper rejection
const secret = generateTotpSecret();
assert.equal(secret.length, 32, '160-bit Base32 secret should be 32 chars');
assert.equal(formatManualKey(secret).split(' ').length, 8);
const encrypted = encryptTotpSecret(secret);
assert.equal(decryptTotpSecret(encrypted), secret, 'AES-GCM round-trip must preserve TOTP secret');
const tamperedEnc = encrypted.slice(0, -2) + (encrypted.endsWith('AA') ? 'BB' : 'AA');
assert.throws(() => decryptTotpSecret(tamperedEnc), 'tampered ciphertext must fail');

// 5. TOTP verification: current window, ±1 skew, out-of-window, replay prevention
const nowMs = 1730000000000;
const curStep = totpStepForTime(nowMs);
const curCode = totpCodeForStep(secret, curStep);
const prevCode = totpCodeForStep(secret, curStep - 1);
const oldCode = totpCodeForStep(secret, curStep - 2);

const okNow = verifyTotpCode(secret, curCode, nowMs, null);
assert.equal(okNow.valid, true);
assert.equal(okNow.valid && okNow.step, curStep);

const okPrev = verifyTotpCode(secret, prevCode, nowMs, null);
assert.equal(okPrev.valid, true);
assert.equal(okPrev.valid && okPrev.step, curStep - 1);

assert.equal(verifyTotpCode(secret, oldCode, nowMs, null).valid, false, 'step -2 must be rejected');
assert.equal(verifyTotpCode(secret, curCode, nowMs, curStep).valid, false, 'replayed step must be rejected');
assert.equal(verifyTotpCode(secret, prevCode, nowMs, curStep).valid, false, 'earlier step after login must be rejected');
assert.equal(verifyTotpCode(secret, '12345', nowMs, null).valid, false, 'short code must be rejected');

// 6. otpauth URI + offline PNG data-URL QR code
const uri = buildOtpAuthUri('admin@rtiinstitute.id', secret, 'TrainLive Admin');
assert.ok(uri.startsWith('otpauth://totp/TrainLive%20Admin:admin%40rtiinstitute.id?'));
assert.ok(uri.includes('secret=' + secret));
const qr = await QRCode.toDataURL(uri, { width: 220, margin: 1 });
assert.ok(qr.startsWith('data:image/png;base64,'), 'QR must be an offline data URL');

// 7. Signed 2FA challenge JWT round-trip + tamper rejection
const challengeJwt = await signAdmin2FAChallenge({
  staffId: '11111111-1111-4111-8111-111111111111',
  classId: '22222222-2222-4222-8222-222222222222',
  email: 'admin@rtiinstitute.id',
  mode: 'enroll',
  pendingSecretEnc: encrypted
});
const decoded = await verifyAdmin2FAChallenge(challengeJwt);
assert.equal(decoded.email, 'admin@rtiinstitute.id');
assert.equal(decoded.mode, 'enroll');
assert.equal(decoded.pendingSecretEnc, encrypted);
await assert.rejects(() => verifyAdmin2FAChallenge(challengeJwt + 'x'));

console.log('PASS: admin 2FA scrypt, RFC 6238 TOTP, replay protection, AES-GCM encryption, offline QR, and challenge JWT');

function exact(id,actual){console.log('UAT_EXACT '+JSON.stringify({id,status:'PASS',actual,scope:'isolated unit assertion',sha:process.env.GITHUB_SHA||'local',run:process.env.GITHUB_RUN_ID||'local'}));}
exact("UAT-AUTH-003","Valid scrypt password accepted; wrong and tampered hash rejected");
exact("UAT-AUTH-004","RFC 6238 vectors and current-window verification accepted");
exact("UAT-AUTH-005","Repeated and earlier TOTP steps rejected");
exact("UAT-AUTH-006","AES-GCM round-trip and tampered ciphertext rejection");
