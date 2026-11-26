import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSameOrigin } from '@/lib/api';
import { sessionCookie, signStaff } from '@/lib/auth';
import { transaction } from '@/lib/db';
import {
  admin2FACookieName,
  decryptTotpSecret,
  isSecureRequest,
  verifyAdmin2FAChallenge,
  verifyTotpCode,
  type Admin2FAChallenge
} from '@/lib/admin-2fa';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const verifySchema = z.object({
  code: z.string().trim().min(6).max(12)
});

type AdminRow = {
  staff_id: string;
  class_id: string;
  display_name: string;
  password_hash: string;
  totp_secret_enc: string | null;
  totp_enabled: boolean;
  totp_last_step: string | number | null;
  failed_login_count: number;
  locked_until: string | null;
};

export async function DELETE(req: NextRequest) {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;
  const secure = isSecureRequest(req);
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(admin2FACookieName(secure), '', {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    maxAge: 0
  });
  return res;
}

export async function POST(req: NextRequest) {
  if (process.env.TRAINLIVE_ADMIN_LOCAL_2FA !== 'true') {
    return NextResponse.json({ error: 'Metode login lokal tidak aktif.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Format kode 2FA tidak valid.' }, { status: 400 });
  }

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Masukkan 6 digit kode dari aplikasi Authenticator.' },
      { status: 400 }
    );
  }

  const secure = isSecureRequest(req);
  const cookieName = admin2FACookieName(secure);
  const rawChallenge = req.cookies.get(cookieName)?.value || '';
  if (!rawChallenge) {
    return NextResponse.json(
      { error: 'Sesi verifikasi 2FA telah kedaluwarsa. Silakan masukkan email dan kata sandi kembali.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let challenge: Admin2FAChallenge;
  try {
    challenge = await verifyAdmin2FAChallenge(rawChallenge);
  } catch {
    const res = NextResponse.json(
      { error: 'Sesi verifikasi 2FA telah kedaluwarsa. Silakan login ulang.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(cookieName, '', { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 0 });
    return res;
  }

  try {
    const admin = await transaction(null, async db => {
      const res = await db.query<AdminRow>(
        'SELECT * FROM trainlive.lookup_super_admin_2fa($1)',
        [challenge.email]
      );
      return res.rows[0] ?? null;
    });

    if (!admin || admin.staff_id !== challenge.staffId || admin.class_id !== challenge.classId) {
      return NextResponse.json(
        { error: 'Akses administrator tidak valid.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (admin.locked_until && new Date(admin.locked_until).getTime() > Date.now()) {
      return NextResponse.json(
        { error: 'Akun terkunci sementara karena beberapa percobaan gagal. Silakan coba lagi dalam 15 menit.' },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (challenge.mode === 'enroll') {
      if (admin.totp_enabled || !challenge.pendingSecretEnc) {
        return NextResponse.json(
          { error: 'Status 2FA akun berubah. Silakan mulai login ulang.' },
          { status: 409, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const secret = decryptTotpSecret(challenge.pendingSecretEnc);
      const check = verifyTotpCode(secret, parsed.data.code, Date.now(), null);
      if (!check.valid) {
        await transaction(null, async db => {
          await db.query('SELECT trainlive.record_admin_2fa_failure($1,$2,$3)', [
            admin.staff_id,
            admin.class_id,
            'bad_totp_enroll'
          ]);
        });
        return NextResponse.json(
          { error: 'Kode 6 digit belum cocok. Pastikan waktu ponsel sinkron dan masukkan kode terbaru.' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const enrolled = await transaction(null, async db => {
        const r = await db.query<{ ok: boolean }>(
          'SELECT trainlive.enroll_admin_totp($1,$2,$3,$4) AS ok',
          [admin.staff_id, admin.class_id, challenge.pendingSecretEnc, check.step]
        );
        return r.rows[0]?.ok === true;
      });
      if (!enrolled) {
        return NextResponse.json(
          { error: 'Aktivasi 2FA tidak dapat diselesaikan. Silakan login ulang.' },
          { status: 409, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    } else {
      if (!admin.totp_enabled || !admin.totp_secret_enc) {
        return NextResponse.json(
          { error: '2FA belum aktif pada akun ini. Silakan mulai login ulang.' },
          { status: 409, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const secret = decryptTotpSecret(admin.totp_secret_enc);
      const lastStep = admin.totp_last_step !== null ? Number(admin.totp_last_step) : null;
      const check = verifyTotpCode(secret, parsed.data.code, Date.now(), lastStep);
      if (!check.valid) {
        await transaction(null, async db => {
          await db.query('SELECT trainlive.record_admin_2fa_failure($1,$2,$3)', [
            admin.staff_id,
            admin.class_id,
            'bad_totp'
          ]);
        });
        return NextResponse.json(
          { error: 'Kode 2FA tidak valid atau sudah digunakan. Tunggu kode 6 digit berikutnya.' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        );
      }

      const accepted = await transaction(null, async db => {
        const r = await db.query<{ ok: boolean }>(
          'SELECT trainlive.complete_admin_2fa_login($1,$2,$3) AS ok',
          [admin.staff_id, admin.class_id, check.step]
        );
        return r.rows[0]?.ok === true;
      });
      if (!accepted) {
        return NextResponse.json(
          { error: 'Kode 2FA sudah digunakan. Tunggu kode 6 digit berikutnya.' },
          { status: 401, headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const token = await signStaff(admin.class_id, admin.staff_id);
    const redirectTo = `/host/${admin.class_id}/admin`;
    const res = NextResponse.json(
      { ok: true, redirectTo },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(cookieName, '', { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 0 });
    res.cookies.set(sessionCookie(admin.class_id), token, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 3600
    });
    return res;
  } catch (err) {
    const code = (err as { code?: string })?.code || 'UNCLASSIFIED';
    console.warn('trainlive.admin.2fa_verify_failed', { code });
    return NextResponse.json(
      { error: 'Verifikasi 2FA tidak dapat diselesaikan saat ini.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
