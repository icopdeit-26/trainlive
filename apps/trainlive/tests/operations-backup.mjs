import assert from 'node:assert/strict';
import { parseBackupStatus } from '../src/lib/operations-backup.ts';

const now = Date.parse('2026-11-26T10:00:00Z');

// 1. Legacy 3-field backup-status.json remains backward compatible
const legacy = parseBackupStatus(
  JSON.stringify({
    status: 'success',
    checkedAt: '2026-11-26T09:00:00Z',
    lastSuccessAt: '2026-11-26T09:00:00Z'
  }),
  now
);
assert.equal(legacy.status, 'success');
assert.equal(legacy.freshness, 'recent');
assert.equal(legacy.encrypted, null);
assert.equal(legacy.encryptionMode, 'unknown');
assert.equal(legacy.offsiteSynced, null);

// 2. Encrypted + offsite synced backup status parses cleanly
const encryptedOffsite = parseBackupStatus(
  JSON.stringify({
    status: 'success',
    checkedAt: '2026-11-26T09:30:00Z',
    lastSuccessAt: '2026-11-26T09:30:00Z',
    encrypted: true,
    encryptionMode: 'age',
    offsiteSynced: true
  }),
  now
);
assert.equal(encryptedOffsite.status, 'success');
assert.equal(encryptedOffsite.freshness, 'recent');
assert.equal(encryptedOffsite.encrypted, true);
assert.equal(encryptedOffsite.encryptionMode, 'age');
assert.equal(encryptedOffsite.offsiteSynced, true);

// 3. Stale detection (> 26h) on failure with preserved lastSuccessAt
const staleFailure = parseBackupStatus(
  JSON.stringify({
    status: 'failure',
    checkedAt: '2026-11-26T09:50:00Z',
    lastSuccessAt: '2026-11-24T01:00:00Z',
    encrypted: false,
    encryptionMode: 'none',
    offsiteSynced: false
  }),
  now
);
assert.equal(staleFailure.status, 'failure');
assert.equal(staleFailure.freshness, 'stale');

// 4. Fail-closed: offsiteSynced=true with encrypted=false rejected as unknown
const invalidOffsite = parseBackupStatus(
  JSON.stringify({
    status: 'success',
    checkedAt: '2026-11-26T09:30:00Z',
    lastSuccessAt: '2026-11-26T09:30:00Z',
    encrypted: false,
    encryptionMode: 'none',
    offsiteSynced: true
  }),
  now
);
assert.equal(invalidOffsite.status, 'unknown');

// 5. Fail-closed: future timestamp or unknown fields rejected
const futureTs = parseBackupStatus(
  JSON.stringify({
    status: 'success',
    checkedAt: '2026-11-26T10:15:00Z',
    lastSuccessAt: '2026-11-26T10:15:00Z'
  }),
  now
);
assert.equal(futureTs.status, 'unknown');

const extraField = parseBackupStatus(
  JSON.stringify({
    status: 'success',
    checkedAt: '2026-11-26T09:00:00Z',
    lastSuccessAt: '2026-11-26T09:00:00Z',
    bucketUrl: 's3://should-not-leak'
  }),
  now
);
assert.equal(extraField.status, 'unknown');

console.log('PASS: backup status schema, backward compatibility, freshness, and encrypted offsite guard');
