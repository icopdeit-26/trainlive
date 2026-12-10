import assert from 'node:assert/strict';
import { buildCsvDocument, sanitizeCsvCell } from '../src/lib/csv.ts';

// Neutralize spreadsheet formula triggers across strings
for (const payload of ['=CMD()', '+2+2', '-1+1', '@SUM(A1:A2)', '  =HYPERLINK("http://evil")', '\t=1+1', '\r=1+1']) {
  const cell = sanitizeCsvCell(payload);
  assert.ok(cell.startsWith('"\''), `formula payload must be prefixed with apostrophe: ${payload} -> ${cell}`);
}

// Numeric values remain clean numbers without apostrophe prefix
assert.equal(sanitizeCsvCell(85), '"85"');
assert.equal(sanitizeCsvCell(-10), '"-10"');

// Embedded quotes and commas properly RFC-4180 escaped
assert.equal(sanitizeCsvCell('Bank "Sulteng", Cabang Utama'), '"Bank ""Sulteng"", Cabang Utama"');

// Full document includes UTF-8 BOM and CRLF endings
const doc = buildCsvDocument(['Name', 'Note'], [['=EVIL()', 'Normal, "quoted"']]);
assert.ok(doc.startsWith('\uFEFF"Name","Note"\r\n'));
assert.ok(doc.includes('"\'=EVIL()","Normal, ""quoted"""\r\n'));

console.log('PASS: CSV RFC-4180 escaping and spreadsheet formula-injection neutralization');
