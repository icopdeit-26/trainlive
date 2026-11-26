import { NextResponse } from 'next/server';
import { guardClass, privateError } from '@/lib/api';
import { transaction } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const auth = await guardClass(classId, 'participant', { allowCertificateOnly: true });
  if (auth.response) return auth.response;
  const s = auth.session;
  if (s?.kind !== 'participant') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    const result = await transaction(
      { classId, participantId: s.participantId },
      async db => (await db.query('SELECT trainlive.own_certificates($1) AS result', [classId])).rows[0].result
    );
    return NextResponse.json(
      { ...result, sessionScope: s.scope },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (e) {
    return privateError(e);
  }
}
