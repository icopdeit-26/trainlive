'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState } from '@/components/EnterpriseShell';

type Metrics = {
  classId: string;
  participants: number;
  engaged: number;
  totalPoints: number;
  awardEvents: number;
  averagePoints: number | null;
  highestPoints: number;
  distribution: { zero: number; low: number; medium: number; high: number };
  reasons: { reason: string; events: number; points: number }[];
};

const labels: Record<string, string> = {
  quiz_correct: 'Quiz benar',
  chat_read_aloud: 'Chat dibacakan',
  worksheet_complete: 'Worksheet selesai'
};

export default function GamificationOverview() {
  const { classId } = useParams<{ classId: string }>();
  const [data, setData] = useState<Metrics | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setError('');
    fetch('/api/class/' + encodeURIComponent(classId) + '/gamification-overview', { cache: 'no-store', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses gamification ditolak.' : 'Data gamification gagal dimuat.');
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

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M13 / Gamification & Engagement"
      title="Engagement & Rewards Analytics"
      subtitle="Analitik partisipasi read-only berdasarkan immutable point ledger kelas (mencegah duplikasi poin & manipulasi leaderboard)."
      showEnterpriseNav={false}
      actions={
        <button
          type="button"
          onClick={() => setRevision(v => v + 1)}
          className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
        >
          Refresh
        </button>
      }
    >
      <AlertBanner kind="error" message={error} />
      {!m && !error && <LoadingState label="Memuat data gamification..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Peserta Memperoleh Poin" value={`${m.engaged} / ${m.participants}`} tone="teal" />
            <KpiCard label="Total Poin Kelas" value={m.totalPoints.toLocaleString('id-ID')} />
            <KpiCard label="Rata-Rata Poin" value={m.averagePoints ?? '—'} />
            <KpiCard label="Poin Tertinggi" value={m.highestPoints} tone="teal" />
            <KpiCard label="Award Events" value={m.awardEvents} />
            <KpiCard label="Engagement Rate" value={m.participants ? Math.round((100 * m.engaged) / m.participants) + '%' : '—'} tone="teal" />
          </section>

          <section className="workspace-card space-y-3 p-5">
            <h2 className="text-lg font-extrabold">Distribusi Poin Peserta</h2>
            {(
              [
                ['0 poin', m.distribution.zero],
                ['1–49 poin', m.distribution.low],
                ['50–99 poin', m.distribution.medium],
                ['100+ poin', m.distribution.high]
              ] as const
            ).map(([t, n]) => (
              <div key={t}>
                <div className="flex justify-between text-sm font-semibold">
                  <span>{t}</span>
                  <span className="tabular-nums">{n} peserta</span>
                </div>
                <progress className="mt-1 w-full" max={Math.max(1, m.participants)} value={Number(n)} />
              </div>
            ))}
          </section>

          <section className="workspace-card space-y-3 p-5">
            <h2 className="text-lg font-extrabold">Sumber Reward</h2>
            {!m.reasons.length ? (
              <EmptyState title="Belum ada pemberian poin tercatat" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Aktivitas</th>
                      <th>Events</th>
                      <th>Total Poin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.reasons.map(r => (
                      <tr key={r.reason}>
                        <td className="font-semibold">{labels[r.reason] || r.reason}</td>
                        <td className="tabular-nums">{r.events}</td>
                        <td className="font-bold tabular-nums">{r.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-600">
              Poin menunjukkan partisipasi tercatat, bukan kelulusan atau kompetensi. Rentang distribusi bersifat analitis, bukan badge sertifikasi resmi.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
