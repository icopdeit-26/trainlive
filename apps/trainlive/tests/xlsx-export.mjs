import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { buildSingleSheetXlsx, sanitizeSpreadsheetCell } from '../src/lib/xlsx-export.ts';

function unzipEntries(bytes) {
  const buf = Buffer.from(bytes);
  const out = new Map();
  let offset = 0;
  while (offset + 4 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    const content = method === 8 ? inflateRawSync(raw).toString('utf8') : raw.toString('utf8');
    out.set(name, content);
    offset = dataStart + compSize;
  }
  return out;
}

assert.equal(sanitizeSpreadsheetCell('=CMD|"/C calc"!A0'), "'=CMD|\"/C calc\"!A0");
assert.equal(sanitizeSpreadsheetCell('+1+1'), "'+1+1");
assert.equal(sanitizeSpreadsheetCell('@SUM(A1)'), "'@SUM(A1)");
assert.equal(sanitizeSpreadsheetCell('Andi Setiawan'), 'Andi Setiawan');

const xlsx = buildSingleSheetXlsx({
  sheetName: 'Peserta',
  headers: ['nama_panggilan', 'unit', 'nilai'],
  rows: [
    ['Éléonore Sya’bani', '=HYPERLINK("http://evil.invalid")', 95],
    ['Budi & Co <Cabang>', 'Cabang Palu', null]
  ],
  creator: 'TrainLive'
});

// Verify ZIP magic header
assert.equal(xlsx[0], 0x50);
assert.equal(xlsx[1], 0x4b);
assert.equal(xlsx[2], 0x03);
assert.equal(xlsx[3], 0x04);

const files = unzipEntries(xlsx);
assert.ok(files.has('[Content_Types].xml'));
assert.ok(files.has('xl/workbook.xml'));
assert.ok(files.has('xl/styles.xml'));
assert.ok(files.has('xl/worksheets/sheet1.xml'));

const sheet = files.get('xl/worksheets/sheet1.xml');
assert.ok(sheet.includes('Éléonore Sya’bani'), 'Unicode participant name preserved');
assert.ok(sheet.includes("&apos;=HYPERLINK(&quot;http://evil.invalid&quot;)"), 'Formula injection neutralized and XML escaped');
assert.ok(sheet.includes('Budi &amp; Co &lt;Cabang&gt;'), 'XML entities escaped');
assert.ok(sheet.includes('<v>95</v>'), 'Numeric cell preserved as number');
assert.ok(sheet.includes('<autoFilter ref="A1:C3"/>'), 'AutoFilter range matches dimensions');

console.log('PASS: zero-dependency OOXML .xlsx generator, ZIP integrity, Unicode text, XML escaping and formula guard');
