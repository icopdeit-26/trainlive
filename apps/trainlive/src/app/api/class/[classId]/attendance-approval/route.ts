import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardClass, privateError, requireSameOrigin } from '@/lib/api';
import { transaction } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ classId: string }> };
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('submit'), participantId: z.string().uuid(), evidence: z.string().trim().min(10).max(1000) }).strict(),
  z.object({ action: z.literal('approved'), participantId: z.string().uuid(), note: z.string().trim().min(10).max(1000) }).strict(),
  z.object({ action: z.literal('rejected'), participantId: z.string().uuid(), note: z.string().trim().min(10).max(1000) }).strict()
]);
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(_req: Request, { params }: Context) {
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  const s = auth.session;
  if (s?.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });
  try {
    const result = await transaction({ classId, staffId: s.staffId }, async db => {
      const register = (await db.query('SELECT trainlive.attendance_approval_register($1) AS result', [classId])).rows[0].result;
      const history = (await db.query('SELECT trainlive.attendance_approval_history_list($1, NULL) AS history', [classId])).rows[0].history;
      return { ...register, history };
    });
    return NextResponse.json(result, { headers });
  } catch (e) {
    return privateError(e);
  }
}

export async function POST(req: Request, { params }: Context) {
  const denied = requireSameOrigin(req);
  if (denied) return denied;
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  const s = auth.session;
  if (s?.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'invalid input' }, { status: 400, headers });
  const d = input.data;
  try {
    await transaction({ classId, staffId: s.staffId }, async db => {
      if (d.action === 'submit') {
        await db.query('SELECT trainlive.submit_attendance_approval($1,$2,$3)', [classId, d.participantId, d.evidence]);
      } else {
        await db.query('SELECT trainlive.decide_attendance_approval($1,$2,$3,$4)', [classId, d.participantId, d.action, d.note]);
      }
    });
    return NextResponse.json({ updated: true }, { headers });
  } catch (e) {
    return privateError(e);
  }
}
