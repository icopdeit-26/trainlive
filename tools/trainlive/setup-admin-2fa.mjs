#!/usr/bin/env node
// Trusted operator only; DO NOT expose as a public API or run using the web role.
// Provisions or resets password / TOTP 2FA enrollment for an ALREADY-approved Super Admin.
//
// Usage (password read from a protected pipe, never argv):
//   node tools/trainlive/setup-admin-2fa.mjs CLASS_UUID admin@domain.id --password-stdin
//   node tools/trainlive/setup-admin-2fa.mjs CLASS_UUID admin@domain.id --reset-2fa
import { randomBytes, scryptSync } from 'node:crypto';
import { createPgClient } from './pg-client.mjs';

const [classId, emailRaw, mode, ...extra] = process.argv.slice(2);
if (!classId || !emailRaw || extra.length || !['--password-stdin','--reset-2fa'].includes(mode)) {
  throw Error('Usage: setup-admin-2fa.mjs CLASS_UUID EMAIL --password-stdin | --reset-2fa; never pass a password as an argument');
}
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(classId)) throw Error('Invalid class UUID');
const email = emailRaw.trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Invalid administrator email');
if (!process.env.DATABASE_URL_ADMIN) throw Error('DATABASE_URL_ADMIN required');
const isReset2FA = mode === '--reset-2fa';

async function readPassword() {
  if (process.stdin.isTTY) throw Error('Use a protected pipe; direct terminal input may echo');
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (Buffer.byteLength(input, 'utf8') > 1026) throw Error('Password input too long');
  }
  const password = input.replace(/\r?\n$/, '');
  if (/[\r\n\u0000]/.test(password) || Array.from(password).length < 12 || Buffer.byteLength(password,'utf8') > 1024)
    throw Error('Provide exactly one password of at least 12 characters and at most 1024 bytes');
  return password;
}
const password = isReset2FA ? null : await readPassword();

function hashPassword(plain) {
  const N = 16384;
  const r = 8;
  const p = 1;
  const salt = randomBytes(16);
  const derived = scryptSync(plain, salt, 64, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

const db = await createPgClient('DATABASE_URL_ADMIN', 'trainlive-setup-admin-2fa');
await db.connect();
try {
  await db.query('BEGIN');
  const existing = await db.query(
    `SELECT u.id FROM trainlive.staff_user u
     JOIN trainlive.class_staff s ON s.user_id = u.id
     WHERE lower(u.email) = $1
       AND u.is_super_admin IS TRUE
       AND s.class_id = $2
       AND s.role = 'facilitator'
     FOR UPDATE OF u`,
    [email, classId]
  );
  if (existing.rowCount !== 1) {
    throw Error('Approved Super Admin facilitator not found on this class. Run assign-staff.mjs and promote-admin.mjs first.');
  }
  const staffId = existing.rows[0].id;

  if (isReset2FA) {
    await db.query(
      `UPDATE trainlive.staff_user
       SET totp_secret_enc = NULL, totp_enabled = false, totp_last_step = NULL,
           failed_login_count = 0, locked_until = NULL
       WHERE id = $1`,
      [staffId]
    );
    await db.query(
      `INSERT INTO trainlive.audit_log(actor_id, actor_role, class_id, action, target, payload_json)
       VALUES ($1, 'operator', $2, 'staff.reset_admin_2fa', 'staff_user',
               jsonb_build_object('approved_by', 'operator'))`,
      [staffId, classId]
    );
    await db.query('COMMIT');
    console.info('Admin 2FA device reset. Next login on /admin/login will show a fresh QR code.');
  } else {
    const hash = hashPassword(password);
    await db.query(
      `UPDATE trainlive.staff_user
       SET password_hash = $2, failed_login_count = 0, locked_until = NULL
       WHERE id = $1`,
      [staffId, hash]
    );
    await db.query(
      `INSERT INTO trainlive.audit_log(actor_id, actor_role, class_id, action, target, payload_json)
       VALUES ($1, 'operator', $2, 'staff.set_admin_password', 'staff_user',
               jsonb_build_object('approved_by', 'operator', 'method', 'scrypt_2fa'))`,
      [staffId, classId]
    );
    await db.query('COMMIT');
    console.info('Admin password provisioned for /admin/login (2FA TOTP required on login). No secret emitted.');
  }
} catch (err) {
  await db.query('ROLLBACK');
  throw err;
} finally {
  await db.end();
}
