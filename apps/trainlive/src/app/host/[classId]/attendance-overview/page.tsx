'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState } from '@/components/EnterpriseShell';

type Participant = {
  id: string;
  name: string;
  unit: string;
  joinedAt: string;
  lastSeenAt: string;
  heartbeatEvents: number;
  observedMinutes: number;
  firstEvent: string | null;
  lastEvent: string | null;
  observedPct: number | null;
};

type Metrics = {
  classId: string;
  status: string;
  startAt: string;
  endAt: string;
  asOf: string;
  capacity: number;
  scheduledMinutes: number;
  elapsedMinutes: number;
  joined: number;
  observed: number;
  recentlySeen: number;
  activeMinutesTotal: number;
  participants: Participant[];
};

const fmt = (v: string | null) =>
  v ? new Date(v).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Jakarta' }) : '—';

export default function AttendanceOverview() {
  const { classId } = useParams<{ classId: string }>();
  const [data, setData] = useState<Metrics | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setError('');
    fetch('/api/class/' + encodeURIComponent(classId) + '/attendance-overview', { cache: 'no-store', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses kehadiran ditolak.' : 'Data kehadiran gagal dimuat.');
        return r.json();
      })
      .then(d => {
        if (active && d.classId === classId) setData(d);
      })
      .catch(e => {
        if (active && e.name !== 'AbortError') setError(e.message);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [classId, revision]);

  const m = data?.classId === classId ? data : null;
  const rows = (m?.participants || []).filter(
    p =>
      (filter === 'all' || (filter === 'observed' ? p.observedMinutes > 0 : p.observedMinutes === 0)) &&
      [p.name, p.unit].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M14 / Attendance Management"
      title="Attendance Overview (Observed Telemetry)"
      subtitle="Monitoring aktivitas heartbeat terobservasi selama jam jadwal kelas. Bukan pengesahan kehadiran formal untuk sertifikat."
      showEnterpriseNav={false}
      actions={
        <div className="flex flex-wrap gap-2">
          <a
            href={`/host/${encodeURIComponent(classId)}/attendance-approval`}
            className="inline-flex min-h-[40px] items-center rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white no-underline shadow"
          >
            Formal Attendance Approval →
          </a>
          <button
            type="button"
            onClick={() => setRevision(v => v + 1)}
            className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            Refresh
          </button>
        </div>
      }
    >
      <AlertBanner kind="error" message={error} />
      {!m && !error && <LoadingState label="Memuat data kehadiran terobservasi..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Peserta Bergabung" value={`${m.joined} / ${m.capacity}`} tone="teal" />
            <KpiCard label="Aktivitas Terobservasi" value={m.observed} />
            <KpiCard label="Terlihat 90 Detik" value={m.recentlySeen} tone="teal" />
            <KpiCard label="Menit Jadwal Berjalan" value={`${m.elapsedMinutes} / ${m.scheduledMinutes}`} />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <div>
              <h2 className="text-lg font-extrabold">Rekap Aktivitas Peserta</h2>
              <p className="mt-1 text-xs text-slate-600">Jadwal (WIB): {fmt(m.startAt)} – {fmt(m.endAt)}. Data per {fmt(m.asOf)}.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Cari nama atau unit
                <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Filter aktivitas
                <select value={filter} onChange={e => setFilter(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  <option value="observed">Terobservasi</option>
                  <option value="none">Belum terobservasi</option>
                </select>
              </label>
            </div>
            {!rows.length ? (
              <EmptyState title="Tidak ada peserta sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Peserta / Unit</th>
                      <th>Bergabung (WIB)</th>
                      <th>Last Seen (WIB)</th>
                      <th>Heartbeat</th>
                      <th>Menit Terobservasi</th>
                      <th>Estimasi %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(p => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.name}</strong>
                          <p className="text-xs text-slate-600">{p.unit}</p>
                        </td>
                        <td>{fmt(p.joinedAt)}</td>
                        <td>{fmt(p.lastSeenAt)}</td>
                        <td className="tabular-nums">{p.heartbeatEvents}</td>
                        <td className="tabular-nums">{p.observedMinutes}</td>
                        <td className="font-bold tabular-nums">{p.observedPct === null ? '—' : p.observedPct + '%'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-600">
              Satu menit UTC yang memiliki heartbeat dihitung sebagai satu menit terobservasi. Heartbeat di luar waktu jadwal tidak dihitung. Metrik tidak membuktikan kehadiran fisik atau kelayakan sertifikat.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
