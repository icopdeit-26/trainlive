'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Rubric = { accuracy: number; completeness: number; analysis: number; feedback: string };
type Review = Rubric & { score: number; reviewedAt: string };
type Submission = {
  id: string;
  worksheetId: string;
  participant: string;
  unit: string;
  data: unknown;
  submittedAt: string | null;
  review: Review | null;
};
type Workspace = {
  classId: string;
  worksheets: { id: string; title: string; key: string; dueAt: string }[];
  submissions: Submission[];
};

const empty = (): Rubric => ({ accuracy: 0, completeness: 0, analysis: 0, feedback: '' });

export default function WorksheetReview() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/worksheet-review';
  const [data, setData] = useState<Workspace | null>(null);
  const [selected, setSelected] = useState('');
  const [draft, setDraft] = useState<Rubric>(empty);
  const [filter, setFilter] = useState('all');
  const [worksheet, setWorksheet] = useState('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setSelected('');
    setDraft(empty());
    setError('');
    fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Hanya fasilitator dan co-host kelas yang dapat melakukan review.' : 'Workspace gagal dimuat.');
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
  }, [endpoint, classId, revision]);

  const m = data?.classId === classId ? data : null;
  const rows = m?.submissions || [];
  const current = rows.find(s => s.id === selected);
  const visible = rows.filter(
    s =>
      (worksheet === 'all' || s.worksheetId === worksheet) &&
      (filter === 'all' || (filter === 'reviewed' ? !!s.review : !s.review)) &&
      [s.participant, s.unit].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );

  function choose(s: Submission) {
    setSelected(s.id);
    setDraft(s.review ? { accuracy: s.review.accuracy, completeness: s.review.completeness, analysis: s.review.analysis, feedback: s.review.feedback } : empty());
    setNotice('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!current || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId: current.id, ...draft })
      });
      if (!r.ok) throw Error(r.status === 403 ? 'Review tidak diizinkan.' : 'Review gagal disimpan.');
      const d = await r.json();
      setNotice(`Review tersimpan. Nilai ${d.score}/100.`);
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review gagal');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M15 / Worksheet & Practical Assignment"
      title="Practical Assessment & Rubric Review"
      subtitle="Penilaian rubrik terstruktur (Accuracy, Completeness, Analysis) dan umpan balik fasilitator tanpa mengubah jawaban peserta."
      showEnterpriseNav={false}
      actions={
        <button
          type="button"
          disabled={busy}
          onClick={() => setRevision(v => v + 1)}
          className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
        >
          Refresh
        </button>
      }
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!m && !error && <LoadingState label="Memuat submission worksheet..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Total Submission" value={rows.length} />
            <KpiCard label="Sudah Direview" value={rows.filter(s => s.review).length} tone="teal" />
            <KpiCard label="Menunggu Review" value={rows.filter(s => !s.review).length} tone="amber" />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Submitted Worksheets</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold">
                Cari nama / unit
                <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Worksheet
                <select value={worksheet} onChange={e => setWorksheet(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  {m.worksheets.map(w => (
                    <option key={w.id} value={w.id}>{w.key} — {w.title}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Status review
                <select value={filter} onChange={e => setFilter(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  <option value="pending">Menunggu</option>
                  <option value="reviewed">Direview</option>
                </select>
              </label>
            </div>
            {!visible.length ? (
              <EmptyState title="Tidak ada submission sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Peserta</th>
                      <th>Worksheet</th>
                      <th>Status / Nilai</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(s => (
                      <tr key={s.id}>
                        <td>
                          <strong>{s.participant}</strong>
                          <p className="text-xs text-slate-600">{s.unit}</p>
                        </td>
                        <td>{m.worksheets.find(w => w.id === s.worksheetId)?.title}</td>
                        <td>
                          {s.review ? (
                            <StatusBadge status="completed" label={`${s.review.score} / 100`} />
                          ) : (
                            <StatusBadge status="pending" label="Belum direview" />
                          )}
                        </td>
                        <td>
                          <button type="button" disabled={busy} onClick={() => choose(s)} className="text-xs font-extrabold text-teal-800 underline">
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {current && (
            <form onSubmit={save} className="workspace-card space-y-4 p-5">
              <h2 className="text-lg font-extrabold">Review — {current.participant}</h2>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-4 text-xs">
                {JSON.stringify(current.data, null, 2)}
              </pre>
              <fieldset disabled={busy} className="space-y-4">
                {(
                  [
                    { key: 'accuracy', label: 'Accuracy (Ketepatan)', max: 40 },
                    { key: 'completeness', label: 'Completeness (Kelengkapan)', max: 30 },
                    { key: 'analysis', label: 'Analysis (Kedalaman Analisis)', max: 30 }
                  ] as const
                ).map(r => (
                  <label key={r.key} className="block text-sm font-semibold">
                    {r.label}: <span className="font-black text-[#0b796f]">{draft[r.key]} / {r.max}</span>
                    <input
                      type="range"
                      min={0}
                      max={r.max}
                      step={1}
                      value={draft[r.key]}
                      onChange={e => setDraft(d => ({ ...d, [r.key]: Number(e.target.value) }))}
                      className="mt-1 block w-full accent-[#0b796f]"
                    />
                  </label>
                ))}
                <p className="text-xl font-black text-[#0c253b]">Total Skor Rubrik: {draft.accuracy + draft.completeness + draft.analysis} / 100</p>
                <label className="block text-sm font-semibold">
                  Feedback Fasilitator
                  <textarea maxLength={4000} value={draft.feedback} onChange={e => setDraft(d => ({ ...d, feedback: e.target.value }))} className="field-input field-area mt-1" />
                </label>
                <button type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                  Simpan Review
                </button>
              </fieldset>
            </form>
          )}
        </>
      )}
    </EnterpriseShell>
  );
}
