import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const schema = z
  .object({
    status: z.enum(['success', 'failure']),
    checkedAt: z.iso.datetime(),
    lastSuccessAt: z.iso.datetime().nullable(),
    encrypted: z.boolean().optional(),
    encryptionMode: z.enum(['none', 'age', 'gpg']).optional(),
    offsiteSynced: z.boolean().optional()
  })
  .strict();

export type BackupStatusSnapshot = {
  status: 'success' | 'failure' | 'unknown';
  checkedAt: string | null;
  lastSuccessAt: string | null;
  freshness: 'recent' | 'stale' | 'unknown';
  encrypted: boolean | null;
  encryptionMode: 'none' | 'age' | 'gpg' | 'unknown';
  offsiteSynced: boolean | null;
};

const UNKNOWN_STATUS: BackupStatusSnapshot = {
  status: 'unknown',
  checkedAt: null,
  lastSuccessAt: null,
  freshness: 'unknown',
  encrypted: null,
  encryptionMode: 'unknown',
  offsiteSynced: null
};

export function parseBackupStatus(raw: string, now = Date.now()): BackupStatusSnapshot {
  try {
    if (raw.length > 4096) throw Error('invalid status');
    const parsed = schema.parse(JSON.parse(raw));
    const checked = Date.parse(parsed.checkedAt);
    const last = parsed.lastSuccessAt ? Date.parse(parsed.lastSuccessAt) : null;
    if (
      checked > now + 60000 ||
      (last !== null && (last > checked || last > now + 60000)) ||
      (parsed.status === 'success' && last !== checked)
    ) {
      throw Error('invalid timestamp');
    }
    // Fail closed if status claims offsite sync without encryption.
    if (parsed.offsiteSynced === true && parsed.encrypted !== true) {
      throw Error('invalid encryption state');
    }
    return {
      status: parsed.status,
      checkedAt: parsed.checkedAt,
      lastSuccessAt: parsed.lastSuccessAt,
      freshness: last === null ? 'unknown' : now - last > 26 * 3600000 ? 'stale' : 'recent',
      encrypted: typeof parsed.encrypted === 'boolean' ? parsed.encrypted : null,
      encryptionMode: parsed.encryptionMode ?? 'unknown',
      offsiteSynced: typeof parsed.offsiteSynced === 'boolean' ? parsed.offsiteSynced : null
    };
  } catch {
    return { ...UNKNOWN_STATUS };
  }
}

export async function backupStatus(now = Date.now()): Promise<BackupStatusSnapshot> {
  try {
    const raw = await readFile('/run/trainlive-ops/backup-status.json', { encoding: 'utf8' });
    return parseBackupStatus(raw, now);
  } catch {
    return { ...UNKNOWN_STATUS };
  }
}
