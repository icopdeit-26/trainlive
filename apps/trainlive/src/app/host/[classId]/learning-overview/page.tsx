'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Course = {
  id: string;
  code: string;
  title: string;
  status: string;
  mode: string;
  program: string;
  lessons: number;
  enrollments: number;
  completed: number;
  planned_needs: number;
};

type Data = {
  organization: string;
  courses: Course[];
  totals: { courses: number; published: number; enrollments: number; completed: number };
};

export default function LearningOverview() {
  const { classId } = useParams<{ classId: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch('/api/class/' + encodeURIComponent(classId) + '/learning-overview', { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses LMS overview ditolak.' : 'Data pembelajaran tidak dapat dimuat.');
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
  }, [classId, revision]);

  const visible = (data?.courses || []).filter(
    c =>
      (filter === 'all' || c.status === filter) &&
      [c.code, c.title, c.program].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );
  const rate = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M09 / Enterprise LMS Overview (Feature-Flagged Domain)"
      title="Learning Overview"
      subtitle={`${data?.organization || 'Monitoring pembelajaran lintas program'} — domain LMS dipisahkan secara independen dari Interactive Live Training (PH21 gate).`}
      actions={
        <button
          type="button"
          onClick={() => setRevision(v => v + 1)}
          className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
        >
          Muat Ulang
        </button>
      }
    >
      <AlertBanner kind="error" message={error} />
      {!data && !error && <LoadingState label="Memuat data pembelajaran..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Total Course" value={data.totals.courses} />
            <KpiCard label="Published" value={data.totals.published} tone="teal" />
            <KpiCard label="Enrollment" value={data.totals.enrollments} />
            <KpiCard label="Materi Selesai" value={data.totals.completed} tone="teal" />
          </section>

          <section className="workspace-card space-y-3 p-5">
            <h2 className="text-lg font-extrabold">Content Completion</h2>
            <p className="text-3xl font-black text-[#0b796f] tabular-nums">{rate(data.totals.completed, data.totals.enrollments)}%</p>
            <progress className="w-full" max={100} value={rate(data.totals.completed, data.totals.enrollments)} />
            <p className="text-xs text-slate-600">Penyelesaian lesson per enrollment, bukan kelulusan asesmen atau jumlah pegawai unik.</p>
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Course Portfolio</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Cari course atau program
                <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Status
                <select value={filter} onChange={e => setFilter(e.target.value)} className="field-input mt-1">
                  {['all', 'draft', 'published', 'archived'].map(s => (
                    <option key={s} value={s}>{s === 'all' ? 'Semua' : s}</option>
                  ))}
                </select>
              </label>
            </div>
            {!visible.length ? (
              <EmptyState title="Tidak ada course sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Course / Program</th>
                      <th>Status</th>
                      <th>Lesson</th>
                      <th>Enrollment</th>
                      <th>Completion</th>
                      <th>TNA Program</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(c => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.title}</strong>
                          <p className="text-xs text-slate-600">{c.code} · {c.program} · {c.mode}</p>
                        </td>
                        <td><StatusBadge status={c.status} /></td>
                        <td className="tabular-nums">{c.lessons}</td>
                        <td className="tabular-nums">{c.enrollments}</td>
                        <td className="tabular-nums">{c.completed} / {c.enrollments} ({rate(c.completed, c.enrollments)}%)</td>
                        <td className="tabular-nums">{c.planned_needs}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-600">
              TNA adalah jumlah kebutuhan berstatus planned pada program terkait (seluruh tahun); angka dapat berulang pada beberapa course dan bukan penugasan enrollment otomatis.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
