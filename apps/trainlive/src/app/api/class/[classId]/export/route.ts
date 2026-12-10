import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { NextResponse } from 'next/server';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import { guardClass, privateError } from '@/lib/api';
import { buildCsvDocument } from '@/lib/csv';
import { transaction } from '@/lib/db';
import { maskEmail, maskPersonName } from '@/lib/pii-mask';
import { classReport, type ParticipantReport } from '@/lib/report';
import { buildSingleSheetXlsx } from '@/lib/xlsx-export';

export const runtime = 'nodejs';

type ExportFormat = 'csv' | 'xlsx' | 'pdf';
const columns = [
  'class_id',
  'participant_id',
  'nama_panggilan',
  'unit',
  'email',
  'pre_test',
  'post_test',
  'kenaikan',
  'heartbeat_menit_estimasi',
  'poin_kuis_dan_lembar_kerja'
];

function rowFor(classId: string, p: ParticipantReport, maskPii: boolean) {
  return [
    classId,
    p.participant_id,
    maskPii ? maskPersonName(p.display_name) : p.display_name,
    p.unit,
    maskPii ? maskEmail(p.email) : p.email,
    p.pre_score,
    p.post_score,
    p.pre_score !== null && p.post_score !== null ? p.post_score - p.pre_score : null,
    p.heartbeat_count,
    p.quiz_points
  ];
}

function sanitizeForFont(text: string, font: PDFFont): string {
  const clean = text.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 105);
  try {
    font.encodeText(clean);
    return clean;
  } catch {
    return Array.from(clean)
      .map(ch => {
        try {
          font.encodeText(ch);
          return ch;
        } catch {
          return '?';
        }
      })
      .join('');
  }
}

async function embedReportFonts(pdf: PDFDocument): Promise<{ font: PDFFont; bold: PDFFont }> {
  try {
    const req = createRequire(import.meta.url);
    const pkgPath = req.resolve('dejavu-fonts-ttf/package.json');
    const ttfDir = path.join(path.dirname(pkgPath), 'ttf');
    const [regularBytes, boldBytes] = await Promise.all([
      readFile(path.join(ttfDir, 'DejaVuSans.ttf')),
      readFile(path.join(ttfDir, 'DejaVuSans-Bold.ttf'))
    ]);
    pdf.registerFontkit(fontkit);
    const [font, bold] = await Promise.all([
      pdf.embedFont(new Uint8Array(regularBytes), { subset: true }),
      pdf.embedFont(new Uint8Array(boldBytes), { subset: true })
    ]);
    return { font, bold };
  } catch {
    const [font, bold] = await Promise.all([
      pdf.embedFont(StandardFonts.Helvetica),
      pdf.embedFont(StandardFonts.HelveticaBold)
    ]);
    return { font, bold };
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const auth = await guardClass(classId, 'staff');
  if (auth.response) return auth.response;
  const staff = auth.session!;
  if (staff.kind !== 'staff') return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const searchParams = new URL(req.url).searchParams;
  const format = searchParams.get('format');
  const maskPii = searchParams.get('maskPii') === 'true';
  if (!['csv', 'xlsx', 'pdf'].includes(format || '')) {
    return NextResponse.json({ error: 'Supported formats: csv, xlsx, pdf' }, { status: 400 });
  }
  const exportFormat = format as ExportFormat;

  try {
    const report = await classReport(staff);
    const rows = report.participants.map(p => rowFor(staff.classId, p, maskPii));
    let body: Uint8Array | string;
    let contentType: string;

    if (exportFormat === 'csv') {
      body = buildCsvDocument(columns, rows);
      contentType = 'text/csv; charset=utf-8';
    } else if (exportFormat === 'xlsx') {
      body = buildSingleSheetXlsx({
        sheetName: 'Peserta',
        headers: columns,
        rows,
        creator: 'TrainLive'
      });
      contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else {
      const pdf = await PDFDocument.create();
      pdf.setTitle('TrainLive - Laporan Peserta');
      const { font, bold } = await embedReportFonts(pdf);
      let page = pdf.addPage([595, 842]);
      let y = 800;
      const line = (s: string, size = 9, isBold = false) => {
        if (y < 56) {
          page = pdf.addPage([595, 842]);
          y = 800;
        }
        const activeFont = isBold ? bold : font;
        page.drawText(sanitizeForFont(s, activeFont), {
          x: 38,
          y,
          size,
          font: activeFont,
          color: rgb(0.12, 0.17, 0.27)
        });
        y -= 16;
      };
      line('TrainLive - Ringkasan Evaluasi' + (maskPii ? ' (PII Disamarkan)' : ''), 14, true);
      y -= 6;
      line('Kelas: ' + staff.classId);
      line('Jumlah peserta: ' + report.summary.participants);
      line('Rata-rata pre/post: ' + (report.summary.pre_mean ?? '-') + ' / ' + (report.summary.post_mean ?? '-'));
      line('Rata-rata kenaikan berpasangan: ' + (report.summary.paired_mean_gain ?? '-'));
      y -= 12;
      line('PESERTA | UNIT | PRE | POST | POIN', 10, true);
      for (const p of report.participants) {
        const name = maskPii ? maskPersonName(p.display_name) : p.display_name;
        line([name.slice(0, 24), p.unit.slice(0, 17), p.pre_score ?? '-', p.post_score ?? '-', p.quiz_points].join(' | '));
      }
      body = new Uint8Array(await pdf.save());
      contentType = 'application/pdf';
    }

    await transaction(staff, async db => {
      await db.query(
        "INSERT INTO trainlive.audit_log(actor_id,actor_role,class_id,action,target,payload_json) VALUES($1,'staff',$2,$3,$4,$5)",
        [
          staff.staffId,
          staff.classId,
          'export.' + exportFormat,
          'class-report',
          JSON.stringify({ rows: rows.length, maskPii })
        ]
      );
    });

    const suffix = maskPii ? '_masked' : '';
    return new NextResponse(body instanceof Uint8Array ? new Blob([Uint8Array.from(body).buffer]) : body, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="trainlive_${staff.classId}_participants${suffix}.${exportFormat}"`,
        'Cache-Control': 'private, no-store',
        'X-Class-Id': staff.classId,
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch (e) {
    return privateError(e);
  }
}
