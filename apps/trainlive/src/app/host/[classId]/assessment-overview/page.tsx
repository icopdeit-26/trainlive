'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EnterpriseShell, KpiCard, LoadingState } from '@/components/EnterpriseShell';

type Metrics = {
  classId: string;
  passingGrade: number;
  joined: number;
  preSubmitted: number;
  postSubmitted: number;
  paired: number;
  passed: number;
  preMean: number | null;
  postMean: number | null;
  pairedGain: number | null;
  passRateEnrolled: number | null;
  passRateSubmitted: number | null;
};

const fmt = (n: number | null, suffix = '') => (n === null ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + suffix);

export default function AssessmentOverview() {
  const { classId } = useParams<{ classId: string }>();
  const [grade, setGrade] = useState(75);
  const [data, setData] = useState<Metrics | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setError('');
    fetch('/api/class/' + encodeURIComponent(classId) + '/assessment-overview?passingGrade=' + grade, {
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses asesmen ditolak.' : 'Data asesmen gagal dimuat.');
        return r.json();
      })
      .then(d => {
        if (active && d.classId === classId && d.passingGrade === grade) setData(d);
      })
      .catch(e => {
        if (active && e.name !== 'AbortError') setError(e.message);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [classId, grade, revision]);

  const m = data?.classId === classId && data.passingGrade === grade ? data : null;

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M12 / Assessment & Examination"
      title="Learning Effectiveness & Assessment Analytics"
      subtitle="Statistik asesmen (pre-test, post-test, learning gain, dan simulasi passing grade) dari item yang telah ditutup atau direveal."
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
      <section className="workspace-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-bold">
            Passing grade simulasi
            <select value={grade} onChange={e => setGrade(Number(e.target.value))} className="rounded-xl border border-[#cadce1] bg-white px-3 py-2 text-sm">
              {Array.from({ length: 101 }, (_, i) => i).map(n => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
          <p className="text-xs text-slate-600">Parameter analisis saja; tidak mengubah skor, kebijakan kelulusan resmi (75), atau sertifikat.</p>
        </div>
      </section>

      <AlertBanner kind="error" message={error} />
      {!m && !error && <LoadingState label="Memuat statistik asesmen..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Pre-Test Mean" value={fmt(m.preMean)} />
            <KpiCard label="Post-Test Mean" value={fmt(m.postMean)} tone="teal" />
            <KpiCard label="Paired Learning Gain" value={fmt(m.pairedGain, ' poin')} tone="teal" />
            <KpiCard label="Pass Rate Enrolled" value={fmt(m.passRateEnrolled, '%')} tone="teal" />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Partisipasi Asesmen</h2>
            {(
              [
                ['Peserta bergabung', m.joined],
                ['Pre-test submitted', m.preSubmitted],
                ['Post-test submitted', m.postSubmitted],
                ['Paired respondents', m.paired],
                [`Memenuhi passing grade (${m.passingGrade})`, m.passed]
              ] as const
            ).map(([t, n]) => (
              <div key={t}>
                <div className="flex justify-between text-sm font-semibold">
                  <span>{t}</span>
                  <span className="tabular-nums">{n}</span>
                </div>
                <progress className="mt-1 w-full" max={Math.max(1, m.joined)} value={Number(n)} />
              </div>
            ))}
            <p className="text-sm font-bold text-[#0c253b]">Pass rate peserta yang submit post-test: {fmt(m.passRateSubmitted, '%')}</p>
            <p className="text-xs text-slate-600">
              Paired gain menggunakan peserta yang mengikuti kedua tes. Rata-rata pre dan post dapat memiliki populasi berbeda. Tanda — berarti denominator atau data belum tersedia.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
