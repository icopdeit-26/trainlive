'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Data = {
  classId: string;
  asOf: string;
  database: { connected: boolean; probeMs: number; preflightReady: boolean };
  process: { uptimeSeconds?: number; uptimeSec: number; rssMiB: number; heapUsedMiB: number };
  telemetry: {
    windowMinutes: number;
    startedAt: string;
    transactions: number;
    failed: number;
    averageMs: number | null;
    p95UpperMs: number | null;
    maxMs: number | null;
    overflow: number;
  };
  backup: {
    status: string;
    checkedAt: string | null;
    lastSuccessAt: string | null;
    freshness: string;
    encrypted?: boolean | null;
    encryptionMode?: string;
    offsiteSynced?: boolean | null;
  };
};

const fmt = (v: number | null, suffix = '') => (v === null ? '—' : v.toLocaleString('id-ID') + suffix);
const time = (s: string | null) => (s ? new Date(s).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : 'Belum diketahui');

export default function SystemOperations() {
  const { classId } = useParams<{ classId: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    setData(null);
    setError('');
    async function load() {
      if (!active) return;
      controller = new AbortController();
      let stop = false;
      const timeout = setTimeout(() => controller?.abort(), 10000);
      try {
        const r = await fetch('/api/class/' + encodeURIComponent(classId) + '/system-operations', {
          cache: 'no-store',
          signal: controller.signal
        });
        if (!r.ok) {
          stop = r.status === 401 || r.status === 403;
          throw Error(stop ? 'Akses operasi ditolak (khusus Platform Super Admin).' : 'Snapshot operasi tidak tersedia.');
        }
        const d = await r.json();
        if (d.classId !== classId) throw Error('Snapshot tidak sesuai kelas.');
        if (active) {
          setData(d);
          setError('');
        }
      } catch (e) {
        if (active && (!(e instanceof Error) || e.name !== 'AbortError')) {
          setData(null);
          setError(e instanceof Error ? e.message : 'Snapshot gagal dimuat.');
        }
      } finally {
        clearTimeout(timeout);
        if (active && !paused && !stop) timer = setTimeout(load, 30000);
      }
    }
    void load();
    return () => {
      active = false;
      controller?.abort();
      if (timer) clearTimeout(timer);
    };
  }, [classId, revision, paused]);

  const m = data?.classId === classId ? data : null;

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M20 / System Administration & Operations"
      title="System Operations Center"
      subtitle="Monitoring infrastruktur read-only (khusus Platform Super Admin). Backup dan restore hanya dieksekusi melalui operator Hostinger VPS."
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRevision(v => v + 1)}
            className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setPaused(v => !v)}
            className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            {paused ? 'Lanjutkan Auto-Refresh' : 'Jeda Auto-Refresh'}
          </button>
        </div>
      }
    >
      <AlertBanner kind="error" message={error} />
      {!m && !error && <LoadingState label="Memuat snapshot operasional..." />}

      {m && (
        <>
          <p className="text-xs font-semibold text-slate-600">
            Snapshot: {time(m.asOf)} WIB · {paused ? 'Auto-refresh dijeda' : 'Refresh otomatis setiap 30 detik'}
          </p>

          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Database Connected" value={m.database.connected ? 'Ya' : 'Tidak'} tone={m.database.connected ? 'teal' : 'rose'} />
            <KpiCard label="Database Preflight" value={m.database.preflightReady ? 'Ready' : 'Not Ready'} tone={m.database.preflightReady ? 'teal' : 'rose'} />
            <KpiCard label="Database Probe" value={fmt(m.database.probeMs, ' ms')} />
            <KpiCard label="Process Uptime" value={fmt(m.process.uptimeSec, ' detik')} />
            <KpiCard label="RSS Memory" value={fmt(m.process.rssMiB, ' MiB')} />
            <KpiCard label="Heap Used" value={fmt(m.process.heapUsedMiB, ' MiB')} />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Transaction Telemetry (Jendela {m.telemetry.windowMinutes} Menit)</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <KpiCard label="Transactions" value={fmt(m.telemetry.transactions)} />
              <KpiCard label="Failed / Rejected" value={fmt(m.telemetry.failed)} tone={m.telemetry.failed > 0 ? 'amber' : 'neutral'} />
              <KpiCard label="Average Latency" value={fmt(m.telemetry.averageMs, ' ms')} />
              <KpiCard
                label="P95 Bucket Upper Bound"
                value={m.telemetry.p95UpperMs === null ? (m.telemetry.transactions ? '> 10.000 ms' : '—') : fmt(m.telemetry.p95UpperMs, ' ms')}
                tone="teal"
              />
              <KpiCard label="Maximum" value={fmt(m.telemetry.maxMs, ' ms')} />
              <KpiCard label="Over 10 Seconds" value={fmt(m.telemetry.overflow)} tone={m.telemetry.overflow > 0 ? 'rose' : 'neutral'} />
            </div>
            <p className="text-xs text-slate-600">
              Metrik per proses sejak {time(m.telemetry.startedAt)} WIB. Termasuk pool checkout, transaksi yang ditolak, dan probe. Bukan HTTP request latency atau SLA publik.
            </p>
          </section>

          <section className="workspace-card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">Scheduled Backup Status (Read-Only Mount)</h2>
              <div className="flex flex-wrap gap-2">
                <StatusBadge
                  status={m.backup.status === 'success' && m.backup.freshness === 'recent' ? 'active' : m.backup.status === 'failure' ? 'rejected' : 'pending'}
                  label={`${m.backup.status} · ${m.backup.freshness}`}
                />
                <StatusBadge
                  status={m.backup.encrypted === true ? 'approved' : 'pending'}
                  label={m.backup.encrypted === true ? `Encrypted (${m.backup.encryptionMode ?? 'age'})` : 'Enkripsi: belum aktif / unknown'}
                />
                <StatusBadge
                  status={m.backup.offsiteSynced === true ? 'approved' : 'pending'}
                  label={m.backup.offsiteSynced === true ? 'Offsite Synced' : 'Offsite: belum tersinkron'}
                />
              </div>
            </div>
            <p className="text-sm">Terakhir diperiksa: <strong>{time(m.backup.checkedAt)}</strong></p>
            <p className="text-sm">Terakhir berhasil: <strong>{time(m.backup.lastSuccessAt)}</strong></p>
            <p className="text-xs text-slate-600">
              Status lokal berdasarkan mount read-only `/run/trainlive-ops`. `unknown` berarti belum ada bukti. `recent` bukan pengganti uji `restore-drill.sh` dan replikasi offsite terenkripsi.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
