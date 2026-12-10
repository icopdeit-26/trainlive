import assert from 'node:assert/strict';
import { parseEmployeeImportCsv, parseOrgUnitImportCsv } from '../src/lib/csv-import.ts';

// 1. Employee CSV parsing & duplicate/validation detection
const empRows = parseEmployeeImportCsv(
  '\uFEFFcode,name,unit_code,position,level\r\n' +
    'EMP001,"Budi Santoso, S.E.",DIV_OPS,Account Officer,Staff\r\n' +
    'EMP001,Duplikat Kode,DIV_OPS,Staff,Staff\r\n' +
    'x,Invalid Short Code,DIV_OPS,Staff,Staff\r\n'
);
assert.equal(empRows.length, 3);
assert.equal(empRows[0].error, undefined);
assert.equal(empRows[0].name, 'Budi Santoso, S.E.');
assert.ok(empRows[1].error?.includes('duplikat'));
assert.ok(empRows[2].error?.includes('Kode pegawai'));

// 2. Organization unit CSV parsing & self-parent guard
const orgRows = parseOrgUnitImportCsv(
  'code,name,kind,parent_code\n' +
    'DIR_BISNIS,Direktorat Bisnis,division,\n' +
    'CAB_PALU,Cabang Utama Palu,branch,DIR_BISNIS\n' +
    'SELF_LOOP,Unit Salah,team,SELF_LOOP\n'
);
assert.equal(orgRows.length, 3);
assert.equal(orgRows[0].error, undefined);
assert.equal(orgRows[1].parentCode, 'DIR_BISNIS');
assert.ok(orgRows[2].error?.includes('induk'));

// 3. Reject unclosed quotes fail-closed
assert.throws(() => parseEmployeeImportCsv('code,name\nEMP002,"Unclosed quote'));

console.log('PASS: bounded RFC-4180 CSV bulk import parser for employees and organization units');
