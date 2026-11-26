import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardClass, privateError, requireSameOrigin } from '@/lib/api';
import { transaction } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ classId: string }> };
const headers = { 'Cache-Control': 'private, no-store' };
const ref = z.string().trim().min(8).max(160);

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000),
  size: z.coerce.number().int().min(1).max(100),
  status: z.enum(['all', 'received', 'verified', 'approved', 'rejected', 'completed']),
  kind: z.enum(['all', 'access', 'correction', 'erasure', 'restriction', 'withdrawal', 'portability', 'objection', 'other']),
  search: z.string().trim().max(120),
  overdueOnly: z.enum(['true', 'false']),
  participantPage: z.coerce.number().int().min(1).max(1000000),
  participantSearch: z.string().trim().max(100)
});

const schema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('create'),
      participantId: z.string().uuid(),
      kind: z.enum(['access', 'correction', 'erasure', 'restriction', 'withdrawal', 'portability', 'objection', 'other']),
      reference: ref,
      dueAt: z.string().datetime({ offset: true })
    })
    .strict(),
  z.object({ action: z.enum(['verify', 'approve', 'reject', 'complete']), requestId: z.string().uuid(), reference: ref }).strict()
]);

export async function GET(req: Request, { params }: Context) {
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  const s = auth.session;
  if (s?.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403, headers });

  const q = new URL(req.url).searchParams;
  const parsed = querySchema.safeParse({
    page: q.get('page') ?? '1',
    size: q.get('size') ?? '25',
    status: q.get('status') ?? 'all',
    kind: q.get('kind') ?? 'all',
    search: q.get('search') ?? '',
    overdueOnly: q.get('overdueOnly') ?? 'false',
    participantPage: q.get('participantPage') ?? '1',
    participantSearch: q.get('participantSearch') ?? ''
  });
  if (!parsed.success) return NextResponse.json({ error: 'invalid query parameters' }, { status: 400, headers });

  const p = parsed.data;
  try {
    const result = await transaction({ classId, staffId: s.staffId }, async db => {
      const m = (
        await db.query('SELECT trainlive.privacy_subject_request_register_query($1,$2,$3,$4,$5,$6,$7) AS result', [
          classId,
          p.page,
          p.size,
          p.status,
          p.kind,
          p.search,
          p.overdueOnly === 'true'
        ])
      ).rows[0].result;

      const participantTotal = m.canWrite
        ? Number(
            (
              await db.query(
                `SELECT count(*) AS total FROM trainlive.participant
                 WHERE class_id=$1 AND ($2='' OR strpos(lower(display_name), lower($2))>0)`,
                [classId, p.participantSearch]
              )
            ).rows[0].total
          )
        : 0;
      const participants = m.canWrite
        ? (
            await db.query(
              `SELECT id,display_name AS name FROM trainlive.participant
               WHERE class_id=$1 AND ($2='' OR strpos(lower(display_name), lower($2))>0)
               ORDER BY display_name,id LIMIT 100 OFFSET $3`,
              [classId, p.participantSearch, (p.participantPage - 1) * 100]
            )
          ).rows
        : [];
      return {
        ...m,
        participants,
        participantTotal,
        participantPage: p.participantPage,
        participantPageSize: 100
      };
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
  if (!input.success) return NextResponse.json({ error: 'invalid request' }, { status: 400, headers });
  const d = input.data;
  try {
    const result = await transaction({ classId, staffId: s.staffId }, async db => {
      if (d.action === 'create') {
        return {
          id: (
            await db.query('SELECT trainlive.create_privacy_subject_request($1,$2,$3,$4,$5::timestamptz) AS id', [
              classId,
              d.participantId,
              d.kind,
              d.reference,
              d.dueAt
            ])
          ).rows[0].id
        };
      }
      await db.query('SELECT trainlive.transition_privacy_subject_request($1,$2,$3,$4)', [
        classId,
        d.requestId,
        d.action,
        d.reference
      ]);
      return { updated: true };
    });
    return NextResponse.json(result, { headers });
  } catch (e) {
    return privateError(e);
  }
}
