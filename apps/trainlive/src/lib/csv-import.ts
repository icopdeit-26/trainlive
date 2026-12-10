// Bounded RFC-4180 CSV parser for safe enterprise bulk imports (M03 Organization & M04 Employees).

export const MAX_IMPORT_BYTES = 256 * 1024;
export const MAX_IMPORT_ROWS = 500;

export function parseCsvRows(raw: string): string[][] {
  if (raw.length > MAX_IMPORT_BYTES) {
    throw new Error('Ukuran file CSV melebihi batas maksimum 256 KB.');
  }
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      field = '';
      if (row.some(cell => cell.length > 0)) {
        rows.push(row);
        if (rows.length > MAX_IMPORT_ROWS + 1) {
          throw new Error(`Jumlah baris melebihi batas maksimum ${MAX_IMPORT_ROWS} data per impor.`);
        }
      }
      row = [];
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    throw new Error('Format CSV tidak valid: tanda kutip tidak ditutup.');
  }
  row.push(field.trim());
  if (row.some(cell => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

export type EmployeeCsvRow = {
  line: number;
  code: string;
  name: string;
  unitCode: string;
  position: string;
  level: string;
  error?: string;
};

const EMP_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

export function parseEmployeeImportCsv(raw: string): EmployeeCsvRow[] {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) {
    throw new Error('CSV harus memiliki baris header dan minimal 1 baris data pegawai.');
  }
  const header = rows[0].map(h => h.toLowerCase());
  const idx = (names: string[]) => header.findIndex(h => names.includes(h));
  const iCode = idx(['code', 'kode', 'nip', 'employee_code']);
  const iName = idx(['name', 'nama', 'display_name', 'employee_name']);
  const iUnit = idx(['unit_code', 'kode_unit', 'unit']);
  const iPos = idx(['position', 'jabatan']);
  const iLvl = idx(['level', 'job_level', 'grade']);

  if (iCode < 0 || iName < 0) {
    throw new Error('Header CSV wajib menyertakan kolom `code` (atau `kode`/`nip`) dan `name` (atau `nama`).');
  }

  const seen = new Set<string>();
  return rows.slice(1).map((cols, index) => {
    const code = (cols[iCode] || '').toUpperCase();
    const name = cols[iName] || '';
    const unitCode = iUnit >= 0 ? (cols[iUnit] || '').toUpperCase() : '';
    const position = iPos >= 0 ? cols[iPos] || '' : '';
    const level = iLvl >= 0 ? cols[iLvl] || '' : '';

    let error: string | undefined;
    if (!EMP_CODE_RE.test(code)) error = 'Kode pegawai tidak valid (A-Z, 0-9, _, -, 2–40 karakter).';
    else if (seen.has(code)) error = 'Kode pegawai duplikat di dalam file CSV.';
    else if (name.length < 2 || name.length > 160) error = 'Nama pegawai harus 2–160 karakter.';
    else if (position.length > 160) error = 'Jabatan maksimal 160 karakter.';
    else if (level.length > 80) error = 'Job level maksimal 80 karakter.';
    seen.add(code);

    return { line: index + 2, code, name, unitCode, position, level, error };
  });
}

export type OrgUnitCsvRow = {
  line: number;
  code: string;
  name: string;
  kind: 'division' | 'department' | 'region' | 'branch' | 'business_unit' | 'team';
  parentCode: string;
  error?: string;
};

const UNIT_CODE_RE = /^[A-Z][A-Z0-9_-]{1,31}$/;
const VALID_KINDS = new Set(['division', 'department', 'region', 'branch', 'business_unit', 'team']);

export function parseOrgUnitImportCsv(raw: string): OrgUnitCsvRow[] {
  const rows = parseCsvRows(raw);
  if (rows.length < 2) {
    throw new Error('CSV harus memiliki baris header dan minimal 1 baris unit organisasi.');
  }
  const header = rows[0].map(h => h.toLowerCase());
  const idx = (names: string[]) => header.findIndex(h => names.includes(h));
  const iCode = idx(['code', 'kode', 'unit_code']);
  const iName = idx(['name', 'nama', 'unit_name']);
  const iKind = idx(['kind', 'jenis', 'type']);
  const iParent = idx(['parent_code', 'kode_induk', 'parent']);

  if (iCode < 0 || iName < 0 || iKind < 0) {
    throw new Error('Header CSV wajib menyertakan kolom `code`, `name`, dan `kind` (division/department/region/branch/business_unit/team).');
  }

  const seen = new Set<string>();
  return rows.slice(1).map((cols, index) => {
    const code = (cols[iCode] || '').toUpperCase();
    const name = cols[iName] || '';
    const rawKind = (cols[iKind] || '').toLowerCase();
    const parentCode = iParent >= 0 ? (cols[iParent] || '').toUpperCase() : '';

    let error: string | undefined;
    if (!UNIT_CODE_RE.test(code)) error = 'Kode unit tidak valid (diawali huruf A-Z, 2–32 karakter).';
    else if (seen.has(code)) error = 'Kode unit duplikat di dalam file CSV.';
    else if (name.length < 2 || name.length > 160) error = 'Nama unit harus 2–160 karakter.';
    else if (!VALID_KINDS.has(rawKind)) error = 'Jenis unit harus salah satu dari: division, department, region, branch, business_unit, team.';
    else if (parentCode && parentCode === code) error = 'Unit tidak boleh menjadi induk bagi dirinya sendiri.';
    seen.add(code);

    return {
      line: index + 2,
      code,
      name,
      kind: (VALID_KINDS.has(rawKind) ? rawKind : 'division') as OrgUnitCsvRow['kind'],
      parentCode,
      error
    };
  });
}
