import { NextResponse } from 'next/server';
import { guardClass, privateError } from '@/lib/api';
import { buildCsvDocument } from '@/lib/csv';
import { transaction } from '@/lib/db';
import { maskPersonName } from '@/lib/pii-mask';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ExportRow = {
  participantName: string;
  unit: string;
  status: string;
  evidence: string;
  requestedBy: string;
  requestedAt: string | null;
  decidedBy: string;
  decidedAt: string | null;
  decisionNote: string;
};

export async function GET(req: Request, { params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  const s = auth.session;
  if (s?.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const maskPii = new URL(req.url).searchParams.get('maskPii') === 'true';

  try {
    const result = await transaction({ classId, staffId: s.staffId }, async db =>
      (await db.query('SELECT trainlive.attendance_approval_export_rows($1) AS result', [classId])).rows[0].result as {
        classId: string;
        className: string;
        rows: ExportRow[];
      }
    );

    const fmtDate = (iso: string | null) =>
      iso ? new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB' : '';

    const csv = buildCsvDocument(
      ['Peserta', 'Unit Kerja', 'Status Kehadiran Formal', 'Bukti Kehadiran', 'Diajukan Oleh', 'Waktu Pengajuan', 'Diputuskan Oleh', 'Waktu Keputusan', 'Catatan Keputusan'],
      result.rows.map(r => [
        maskPii ? maskPersonName(r.participantName) : r.participantName,
        r.unit,
        r.status,
        r.evidence,
        r.requestedBy,
        fmtDate(r.requestedAt),
        r.decidedBy,
        fmtDate(r.decidedAt),
        r.decisionNote
      ])
    );

    const safeSlug = result.classId.slice(0, 8);
    const suffix = maskPii ? '-masked' : '';
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="trainlive-attendance-${safeSlug}${suffix}.csv"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch (e) {
    return privateError(e);
  }
}
