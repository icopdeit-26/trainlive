import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardClass, privateError, requireSameOrigin } from '@/lib/api';
import { transaction } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ classId: string }> };
const headers = { 'Cache-Control': 'private, no-store' };

const dataCategory = z.enum(['participant_profile', 'assessment', 'worksheet', 'attendance', 'certificate', 'audit', 'followup']);
const holdCategory = z.enum(['all', 'participant_profile', 'assessment', 'worksheet', 'attendance', 'certificate', 'audit', 'followup']);
const lawfulBasis = z.enum(['consent', 'contract', 'legal_obligation', 'vital_interest', 'public_interest', 'legitimate_interest']);

const actionSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('place_hold'),
      reference: z.string().trim().min(6).max(120),
      category: holdCategory,
      reason: z.string().trim().min(10).max(1000),
      legalBasis: z.string().trim().min(6).max(300)
    })
    .strict(),
  z
    .object({
      action: z.literal('release_hold'),
      holdId: z.string().uuid(),
      note: z.string().trim().min(10).max(1000)
    })
    .strict(),
  z
    .object({
      action: z.literal('draft_notice'),
      versionCode: z.string().trim().min(2).max(40),
      title: z.string().trim().min(5).max(200),
      summary: z.string().trim().min(20).max(4000)
    })
    .strict(),
  z
    .object({
      action: z.literal('publish_notice'),
      noticeId: z.string().uuid()
    })
    .strict(),
  z
    .object({
      action: z.literal('upsert_basis'),
      activity: z.string().trim().min(5).max(160),
      category: dataCategory,
      lawfulBasis,
      purpose: z.string().trim().min(10).max(1000),
      noticeVersionId: z.string().uuid().nullable().optional()
    })
    .strict(),
  z
    .object({
      action: z.literal('create_incident'),
      reference: z.string().trim().min(6).max(120),
      title: z.string().trim().min(6).max(200),
      severity: z.enum(['low', 'medium', 'high', 'critical']),
      affectedCategories: z.string().trim().min(3).max(300),
      estimatedSubjects: z.number().int().min(0).max(10000000),
      discoveredAt: z.string().datetime({ offset: true }),
      summary: z.string().trim().min(10).max(2000)
    })
    .strict(),
  z
    .object({
      action: z.literal('transition_incident'),
      incidentId: z.string().uuid(),
      status: z.enum(['investigating', 'contained', 'notified', 'closed']),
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
      (await db.query('SELECT trainlive.privacy_governance_center($1) AS result', [classId])).rows[0].result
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

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Data tata kelola privasi tidak valid.' }, { status: 400, headers });
  const d = parsed.data;

  try {
    const result = await transaction({ classId, staffId: s.staffId }, async db => {
      switch (d.action) {
        case 'place_hold':
          return {
            id: (
              await db.query('SELECT trainlive.create_privacy_legal_hold($1,$2,$3,$4,$5) AS id', [
                classId,
                d.reference,
                d.category,
                d.reason,
                d.legalBasis
              ])
            ).rows[0].id
          };
        case 'release_hold':
          await db.query('SELECT trainlive.release_privacy_legal_hold($1,$2,$3)', [classId, d.holdId, d.note]);
          return { updated: true };
        case 'draft_notice':
          return {
            id: (
              await db.query('SELECT trainlive.create_privacy_notice_draft($1,$2,$3,$4) AS id', [
                classId,
                d.versionCode,
                d.title,
                d.summary
              ])
            ).rows[0].id
          };
        case 'publish_notice':
          await db.query('SELECT trainlive.publish_privacy_notice($1,$2)', [classId, d.noticeId]);
          return { updated: true };
        case 'upsert_basis':
          return {
            id: (
              await db.query('SELECT trainlive.upsert_privacy_consent_basis($1,$2,$3,$4,$5,$6) AS id', [
                classId,
                d.activity,
                d.category,
                d.lawfulBasis,
                d.purpose,
                d.noticeVersionId ?? null
              ])
            ).rows[0].id
          };
        case 'create_incident':
          return {
            id: (
              await db.query('SELECT trainlive.create_privacy_incident($1,$2,$3,$4,$5,$6,$7::timestamptz,$8) AS id', [
                classId,
                d.reference,
                d.title,
                d.severity,
                d.affectedCategories,
                d.estimatedSubjects,
                d.discoveredAt,
                d.summary
              ])
            ).rows[0].id
          };
        case 'transition_incident':
          await db.query('SELECT trainlive.transition_privacy_incident($1,$2,$3,$4)', [
            classId,
            d.incidentId,
            d.status,
            d.note
          ]);
          return { updated: true };
      }
    });
    return NextResponse.json(result, { headers });
  } catch (e) {
    return privateError(e);
  }
}
