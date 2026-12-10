// RFC 5545 iCalendar (.ics) generator for timezone-aware TrainLive schedules (WIB / WITA / WIT).

export type CalendarEventInput = {
  id: string;
  summary: string;
  description: string;
  startAt: string;
  endAt: string;
  timezone?: string;
  location?: string;
};

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatUtcStamp(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Invalid calendar timestamp: ${iso}`);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

// Fold lines longer than 75 octets per RFC 5545 Section 3.1.
function foldLine(line: string): string {
  const out: string[] = [];
  let remaining = line;
  while (remaining.length > 74) {
    out.push(remaining.slice(0, 74));
    remaining = ' ' + remaining.slice(74);
  }
  out.push(remaining);
  return out.join('\r\n');
}

export function buildIcsCalendar(
  calendarName: string,
  events: readonly CalendarEventInput[],
  nowIso = new Date().toISOString()
): string {
  const dtstamp = formatUtcStamp(nowIso);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RTI Institute//TrainLive Enterprise//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`
  ];

  for (const ev of events) {
    const start = formatUtcStamp(ev.startAt);
    const end = formatUtcStamp(ev.endAt);
    if (end < start) {
      throw new Error(`Event endAt precedes startAt for ${ev.id}`);
    }
    const uid = `${ev.id.replace(/[^a-zA-Z0-9_-]/g, '')}@trainlive.rtiinstitute.id`;
    const tzNote = ev.timezone ? ` (${ev.timezone})` : '';
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escapeIcsText(ev.summary)}`,
      `DESCRIPTION:${escapeIcsText(ev.description + tzNote)}`
    );
    if (ev.location) {
      lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
