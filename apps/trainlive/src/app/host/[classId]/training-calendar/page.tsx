'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';
import { buildIcsCalendar } from '@/lib/ics';

type Entry = {
  id: string;
  name: string;
  batch: string;
  programId: string;
  program: string;
  startAt: string;
  endAt: string;
  timezone: string;
  capacity: number;
  status: string;
};

type Data = {
  organization: string;
  programs: { id: string; title: string; code: string }[];
  classes: Entry[];
};

const day = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const endDay = () => day(new Date(Date.now() + 30 * 86400000));
const initial = () => ({
  programId: '',
  name: '',
  batch: '',
  client: '',
  day: day(new Date()),
  start: '09:00',
  end: '16:00',
  zone: 'Asia/Jakarta',
  capacity: 40
});
const format = (v: string, zone: string) =>
  new Intl.DateTimeFormat('id-ID', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v));

export default function TrainingCalendar() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/training-calendar';
  const { has } = useEnterprisePermissions(classId);
  const [from, setFrom] = useState(() => day(new Date()));
  const [to, setTo] = useState(endDay);
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState(initial);
  const [filter, setFilter] = useState('all');
  const [program, setProgram] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    const q = new URLSearchParams({ from, to });
    fetch(endpoint + '?' + q, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) {
          throw Error(
            r.status === 403
              ? 'Akses kalender ditolak.'
              : 'Periode tidak valid atau kalender gagal dimuat. Maksimum 93 hari kalender.'
          );
        }
        return r.json();
      })
      .then(d => {
        if (active) setData(d);
      })
      .catch(e => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [endpoint, from, to, revision]);

  const classes = data?.classes || [];
  const visible = classes.filter(c => (filter === 'all' || c.status === filter) && (program === 'all' || c.programId === program));
  const canCreate = has('calendar.create');

  function patch(p: Partial<ReturnType<typeof initial>>) {
    setDraft(d => ({ ...d, ...p }));
    setNotice('');
    setCreated(null);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!canCreate || busy || !data) return;
    setBusy(true);
    setError('');
    setNotice('');
    setCreated(null);
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft)
      });
      if (!r.ok) {
        throw Error(
          r.status === 422
            ? 'Jadwal bentrok, materi belum published, atau parameter tidak valid.'
            : r.status === 403
              ? 'Akses ditolak.'
              : 'Jadwal gagal disimpan.'
        );
      }
      const d = await r.json();
      setCreated(d.classId);
      setNotice('Kelas berhasil dijadwalkan.');
      setDraft(initial());
      setRevision(n => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  }

  function exportIcs() {
    if (!data || !visible.length) return;
    const ics = buildIcsCalendar(
      `TrainLive — ${data.organization}`,
      visible.map(c => ({
        id: c.id,
        summary: `${c.name} (Batch ${c.batch})`,
        description: `Program: ${c.program} | Status: ${c.status} | Kapasitas: ${c.capacity}`,
        startAt: c.startAt,
        endAt: c.endAt,
        timezone: c.timezone
      }))
    );
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `trainlive-calendar-${from}-${to}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M07 / Training Calendar & Scheduling"
      title="Kalender & Penjadwalan Pelatihan"
      subtitle={`${data?.organization || 'Jadwal kelas lintas program'} — mendukung penjadwalan zona waktu WIB, WITA, WIT, deteksi bentrok, dan ekspor iCalendar (.ics).`}
      actions={
        data && (
          <button
            type="button"
            disabled={!visible.length}
            onClick={exportIcs}
            className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white shadow disabled:opacity-50"
          >
            Export iCalendar (.ics)
          </button>
        )
      }
    >
      <section className="workspace-card grid gap-3 p-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Dari tanggal (WIB)
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="field-input mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Sampai tanggal (WIB)
          <input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} className="field-input mt-1" />
        </label>
      </section>

      <AlertBanner kind="error" message={error} />
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          {notice}{' '}
          {created && (
            <a className="font-extrabold underline" href={'/host/' + created}>
              Buka kelas baru →
            </a>
          )}
        </div>
      )}
      {!data && !error && <LoadingState label="Memuat jadwal pelatihan..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Total Kelas" value={classes.length} />
            <KpiCard label="Scheduled" value={classes.filter(c => c.status === 'scheduled').length} tone="amber" />
            <KpiCard label="Live" value={classes.filter(c => c.status === 'live').length} tone="teal" />
            <KpiCard label="Kapasitas Total" value={classes.reduce((n, c) => n + c.capacity, 0)} />
          </section>

          {canCreate && (
            <form onSubmit={save} className="workspace-card space-y-4 p-5">
              <h2 className="text-lg font-extrabold">Jadwalkan Kelas Baru</h2>
              <p className="text-xs text-slate-600">Anda menjadi fasilitator kelas baru. Hanya program dengan materi published yang dapat dipilih.</p>
              <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Program
                  <select required value={draft.programId} onChange={e => patch({ programId: e.target.value })} className="field-input mt-1">
                    <option value="">Pilih program</option>
                    {data.programs.map(p => (
                      <option key={p.id} value={p.id}>{p.code} — {p.title}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Nama kelas
                  <input required minLength={3} maxLength={160} value={draft.name} onChange={e => patch({ name: e.target.value })} className="field-input mt-1" />
                </label>
                <label className="text-sm font-semibold">
                  Batch
                  <input required pattern="[A-Za-z0-9_-]{1,32}" value={draft.batch} onChange={e => patch({ batch: e.target.value })} className="field-input mt-1 font-mono" />
                </label>
                <label className="text-sm font-semibold">
                  Nama institusi / klien
                  <input required minLength={2} maxLength={160} value={draft.client} onChange={e => patch({ client: e.target.value })} className="field-input mt-1" />
                </label>
                <label className="text-sm font-semibold">
                  Tanggal
                  <input required type="date" value={draft.day} onChange={e => patch({ day: e.target.value })} className="field-input mt-1" />
                </label>
                <label className="text-sm font-semibold">
                  Zona waktu
                  <select value={draft.zone} onChange={e => patch({ zone: e.target.value })} className="field-input mt-1">
                    <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                    <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                    <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Mulai
                  <input required type="time" value={draft.start} onChange={e => patch({ start: e.target.value })} className="field-input mt-1" />
                </label>
                <label className="text-sm font-semibold">
                  Selesai
                  <input required type="time" value={draft.end} onChange={e => patch({ end: e.target.value })} className="field-input mt-1" />
                </label>
                <label className="text-sm font-semibold">
                  Kapasitas peserta
                  <input required type="number" min={1} max={10000} step={1} value={draft.capacity} onChange={e => patch({ capacity: Number(e.target.value) })} className="field-input mt-1" />
                </label>
              </fieldset>
              <button type="submit" disabled={busy || !canCreate || !data.programs.length} className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                Simpan Jadwal
              </button>
            </form>
          )}

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Agenda Kelas</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Status
                <select value={filter} onChange={e => setFilter(e.target.value)} className="field-input mt-1">
                  {['all', 'scheduled', 'live', 'closed', 'archived'].map(s => (
                    <option key={s} value={s}>{s === 'all' ? 'Semua' : s}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Program
                <select value={program} onChange={e => setProgram(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  {Array.from(new Map(classes.map(c => [c.programId, c.program]))).map(([pid, title]) => (
                    <option key={pid} value={pid}>{title}</option>
                  ))}
                </select>
              </label>
            </div>
            {!visible.length ? (
              <EmptyState title="Tidak ada jadwal sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Program / Kelas</th>
                      <th>Batch</th>
                      <th>Mulai — Selesai</th>
                      <th>Kapasitas</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(c => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.name}</strong>
                          <p className="text-xs text-slate-600">{c.program}</p>
                        </td>
                        <td className="font-mono font-bold">{c.batch}</td>
                        <td>
                          <div>{format(c.startAt, c.timezone)} — {format(c.endAt, c.timezone)}</div>
                          <div className="text-xs text-slate-500">{c.timezone}</div>
                        </td>
                        <td className="tabular-nums">{c.capacity}</td>
                        <td><StatusBadge status={c.status === 'live' ? 'active' : c.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
