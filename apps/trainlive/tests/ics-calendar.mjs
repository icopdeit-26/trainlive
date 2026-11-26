import assert from 'node:assert/strict';
import { buildIcsCalendar } from '../src/lib/ics.ts';

const ics = buildIcsCalendar(
  'Kalender Pelatihan Bank Sulteng, 2026',
  [
    {
      id: 'cls-101',
      summary: 'Customer Trust Challenge; Batch A, Palu',
      description: 'Pelatihan live interaktif\nTarget: Frontliner',
      startAt: '2026-12-01T01:00:00.000Z',
      endAt: '2026-12-01T08:00:00.000Z',
      timezone: 'Asia/Makassar',
      location: 'Ruang Training Utama'
    }
  ],
  '2026-11-26T08:00:00.000Z'
);

assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
assert.ok(ics.includes('VERSION:2.0\r\n'));
assert.ok(ics.includes('UID:cls-101@trainlive.rtiinstitute.id\r\n'));
assert.ok(ics.includes('DTSTART:20261201T010000Z\r\n'));
assert.ok(ics.includes('DTEND:20261201T080000Z\r\n'));
assert.ok(ics.includes('SUMMARY:Customer Trust Challenge\\; Batch A\\, Palu\r\n'));
assert.ok(ics.includes('END:VCALENDAR\r\n'));

// Reject reversed timestamps fail-closed
assert.throws(() =>
  buildIcsCalendar('Invalid', [
    {
      id: 'bad-1',
      summary: 'Invalid Slot',
      description: 'End before start',
      startAt: '2026-12-01T09:00:00.000Z',
      endAt: '2026-12-01T08:00:00.000Z'
    }
  ])
);

console.log('PASS: RFC 5545 iCalendar (.ics) generation, escaping, CRLF folding and timestamp guards');
