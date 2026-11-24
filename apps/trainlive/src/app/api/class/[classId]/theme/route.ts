import { NextResponse } from 'next/server';
import { z } from 'zod';
import { transaction } from '@/lib/db';
import { guardClass, privateError, requireSameOrigin } from '@/lib/api';
import { THEME_PRESET_IDS } from '@/lib/themes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const themeFields = z.object({
  clientName: z.string().trim().min(2).max(160).regex(/^[^\x00-\x1F\x7F<>]+$/),
  trainingTitle: z.string().trim().min(3).max(160).regex(/^[^\x00-\x1F\x7F<>]+$/),
  trainingSubtitle: z.string().trim().min(3).max(240).regex(/^[^\x00-\x1F\x7F<>]+$/),
  themePreset: z.enum(THEME_PRESET_IDS)
}).strict();

export async function GET(_req: Request, { params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const auth = await guardClass(classId);
  if (auth.response) return auth.response;
  const session = auth.session!;
  try {
    const data = await transaction(
      {
        classId: session.classId,
        participantId: session.kind === 'participant' ? session.participantId : undefined,
        staffId: session.kind === 'staff' ? session.staffId : undefined
      },
      async (db) => {
        const branding = (await db.query<{
          clientName: string;
          trainingTitle: string;
          trainingSubtitle: string;
          themePreset: string;
        }>(
          'SELECT client_name AS "clientName",training_title AS "trainingTitle",training_subtitle AS "trainingSubtitle",theme_preset AS "themePreset" FROM trainlive.class_session WHERE id=$1',
          [classId]
        )).rows[0];
        const canEdit = session.kind === 'staff'
          ? (await db.query<{ allowed: boolean }>('SELECT trainlive.can_edit_class_theme() AS allowed')).rows[0]?.allowed === true
          : false;
        return { branding, canEdit };
      }
    );
    return NextResponse.json({ classId, ...data }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    return privateError(e);
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ classId: string }> }) {
  const denied = requireSameOrigin(req);
  if (denied) return denied;
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  const session = auth.session!;
  if (session.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const input = themeFields.safeParse(await req.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json(
      { error: 'Tema training tidak valid. Periksa nama klien, judul, subtema, dan palet warna.' },
      { status: 400 }
    );
  }

  try {
    const updated = await transaction({ classId, staffId: session.staffId }, async (db) =>
      (await db.query<{ result: Record<string, unknown> }>(
        'SELECT trainlive.trainer_update_class_theme($1,$2,$3,$4,$5) AS result',
        [
          classId,
          input.data.clientName,
          input.data.trainingTitle,
          input.data.trainingSubtitle,
          input.data.themePreset
        ]
      )).rows[0]?.result
    );
    return NextResponse.json(updated, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (e) {
    return privateError(e);
  }
}
