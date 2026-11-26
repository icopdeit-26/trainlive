// Formula-injection-safe RFC 4180 CSV serializer for enterprise exports.
// Neutralizes spreadsheet formula triggers (=, +, -, @, tab, CR, LF) even after leading whitespace/control chars.
const FORMULA_TRIGGER = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/;

export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (typeof value === 'string' && FORMULA_TRIGGER.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCsvDocument(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map(row => row.map(sanitizeCsvCell).join(','))
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
