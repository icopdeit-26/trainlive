/**
 * Personal Data Masking utilities for privacy-preserving exports & reports (UU PDP).
 * Deterministic, non-reversible masking for display names and email addresses.
 */

export function maskPersonName(raw: string | null | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\s+/)
    .map(part => {
      const chars = Array.from(part);
      if (chars.length <= 1) return '*';
      if (chars.length === 2) return `${chars[0]}*`;
      return `${chars[0]}${'*'.repeat(Math.min(4, chars.length - 1))}`;
    })
    .join(' ');
}

export function maskEmail(raw: string | null | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const at = trimmed.indexOf('@');
  if (at <= 0 || at === trimmed.length - 1) return '***';
  const local = Array.from(trimmed.slice(0, at));
  const domain = trimmed.slice(at + 1);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2).join('');
  return `${visible}***@${domain}`;
}
