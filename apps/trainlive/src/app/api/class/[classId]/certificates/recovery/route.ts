import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { classParam, guardClass, privateError, requireSameOrigin } from '@/lib/api';
import { sessionCookie, signParticipantCertificateSession } from '@/lib/auth';
import { transaction } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ classId: string }> };
const headers = { 'Cache-Control': 'private, no-store' };

const issueSchema = z
  .object({
    certificateId: z.string().uuid(),
    ttlMinutes: z.number().int().min(5).max(60).optional()
  })
  .strict();

const redeemSchema = z
  .object({
    claimToken: z.string().trim().min(32).max(128)
  })
  .strict();

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Staff-only issuance of a single-use, short-lived recovery token for an issued certificate.
export async function POST(req: NextRequest, { params }: Context) {
  const denied = requireSameOrigin(req);
  if (denied) return denied;
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  if (auth.session?.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });

  const input = issueSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'Permintaan token pemulihan tidak valid.' }, { status: 400, headers });

  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const ttlMinutes = input.data.ttlMinutes ?? 30;

  try {
    const meta = await transaction(
      { classId, staffId: auth.session.staffId },
      async db =>
        (
          await db.query(
            'SELECT trainlive.issue_certificate_claim_token($1,$2,$3,$4) AS result',
            [classId, input.data.certificateId, tokenHash, ttlMinutes]
          )
        ).rows[0].result as { tokenId: string; certificateId: string; expiresAt: string }
    );
    return NextResponse.json(
      {
        claimToken: rawToken,
        certificateId: meta.certificateId,
        expiresAt: meta.expiresAt,
        ttlMinutes
      },
      { headers }
    );
  } catch (e) {
    return privateError(e);
  }
}

// Participant post-expiry recovery: exchanges a single-use staff-issued claim token
// for a 15-minute certificate-only HttpOnly session cookie. Rate-limited & audited.
export async function PUT(req: NextRequest, { params }: Context) {
  const denied = requireSameOrigin(req);
  if (denied) return denied;
  const { classId } = await params;
  if (!classParam.safeParse(classId).success) {
    return NextResponse.json({ error: 'invalid class id' }, { status: 400, headers });
  }

  const input = redeemSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: 'Token pemulihan tidak valid.' }, { status: 400, headers });
  }

  try {
    const forwarded =
      (process.env.VERCEL === '1' ? req.headers.get('x-vercel-forwarded-for') : null) ||
      req.headers.get('x-forwarded-for');
    const clientIp = (forwarded?.split(',')[0] || req.headers.get('x-real-ip') || 'unidentified').trim();
    const secret = process.env.TRAINLIVE_JWT_SECRET || '';
    const shard = randomInt(16);
    const ipKey = createHmac('sha256', secret).update(`cert-recover-ip:${clientIp}:shard:${shard}`).digest('hex');
    const ipClassKey = createHmac('sha256', secret).update(`cert-recover-class:${clientIp}:${classId}`).digest('hex');

    const allowed = await transaction(null, async db =>
      (await db.query<{ allowed: boolean }>('SELECT trainlive.allow_join_attempt($1,$2) AS allowed', [ipKey, ipClassKey]))
        .rows[0]?.allowed
    );
    if (!allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak percobaan pemulihan sertifikat. Coba lagi beberapa menit kemudian.' },
        { status: 429, headers: { 'Retry-After': '600', 'Cache-Control': 'no-store' } }
      );
    }

    const tokenHash = sha256Hex(input.data.claimToken);
    const redeemed = await transaction(null, async db =>
      (
        await db.query('SELECT trainlive.redeem_certificate_claim_token($1,$2) AS result', [classId, tokenHash])
      ).rows[0].result as { classId: string; participantId: string; certificateId: string }
    );

    const jwt = await signParticipantCertificateSession(redeemed.classId, redeemed.participantId);
    const res = NextResponse.json(
      { ok: true, classId: redeemed.classId, certificateId: redeemed.certificateId, scope: 'certificate_only' },
      { headers }
    );
    res.cookies.set(sessionCookie(redeemed.classId), jwt, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production' || req.nextUrl.protocol === 'https:',
      sameSite: 'lax',
      path: '/',
      maxAge: 15 * 60
    });
    return res;
  } catch (e) {
    return privateError(e);
  }
}
