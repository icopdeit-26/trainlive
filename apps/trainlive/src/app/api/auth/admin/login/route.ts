import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { z } from 'zod';
import { requireSameOrigin } from '@/lib/api';
import { transaction } from '@/lib/db';
import {
  admin2FACookieName,
  buildOtpAuthUri,
  encryptTotpSecret,
  formatManualKey,
  generateTotpSecret,
  isSecureRequest,
  signAdmin2FAChallenge,
  verifyPassword
} from '@/lib/admin-2fa';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Leave worker threads available for other requests during password verification.
const MAX_ACTIVE_LOGINS = 2;
let activeLogins = 0;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200)
});

// Constant-time dummy scrypt hash used when an email is not found so response
// timing does not reveal whether an administrator email is provisioned.
const DUMMY_HASH =
  'scrypt$16384$8$1$000102030405060708090a0b0c0d0e0f$' +
  '0000000000000000000000000000000000000000000000000000000000000000' +
  '0000000000000000000000000000000000000000000000000000000000000000';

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
    return NextResponse.json({ error: 'Format permintaan tidak valid.' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Masukkan email administrator dan kata sandi yang valid.' },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;
  const secure = isSecureRequest(req);
  const cookieName = admin2FACookieName(secure);

  if (activeLogins >= MAX_ACTIVE_LOGINS) {
    return NextResponse.json(
      { error: 'Layanan login sedang sibuk. Silakan coba lagi.' },
      { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '2' } }
    );
  }
  activeLogins += 1;
  try {
    const admin = await transaction(null, async db => {
      const res = await db.query<AdminRow>(
        'SELECT * FROM trainlive.lookup_super_admin_2fa($1)',
        [email]
      );
      return res.rows[0] ?? null;
    });

    if (!admin) {
      await verifyPassword(password, DUMMY_HASH);
      return NextResponse.json(
        { error: 'Email atau kata sandi administrator tidak valid.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (admin.locked_until && new Date(admin.locked_until).getTime() > Date.now()) {
      return NextResponse.json(
        { error: 'Akun terkunci sementara karena beberapa percobaan gagal. Silakan coba lagi dalam 15 menit.' },
        { status: 429, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (!(await verifyPassword(password, admin.password_hash))) {
      await transaction(null, async db => {
        await db.query('SELECT trainlive.record_admin_2fa_failure($1,$2,$3)', [
          admin.staff_id,
          admin.class_id,
          'bad_password'
        ]);
      });
      return NextResponse.json(
        { error: 'Email atau kata sandi administrator tidak valid.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (admin.totp_enabled && admin.totp_secret_enc) {
      const challengeToken = await signAdmin2FAChallenge({
        staffId: admin.staff_id,
        classId: admin.class_id,
        email,
        mode: 'verify'
      });
      const res = NextResponse.json(
        { step: 'verify', email, displayName: admin.display_name },
        { headers: { 'Cache-Control': 'no-store' } }
      );
      res.cookies.set(cookieName, challengeToken, {
        httpOnly: true,
        secure,
        sameSite: 'lax',
        path: '/',
        maxAge: 300
      });
      return res;
    }

    // First-time 2FA enrollment: generate secret, encrypt into signed HttpOnly challenge cookie,
    // and return an offline data-URL QR image (no external third-party QR services).
    const secret = generateTotpSecret();
    const pendingSecretEnc = encryptTotpSecret(secret);
    const otpauthUri = buildOtpAuthUri(email, secret, 'TrainLive Admin');
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0b2338', light: '#ffffff' }
    });

    const challengeToken = await signAdmin2FAChallenge({
      staffId: admin.staff_id,
      classId: admin.class_id,
      email,
      mode: 'enroll',
      pendingSecretEnc
    });

    const res = NextResponse.json(
      {
        step: 'enroll',
        email,
        displayName: admin.display_name,
        qrDataUrl,
        manualKey: formatManualKey(secret)
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
    res.cookies.set(cookieName, challengeToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: 300
    });
    return res;
  } catch (err) {
    const code = (err as { code?: string })?.code || 'UNCLASSIFIED';
    console.warn('trainlive.admin.2fa_login_failed', { code });
    return NextResponse.json(
      { error: 'Layanan login administrator sedang tidak tersedia. Pastikan migrasi 2FA dan basis data aktif.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  } finally {
    activeLogins -= 1;
  }
}
