import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardClass, privateError, requireSameOrigin } from '@/lib/api';
import { transaction } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ classId: string }> };
const headers = { 'Cache-Control': 'private, no-store' };

const schema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('record_l3'),
      participantId: z.string().uuid(),
      actionPlan: z.string().trim().min(10).max(1000),
      evidence: z.string().trim().min(10).max(1000),
      supervisorName: z.string().trim().min(2).max(160),
      rating: z.number().int().min(1).max(5)
    })
    .strict(),
  z
    .object({
      action: z.literal('verify_l3'),
      evidenceId: z.string().uuid(),
      note: z.string().trim().min(10).max(1000)
    })
    .strict(),
  z
    .object({
      action: z.literal('record_l4'),
      kpiName: z.string().trim().min(4).max(160),
      baseline: z.number().finite(),
      target: z.number().finite(),
      observed: z.number().finite(),
      unit: z.string().trim().min(1).max(40),
      period: z.string().trim().min(4).max(80),
      evidenceRef: z.string().trim().min(8).max(300)
    })
    .strict(),
  z
    .object({
      action: z.literal('verify_l4'),
      resultId: z.string().uuid(),
      note: z.string().trim().min(10).max(1000)
    })
    .strict()
]);

export async function GET(_req: Request, { params }: Context) {
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  const s = auth.session;
  if (s?.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });
  try {
    const result = await transaction({ classId, staffId: s.staffId }, async db =>
      (await db.query('SELECT trainlive.evaluation_l3_l4_register($1) AS result', [classId])).rows[0].result
    );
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

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data bukti evaluasi tidak valid.' }, { status: 400, headers });
  const d = parsed.data;
  try {
    const result = await transaction({ classId, staffId: s.staffId }, async db => {
      if (d.action === 'record_l3') {
        return {
          id: (
            await db.query('SELECT trainlive.record_behavior_evidence($1,$2,$3,$4,$5,$6) AS id', [
              classId,
              d.participantId,
              d.actionPlan,
              d.evidence,
              d.supervisorName,
              d.rating
            ])
          ).rows[0].id
        };
      }
      if (d.action === 'verify_l3') {
        await db.query('SELECT trainlive.verify_behavior_evidence($1,$2,$3)', [classId, d.evidenceId, d.note]);
        return { updated: true };
      }
      if (d.action === 'record_l4') {
        return {
          id: (
            await db.query('SELECT trainlive.record_business_result($1,$2,$3,$4,$5,$6,$7,$8) AS id', [
              classId,
              d.kpiName,
              d.baseline,
              d.target,
              d.observed,
              d.unit,
              d.period,
              d.evidenceRef
            ])
          ).rows[0].id
        };
      }
      await db.query('SELECT trainlive.verify_business_result($1,$2,$3)', [classId, d.resultId, d.note]);
      return { updated: true };
    });
    return NextResponse.json(result, { headers });
  } catch (e) {
    return privateError(e);
  }
}
