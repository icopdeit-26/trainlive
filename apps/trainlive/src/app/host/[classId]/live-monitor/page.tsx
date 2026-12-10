'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Item = {
  id: string;
  key: string;
  title: string;
  type: string;
  state: string;
  timer: number;
  openedAt: string | null;
  deadline: string | null;
  responses: number;
};

type Monitor = {
  classId: string;
  status: string;
  capacity: number;
  serverTime: string;
  joined: number;
  recentlySeen: number;
  items: Item[];
};

const seconds = (deadline: string | null, now: number) => (deadline ? Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000)) : null);
const duration = (s: number | null) => (s === null ? 'Tanpa batas' : String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'));

export default function LiveMonitor() {
  const { classId } = useParams<{ classId: string }>();
  const [data, setData] = useState<Monitor | null>(null);
  const [error, setError] = useState('');
  const [last, setLast] = useState(0);
  const [offset, setOffset] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const [paused, setPaused] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    setData(null);
    setLast(0);
    setError('');
    if (paused) return;
    async function poll() {
      if (!active) return;
      if (document.visibilityState === 'hidden') {
        timer = setTimeout(poll, 5000);
        return;
      }
      controller = new AbortController();
      const started = Date.now();
      const abort = setTimeout(() => controller?.abort(), 10000);
      let next = 3000;
      try {
        const r = await fetch('/api/class/' + encodeURIComponent(classId) + '/live-monitor', { cache: 'no-store', signal: controller.signal });
        if (r.status === 401 || r.status === 403) {
          if (active) {
            setData(null);
            setLast(0);
            setError('Akses sesi ditolak. Masuk kembali melalui konsol staff.');
          }
          return;
        }
        if (!r.ok) throw Error('Monitor gagal dimuat.');
        const d: Monitor = await r.json();
        if (d.classId !== classId || !Number.isFinite(Date.parse(d.serverTime))) throw Error('Data sesi tidak valid.');
        const ended = Date.now();
        if (active) {
          setOffset(Date.parse(d.serverTime) - (started + ended) / 2);
          setClock(ended);
          setData(d);
          setLast(ended);
          setError('');
        }
      } catch (e) {
        next = 8000;
        if (active) setError(e instanceof Error ? e.message : 'Koneksi monitor gagal.');
      } finally {
        clearTimeout(abort);
      }
      if (active) timer = setTimeout(poll, next);
    }
    void poll();
    return () => {
      active = false;
      controller?.abort();
      if (timer) clearTimeout(timer);
    };
  }, [classId, paused, revision]);

  const visible = data?.classId === classId ? data : null;
  const stale = !!last && clock - last > 15000;
  const open = visible?.items.filter(i => i.state === 'open') || [];
  const rate = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M11 / Interactive Live Training"
      title="Live Session Monitor"
      subtitle="Monitoring read-only secara berkala untuk partisipasi & countdown server. Kontrol buka, tutup, dan reveal tetap melalui konsol fasilitator."
      backLabel="Kembali ke konsol fasilitator"
      showEnterpriseNav={false}
      actions={
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPaused(p => !p)} className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20">
            {paused ? 'Lanjutkan Monitor' : 'Jeda Monitor'}
          </button>
          <button disabled={paused} type="button" onClick={() => setRevision(v => v + 1)} className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">
            Refresh
          </button>
        </div>
      }
    >
      <p role="status" className="text-xs font-semibold text-slate-600">
        {paused ? 'Monitor dijeda' : last ? 'Data terakhir: ' + new Date(last).toLocaleTimeString('id-ID') : error ? 'Tidak tersedia' : 'Memuat...'}
      </p>
      <AlertBanner kind="error" message={error} />
      {stale && <AlertBanner kind="info" message="Data tidak mutakhir (>15 detik). Countdown tidak dapat dijadikan dasar penutupan aktivitas." />}
      {!visible && !error && <LoadingState label="Menghubungkan ke sesi live..." />}

      {visible && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Status Kelas" value={visible.status} tone={visible.status === 'live' ? 'teal' : 'neutral'} />
            <KpiCard label="Peserta Bergabung" value={`${visible.joined} / ${visible.capacity}`} tone="teal" />
            <KpiCard label="Terlihat 90 Detik" value={visible.recentlySeen} />
            <KpiCard label="Aktivitas Terbuka" value={open.length} tone={open.length > 0 ? 'amber' : 'neutral'} />
          </section>

          <section className="workspace-card space-y-3 p-5">
            <h2 className="text-lg font-extrabold">Aktivitas Terbuka</h2>
            {!open.length ? (
              <EmptyState title="Tidak ada aktivitas yang sedang terbuka" />
            ) : (
              open.map(i => (
                <article key={i.id} className="rounded-xl border border-[#cde5e0] bg-[#f4fbf9] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-extrabold text-[#0c253b]">{i.title}</h3>
                    <StatusBadge status="active" label="OPEN" />
                  </div>
                  <p className="mt-1 text-sm">{i.responses} respons / {visible.joined} peserta bergabung ({rate(i.responses, visible.joined)}%)</p>
                  <progress className="mt-2 w-full" max={100} value={Math.min(100, rate(i.responses, visible.joined))} />
                  <p className="mt-2 text-2xl font-black tabular-nums text-[#0b796f]">{stale ? '—' : duration(seconds(i.deadline, clock + offset))}</p>
                  <p className="text-xs text-slate-600">Estimasi waktu server, bukan perintah penutupan otomatis.</p>
                </article>
              ))
            )}
          </section>

          <section className="workspace-card space-y-3 p-5">
            <h2 className="text-lg font-extrabold">Activity Timeline</h2>
            <div className="overflow-x-auto">
              <table className="workspace-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Aktivitas</th>
                    <th>Tipe</th>
                    <th>Status</th>
                    <th>Respons</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.items.map(i => (
                    <tr key={i.id}>
                      <td className="font-semibold">{i.title}</td>
                      <td className="font-mono text-xs">{i.type}</td>
                      <td><StatusBadge status={i.state === 'open' ? 'active' : i.state === 'revealed' ? 'completed' : i.state} /></td>
                      <td className="font-bold tabular-nums">{i.responses}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-600">
              Aktivitas peserta diestimasi dari `last_seen_at`, bukan bukti kehadiran formal. Monitor tidak menampilkan item tersembunyi.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
