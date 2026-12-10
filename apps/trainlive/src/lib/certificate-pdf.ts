import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import QRCode from 'qrcode';

export type CertificateDocumentData = {
  number: string;
  name: string;
  title: string;
  issuedAt: string;
};

export type CertificateRenderOptions = {
  appOrigin: string | undefined;
  fontPath?: string;
  boldFontPath?: string;
};

export class CertificateRenderError extends Error {
  readonly status: 422 | 503;
  constructor(status: 422 | 503, message: string) {
    super(message);
    this.status = status;
  }
}

const MAX_FONT_BYTES = 20 * 1024 * 1024;
const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;
const MAX_LINE_WIDTH = 720;

let cachedDefaultRegularPath: string | null = null;
let cachedDefaultBoldPath: string | null = null;

function resolveBundledDejaVuFonts(): { regular: string; bold: string } {
  if (cachedDefaultRegularPath && cachedDefaultBoldPath) {
    return { regular: cachedDefaultRegularPath, bold: cachedDefaultBoldPath };
  }
  const req = createRequire(import.meta.url);
  const pkgPath = req.resolve('dejavu-fonts-ttf/package.json');
  const ttfDir = path.join(path.dirname(pkgPath), 'ttf');
  cachedDefaultRegularPath = path.join(ttfDir, 'DejaVuSans.ttf');
  cachedDefaultBoldPath = path.join(ttfDir, 'DejaVuSans-Bold.ttf');
  return { regular: cachedDefaultRegularPath, bold: cachedDefaultBoldPath };
}

async function readValidatedFont(filePath: string): Promise<Uint8Array> {
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size <= 0 || info.size > MAX_FONT_BYTES) {
      throw new Error('invalid font file');
    }
    return new Uint8Array(await readFile(filePath));
  } catch {
    throw new CertificateRenderError(503, 'certificate font configuration unavailable');
  }
}

export function buildVerificationUrl(appOrigin: string | undefined, certificateNumber: string): URL {
  if (!appOrigin) {
    throw new CertificateRenderError(503, 'certificate origin not configured');
  }
  let origin: URL;
  try {
    origin = new URL(appOrigin);
  } catch {
    throw new CertificateRenderError(503, 'certificate origin not configured');
  }
  if (origin.protocol !== 'https:' || origin.username || origin.password) {
    throw new CertificateRenderError(503, 'certificate origin not configured');
  }
  const verifyUrl = new URL('/verify-certificate', origin.origin);
  verifyUrl.searchParams.set('number', certificateNumber);
  return verifyUrl;
}

function assertCharacterCoverage(font: PDFFont, text: string): void {
  const supported = new Set(font.getCharacterSet());
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined || !supported.has(cp)) {
      throw new CertificateRenderError(422, 'certificate font does not cover all characters');
    }
  }
}

function fitLines(text: string, font: PDFFont, initialSize: number, minSize: number, maxLines: number): { lines: string[]; size: number } {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    throw new CertificateRenderError(422, 'certificate text is empty');
  }
  // Prefer single line by shrinking font down to minSize.
  for (let size = initialSize; size >= minSize; size--) {
    if (font.widthOfTextAtSize(normalized, size) <= MAX_LINE_WIDTH) {
      return { lines: [normalized], size };
    }
  }
  // Wrap across words at minSize up to maxLines.
  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (font.widthOfTextAtSize(word, minSize) > MAX_LINE_WIDTH) {
      throw new CertificateRenderError(422, 'certificate text exceeds maximum printable width');
    }
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, minSize) <= MAX_LINE_WIDTH) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    throw new CertificateRenderError(422, 'certificate text exceeds maximum printable lines');
  }
  return { lines, size: minSize };
}

