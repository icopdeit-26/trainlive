import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import jsQR from 'jsqr';
import { PDFDocument } from 'pdf-lib';
import { CertificateRenderError, renderCertificatePdf } from '../src/lib/certificate-pdf.ts';
import { signParticipant, signParticipantCertificateSession, verifySessionToken } from '../src/lib/session-token.ts';

// Minimal PNG decoder supporting 8-bit grayscale/RGB/RGBA PNGs produced by `qrcode`.
function decodePngToRgba(png) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) assert.equal(png[i], sig[i], 'invalid PNG signature');
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset < png.length) {
    const length = view.getUint32(offset);
    const type = Buffer.from(png.subarray(offset + 4, offset + 8)).toString('ascii');
    const chunkData = png.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === 'IHDR') {
      const ihdr = new DataView(chunkData.buffer, chunkData.byteOffset, chunkData.byteLength);
      width = ihdr.getUint32(0);
      height = ihdr.getUint32(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }
  }
  assert.equal(bitDepth, 8, 'expected 8-bit PNG');
  const bpp = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 6 ? 4 : colorType === 4 ? 2 : 0;
  assert.ok(bpp > 0, `unsupported PNG colorType ${colorType}`);

  const inflated = inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const raw = inflated[rowIn + x];
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const b = y > 0 ? recon[rowOut - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[rowOut - stride + x - bpp] : 0;
      let val = raw;
      if (filter === 1) val = (raw + a) & 255;
      else if (filter === 2) val = (raw + b) & 255;
      else if (filter === 3) val = (raw + ((a + b) >> 1)) & 255;
      else if (filter === 4) val = (raw + paeth(a, b, c)) & 255;
      recon[rowOut + x] = val;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, p = 0; i < width * height; i++, p += bpp) {
    const o = i * 4;
    if (colorType === 0) {
      rgba[o] = rgba[o + 1] = rgba[o + 2] = recon[p];
      rgba[o + 3] = 255;
    } else if (colorType === 2) {
      rgba[o] = recon[p]; rgba[o + 1] = recon[p + 1]; rgba[o + 2] = recon[p + 2]; rgba[o + 3] = 255;
    } else if (colorType === 4) {
      rgba[o] = rgba[o + 1] = rgba[o + 2] = recon[p]; rgba[o + 3] = recon[p + 1];
    } else {
      rgba[o] = recon[p]; rgba[o + 1] = recon[p + 1]; rgba[o + 2] = recon[p + 2]; rgba[o + 3] = recon[p + 3];
    }
  }
  return { width, height, data: rgba };
}

// 1. Unicode PDF rendering + QR decode verification
const certNumber = 'TL-0123456789ABCDEF0123456789ABCDEF';
const { pdfBytes, qrPngBytes, verificationUrl } = await renderCertificatePdf(
  {
    number: certNumber,
    name: 'Dr. Hélène Müller-Sjöberg & Nguyễn Văn Đức (Łukasz Żółć)',
    title: 'Tata Kelola Risiko & Pelindungan Data Pribadi — Bank Pembangunan Daerah',
    issuedAt: '2026-11-26T08:00:00.000Z'
  },
  { appOrigin: 'https://trainlive.rtiinstitute.id' }
);

assert.equal(Buffer.from(pdfBytes.subarray(0, 5)).toString('ascii'), '%PDF-', 'output must be a valid PDF header');
const loaded = await PDFDocument.load(pdfBytes);
assert.equal(loaded.getPageCount(), 1, 'certificate must have exactly 1 page');
assert.equal(
  verificationUrl,
  `https://trainlive.rtiinstitute.id/verify-certificate?number=${certNumber}`
);

// Decode the ACTUAL QR PNG embedded in the certificate PDF and verify payload matches verificationUrl.
const rgba = decodePngToRgba(qrPngBytes);
const decoded = jsQR(rgba.data, rgba.width, rgba.height);
assert.ok(decoded, 'embedded QR PNG must decode cleanly');
assert.equal(decoded.data, verificationUrl, 'decoded QR URL must match exact certificate verification URL');

// 2. Fail-closed glyph coverage validation for characters unsupported by DejaVu Sans (e.g., emoji).
await assert.rejects(
  () =>
    renderCertificatePdf(
      {
        number: certNumber,
        name: 'Peserta Uji 🚀',
        title: 'Customer Trust Challenge',
        issuedAt: '2026-11-26T08:00:00.000Z'
      },
      { appOrigin: 'https://trainlive.rtiinstitute.id' }
    ),
  err => err instanceof CertificateRenderError && err.status === 422
);

// 3. Reject non-HTTPS or missing origin fail-closed.
await assert.rejects(
  () =>
    renderCertificatePdf(
      {
        number: certNumber,
        name: 'Andi Pratama',
        title: 'Customer Trust Challenge',
        issuedAt: '2026-11-26T08:00:00.000Z'
      },
      { appOrigin: 'http://trainlive.rtiinstitute.id' }
    ),
  err => err instanceof CertificateRenderError && err.status === 503
);

// 4. Reject nonexistent custom font path fail-closed.
await assert.rejects(
  () =>
    renderCertificatePdf(
      {
        number: certNumber,
        name: 'Andi Pratama',
        title: 'Customer Trust Challenge',
        issuedAt: '2026-11-26T08:00:00.000Z'
      },
      { appOrigin: 'https://trainlive.rtiinstitute.id', fontPath: '/nonexistent/font.ttf' }
    ),
  err => err instanceof CertificateRenderError && err.status === 503
);

// 5. Verify certificate-only recovery JWT scope isolation vs full participant JWT.
process.env.TRAINLIVE_JWT_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const classA = '11111111-1111-4111-8111-111111111111';
const classB = '22222222-2222-4222-8222-222222222222';
const participantA = '33333333-3333-4333-8333-333333333333';

const fullJwt = await signParticipant(classA, participantA);
const recoveryJwt = await signParticipantCertificateSession(classA, participantA);
const fullSession = await verifySessionToken(fullJwt, classA);
const recoverySession = await verifySessionToken(recoveryJwt, classA);
const crossClassSession = await verifySessionToken(recoveryJwt, classB);

assert.equal(fullSession?.kind, 'participant');
assert.equal(fullSession?.kind === 'participant' ? fullSession.scope : null, 'full');
assert.equal(recoverySession?.kind, 'participant');
assert.equal(recoverySession?.kind === 'participant' ? recoverySession.scope : null, 'certificate_only');
assert.equal(crossClassSession, null, 'recovery JWT must be rejected on other classes');

console.log('PASS: certificate Unicode PDF rendering, fail-closed glyph check, QR PNG decode, origin check, and certificate-only JWT scope');
