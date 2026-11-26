import { NextResponse } from 'next/server';
import { z } from 'zod';
import { guardClass, privateError } from '@/lib/api';
import { CertificateRenderError, renderCertificatePdf, type CertificateDocumentData } from '@/lib/certificate-pdf';
import { transaction } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ classId: string; certificateId: string }> }
) {
  const { classId, certificateId } = await params;
  if (!z.string().uuid().safeParse(certificateId).success) {
    return NextResponse.json({ error: 'invalid certificate' }, { status: 400 });
  }
  const auth = await guardClass(classId, undefined, { allowCertificateOnly: true });
  if (auth.response) return auth.response;
  const s = auth.session;
  if (!s) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  try {
    const cert: CertificateDocumentData = await transaction(
      s.kind === 'staff' ? { classId, staffId: s.staffId } : { classId, participantId: s.participantId },
      async db =>
        (await db.query('SELECT trainlive.certificate_document($1,$2) AS result', [classId, certificateId]))
          .rows[0].result
    );

    const { pdfBytes } = await renderCertificatePdf(cert, {
      appOrigin: process.env.TRAINLIVE_APP_ORIGIN,
      fontPath: process.env.TRAINLIVE_CERTIFICATE_FONT_PATH,
      boldFontPath: process.env.TRAINLIVE_CERTIFICATE_FONT_BOLD_PATH
    });

    return new NextResponse(new Uint8Array(pdfBytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${cert.number}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch (e) {
    if (e instanceof CertificateRenderError) {
      return NextResponse.json({ error: e.message }, { status: e.status, headers: { 'Cache-Control': 'private, no-store' } });
    }
    return privateError(e);
  }
}