export async function renderCertificatePdf(
  cert: CertificateDocumentData,
  options: CertificateRenderOptions
): Promise<{ pdfBytes: Uint8Array; qrPngBytes: Uint8Array; verificationUrl: string }> {
  const verifyUrl = buildVerificationUrl(options.appOrigin, cert.number);
  const bundled = resolveBundledDejaVuFonts();
  const regularPath = options.fontPath?.trim() || bundled.regular;
  const boldPath = options.boldFontPath?.trim() || (options.fontPath?.trim() ? regularPath : bundled.bold);

  const regularBytes = await readValidatedFont(regularPath);
  const boldBytes = boldPath === regularPath ? regularBytes : await readValidatedFont(boldPath);

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`TrainLive Completion Certificate ${cert.number}`);
  pdf.setSubject('Training Completion Certificate');
  pdf.setProducer('TrainLive Enterprise');
  pdf.setCreator('TrainLive Enterprise');

  let regular: PDFFont;
  let bold: PDFFont;
  try {
    regular = await pdf.embedFont(regularBytes, { subset: true });
    bold = boldBytes === regularBytes ? regular : await pdf.embedFont(boldBytes, { subset: true });
  } catch {
    throw new CertificateRenderError(503, 'certificate font configuration unavailable');
  }

  // Fail closed when any glyph in the participant name or training title is unsupported.
  assertCharacterCoverage(regular, cert.name);
  assertCharacterCoverage(regular, cert.title);
  assertCharacterCoverage(bold, cert.name);
  assertCharacterCoverage(bold, cert.title);

  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const navy = rgb(0.07, 0.16, 0.22);
  const teal = rgb(0.05, 0.44, 0.41);
  const muted = rgb(0.32, 0.42, 0.49);

  // Clean enterprise border frame
  page.drawRectangle({ x: 24, y: 24, width: PAGE_WIDTH - 48, height: PAGE_HEIGHT - 48, borderWidth: 2.2, borderColor: teal });
  page.drawRectangle({ x: 32, y: 32, width: PAGE_WIDTH - 64, height: PAGE_HEIGHT - 64, borderWidth: 0.75, borderColor: navy });

  function drawCenteredBlock(text: string, y: number, initialSize: number, minSize: number, font: PDFFont, color = navy, maxLines = 1): void {
    const { lines, size } = fitLines(text, font, initialSize, minSize, maxLines);
    const lineHeight = Math.round(size * 1.28);
    const startY = y + Math.floor(((lines.length - 1) * lineHeight) / 2);
    lines.forEach((line, idx) => {
      const width = font.widthOfTextAtSize(line, size);
      page.drawText(line, { x: (PAGE_WIDTH - width) / 2, y: startY - idx * lineHeight, size, font, color });
    });
  }

  drawCenteredBlock('TRAINLIVE', 514, 20, 16, bold, teal);
  drawCenteredBlock('CERTIFICATE OF COMPLETION', 462, 28, 22, bold, navy);
  drawCenteredBlock('This certificate is awarded to', 412, 15, 13, regular, muted);
  drawCenteredBlock(cert.name, 354, 30, 18, bold, navy, 2);
  drawCenteredBlock('For completing the training program', 300, 15, 13, regular, muted);
  drawCenteredBlock(cert.title, 252, 22, 14, bold, navy, 2);
  drawCenteredBlock(`Issued: ${new Date(cert.issuedAt).toISOString().slice(0, 10)}`, 196, 13, 12, regular, muted);
  drawCenteredBlock(cert.number, 174, 11, 10, regular, navy);

  const qrBuffer = await QRCode.toBuffer(verifyUrl.toString(), {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240
  });
  const qrPngBytes = new Uint8Array(qrBuffer);
  const qrImage = await pdf.embedPng(qrPngBytes);
  page.drawImage(qrImage, { x: (PAGE_WIDTH - 104) / 2, y: 54, width: 104, height: 104 });

  const pdfBytes = new Uint8Array(await pdf.save());
  return { pdfBytes, qrPngBytes, verificationUrl: verifyUrl.toString() };
}
