'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Evaluation = {
  classId: string;
  joined: number;
  reaction: {
    id: string;
    key: string;
    title: string;
    responses: number;
    responsePct: number | null;
    scaleQuestions: {
      position: number;
      label: string;
      scale: number;
      validCount: number;
      mean: number | null;
      indexPct: number | null;
    }[];
  }[];
  learning: {
    preMean: number | null;
    postMean: number | null;
    pairedGain: number | null;
    paired: number;
    passRateEnrolled: number | null;
  };
  practice: { reviewed: number; meanScore: number | null };
  behavior: { stage: string; records: number; sent: number; completed: number; completionPct: number | null }[];
};

type L3Item = {
  id: string;
  participantId: string;
  participantName: string;
  actionPlan: string;
  evidence: string;
  supervisorName: string;
  rating: number;
  status: 'submitted' | 'verified';
  recordedAt: string;
  verifiedAt: string | null;
  verificationNote: string | null;
  ownRecord: boolean;
};

type L4Item = {
  id: string;
  kpiName: string;
  baseline: number;
  target: number;
  observed: number;
  unit: string;
  period: string;
  evidenceRef: string;
  status: 'proposed' | 'verified';
  recordedAt: string;
  verifiedAt: string | null;
  verificationNote: string | null;
  ownRecord: boolean;
};

type EvidenceRegister = {
  classId: string;
  canWrite: boolean;
  canVerify: boolean;
  participants: { id: string; name: string }[];
  behaviorSummary: { total: number; verified: number; verifiedMeanRating: number | null };
  behaviorEvidence: L3Item[];
  resultSummary: { total: number; verified: number };
  businessResults: L4Item[];
};

const fmt = (n: number | null | undefined, suffix = '') =>
  n === null || n === undefined ? '—' : n.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + suffix;

export default function TrainingEvaluation() {
  const { classId } = useParams<{ classId: string }>();
  const baseEndpoint = `/api/class/${encodeURIComponent(classId)}/training-evaluation`;
  const evidenceEndpoint = `${baseEndpoint}/evidence`;

  const [data, setData] = useState<Evaluation | null>(null);
  const [ev, setEv] = useState<EvidenceRegister | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  // L3 form state
  const [l3Participant, setL3Participant] = useState('');
  const [l3Plan, setL3Plan] = useState('');
  const [l3Evidence, setL3Evidence] = useState('');
  const [l3Supervisor, setL3Supervisor] = useState('');
  const [l3Rating, setL3Rating] = useState('4');

  // L4 form state
  const [l4Kpi, setL4Kpi] = useState('');
  const [l4Baseline, setL4Baseline] = useState('');
  const [l4Target, setL4Target] = useState('');
  const [l4Observed, setL4Observed] = useState('');
  const [l4Unit, setL4Unit] = useState('%');
  const [l4Period, setL4Period] = useState('');
  const [l4Ref, setL4Ref] = useState('');

  // Independent verification state
  const [verifyTarget, setVerifyTarget] = useState<{ kind: 'l3' | 'l4'; id: string; label: string } | null>(null);
  const [verifyNote, setVerifyNote] = useState('');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setEv(null);
    setError('');
    Promise.all([
      fetch(baseEndpoint, { cache: 'no-store', signal: controller.signal }).then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses evaluasi ditolak.' : 'Data evaluasi gagal dimuat.');
        return r.json();
      }),
      fetch(evidenceEndpoint, { cache: 'no-store', signal: controller.signal }).then(async r => (r.ok ? r.json() : null))
    ])
      .then(([d, e]) => {
        if (active && d.classId === classId) setData(d);
        if (active && e && e.classId === classId) setEv(e);
      })
      .catch(err => {
        if (active && err.name !== 'AbortError') setError(err.message);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [classId, baseEndpoint, evidenceEndpoint, revision]);

  async function postEvidence(body: Record<string, unknown>, msg: string, reset?: () => void) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(evidenceEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw Error(d.error || 'Tindakan evaluasi ditolak.');
      }
      reset?.();
      setNotice(msg);
      setRevision(v => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operasi gagal.');
    } finally {
      setBusy(false);
    }
  }

  function submitL3(e: FormEvent) {
    e.preventDefault();
    void postEvidence(
      {
        action: 'record_l3',
        participantId: l3Participant,
        actionPlan: l3Plan,
        evidence: l3Evidence,
        supervisorName: l3Supervisor,
        rating: Number(l3Rating)
      },
      'Bukti perubahan perilaku (Level 3) dicatat. Memerlukan verifikasi independen sebelum dinyatakan tercapai.',
      () => {
        setL3Participant('');
        setL3Plan('');
        setL3Evidence('');
        setL3Supervisor('');
      }
    );
  }

  function submitL4(e: FormEvent) {
    e.preventDefault();
    void postEvidence(
      {
        action: 'record_l4',
        kpiName: l4Kpi,
        baseline: Number(l4Baseline),
        target: Number(l4Target),
        observed: Number(l4Observed),
        unit: l4Unit,
        period: l4Period,
        evidenceRef: l4Ref
      },
      'Usulan dampak bisnis (Level 4) dicatat. Memerlukan verifikasi independen sebelum dinyatakan tercapai.',
      () => {
        setL4Kpi('');
        setL4Baseline('');
        setL4Target('');
        setL4Observed('');
        setL4Period('');
        setL4Ref('');
      }
    );
  }

  const m = data?.classId === classId ? data : null;

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M17 / Kirkpatrick Evaluation Model"
      title="Training Effectiveness & Impact"
      subtitle="Evaluasi 4 level Kirkpatrick berbasis bukti aktual: Reaction (L1), Learning (L2), Behavior (L3), dan Business Results (L4). Level 3 & 4 hanya diakui setelah verifikasi independen."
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
      <AlertBanner kind="success" message={notice} />
      {!m && !error && <LoadingState label="Memuat evaluasi Kirkpatrick..." />}

      {m && (
        <>
          <section className="workspace-card space-y-3 p-5">
            <h2 className="text-xl font-extrabold">Level 1 — Reaction</h2>
            <p className="text-sm text-slate-600">Peserta bergabung: <strong>{m.joined}</strong></p>
            {m.reaction.map(s => (
              <article key={s.id} className="rounded-xl border border-[#dce9ec] bg-[#fafdfd] p-4">
                <h3 className="font-bold">{s.title}</h3>
                <p className="text-sm text-slate-700">{s.responses} respons · {fmt(s.responsePct, '%')} terhadap peserta bergabung</p>
                <progress className="mt-2 w-full" max={Math.max(1, m.joined)} value={Math.min(m.joined, s.responses)} />
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {s.scaleQuestions?.map(q => (
                    <div key={q.position} className="rounded-lg border bg-white p-3">
                      <p className="text-sm font-semibold">{q.label}</p>
                      <p className="mt-1 text-sm font-bold text-[#0b796f]">
                        {q.mean === null ? 'Skor disupresi (minimal 3 jawaban valid)' : `${fmt(q.mean)} / ${q.scale} · ${fmt(q.indexPct, '%')}`}
                      </p>
                      <p className="text-xs text-slate-500">{q.validCount} jawaban valid</p>
                    </div>
                  ))}
                </div>
              </article>
            ))}
            {!m.reaction.length && <EmptyState title="Belum ada survey evaluasi yang ditutup" />}
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-xl font-extrabold">Level 2 — Learning</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <KpiCard label="Pre-Test Mean" value={fmt(m.learning.preMean)} />
              <KpiCard label="Post-Test Mean" value={fmt(m.learning.postMean)} tone="teal" />
              <KpiCard label="Paired Learning Gain" value={fmt(m.learning.pairedGain, ' poin')} tone="teal" hint={`${m.learning.paired} responden berpasangan`} />
              <KpiCard label="Pass Rate Enrolled (75)" value={fmt(m.learning.passRateEnrolled, '%')} />
              <KpiCard label="Worksheet Mean" value={fmt(m.practice.meanScore)} hint={`${m.practice.reviewed} worksheet direview`} />
              <KpiCard label="Peserta Bergabung" value={m.joined} />
            </div>
          </section>

          <section className="workspace-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold">Level 3 — Behavior (Workplace Application Evidence)</h2>
              {ev && (
                <StatusBadge
                  status={ev.behaviorSummary.verified > 0 ? 'verified' : 'pending'}
                  label={ev.behaviorSummary.verified > 0 ? `${ev.behaviorSummary.verified} Terverifikasi (Rata-rata ${fmt(ev.behaviorSummary.verifiedMeanRating)}/5)` : 'Belum ada bukti L3 terverifikasi'}
                />
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="workspace-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Tahap Follow-up</th>
                    <th>Records</th>
                    <th>Sent</th>
                    <th>Completed</th>
                    <th>Completion</th>
                  </tr>
                </thead>
                <tbody>
                  {m.behavior.map(f => (
                    <tr key={f.stage}>
                      <td className="font-bold">{f.stage.toUpperCase().replace('H', 'H+')}</td>
                      <td>{f.records}</td>
                      <td>{f.sent}</td>
                      <td>{f.completed}</td>
                      <td>{fmt(f.completionPct, '%')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {ev?.canWrite && (
              <form onSubmit={submitL3} className="space-y-3 rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-4">
                <h3 className="font-bold">Catat Bukti Penerapan Perilaku &amp; Review Atasan (L3)</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-sm font-semibold">
                    Peserta
                    <select required value={l3Participant} onChange={e => setL3Participant(e.target.value)} className="field-input mt-1">
                      <option value="">Pilih peserta</option>
                      {ev.participants.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    Nama Atasan / Supervisor
                    <input required minLength={2} maxLength={160} value={l3Supervisor} onChange={e => setL3Supervisor(e.target.value)} className="field-input mt-1" />
                  </label>
                  <label className="text-sm font-semibold">
                    Penilaian Penerapan (1–5)
                    <select value={l3Rating} onChange={e => setL3Rating(e.target.value)} className="field-input mt-1">
                      {[1, 2, 3, 4, 5].map(r => (
                        <option key={r} value={r}>{r} / 5</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block text-sm font-semibold">
                  Ringkasan Action Plan (min 10 karakter)
                  <textarea required minLength={10} maxLength={1000} value={l3Plan} onChange={e => setL3Plan(e.target.value)} className="field-input field-area mt-1" />
                </label>
                <label className="block text-sm font-semibold">
                  Bukti Penerapan di Tempat Kerja (min 10 karakter)
                  <textarea required minLength={10} maxLength={1000} value={l3Evidence} onChange={e => setL3Evidence(e.target.value)} className="field-input field-area mt-1" />
                </label>
                <button disabled={busy} type="submit" className="rounded-xl bg-[#0b796f] px-4 py-2 text-sm font-extrabold text-white">
                  Simpan Bukti L3
                </button>
              </form>
            )}

            {ev && ev.behaviorEvidence.length > 0 && (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Peserta / Supervisor</th>
                      <th>Action Plan &amp; Bukti</th>
                      <th>Skor</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ev.behaviorEvidence.map(item => (
                      <tr key={item.id}>
                        <td>
                          <div className="font-bold">{item.participantName}</div>
                          <div className="text-xs text-slate-600">Supervisor: {item.supervisorName}</div>
                        </td>
                        <td className="max-w-md text-xs">
                          <div><strong>Plan:</strong> {item.actionPlan}</div>
                          <div className="mt-1"><strong>Bukti:</strong> {item.evidence}</div>
                        </td>
                        <td className="font-bold">{item.rating}/5</td>
                        <td><StatusBadge status={item.status} /></td>
                        <td>
                          {item.status === 'submitted' && ev.canVerify && !item.ownRecord ? (
                            <button type="button" onClick={() => { setVerifyTarget({ kind: 'l3', id: item.id, label: `L3 ${item.participantName}` }); setVerifyNote(''); }} className="text-xs font-bold text-teal-800 underline">
                              Verifikasi Independen
                            </button>
                          ) : item.status === 'submitted' && item.ownRecord ? (
                            <span className="text-xs text-slate-500">Menunggu checker independen</span>
                          ) : (
                            <span className="text-xs text-slate-500">{item.verificationNote || 'Terverifikasi'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="workspace-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold">Level 4 — Results (Business KPI &amp; Impact Evidence)</h2>
              {ev && (
                <StatusBadge
                  status={ev.resultSummary.verified > 0 ? 'verified' : 'pending'}
                  label={ev.resultSummary.verified > 0 ? `${ev.resultSummary.verified} KPI Bisnis Terverifikasi` : 'Belum ada bukti L4 terverifikasi'}
                />
              )}
            </div>
            <p className="text-xs text-slate-600">
              Dampak bisnis hanya dinyatakan terukur setelah baseline, target, realisasi observasi, periode pengukuran, dan referensi bukti diverifikasi oleh pemeriksa independen.
            </p>

            {ev?.canWrite && (
              <form onSubmit={submitL4} className="space-y-3 rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-4">
                <h3 className="font-bold">Catat Pengukuran Dampak Bisnis (L4)</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-sm font-semibold sm:col-span-2">
                    Nama KPI Bisnis
                    <input required minLength={4} maxLength={160} value={l4Kpi} onChange={e => setL4Kpi(e.target.value)} placeholder="SLA Penyelesaian Keluhan Nasabah" className="field-input mt-1" />
                  </label>
                  <label className="text-sm font-semibold">
                    Satuan
                    <input required minLength={1} maxLength={40} value={l4Unit} onChange={e => setL4Unit(e.target.value)} placeholder="%, jam, IDR" className="field-input mt-1" />
                  </label>
                  <label className="text-sm font-semibold">
                    Baseline
                    <input required type="number" step="0.01" value={l4Baseline} onChange={e => setL4Baseline(e.target.value)} className="field-input mt-1" />
                  </label>
                  <label className="text-sm font-semibold">
                    Target
                    <input required type="number" step="0.01" value={l4Target} onChange={e => setL4Target(e.target.value)} className="field-input mt-1" />
                  </label>
                  <label className="text-sm font-semibold">
                    Observasi Aktual
                    <input required type="number" step="0.01" value={l4Observed} onChange={e => setL4Observed(e.target.value)} className="field-input mt-1" />
                  </label>
                  <label className="text-sm font-semibold">
                    Periode Pengukuran
                    <input required minLength={4} maxLength={80} value={l4Period} onChange={e => setL4Period(e.target.value)} placeholder="Q4 2026 (H+60)" className="field-input mt-1" />
                  </label>
                  <label className="text-sm font-semibold sm:col-span-2">
                    Referensi Dokumen Bukti Independen (min 8 karakter)
                    <input required minLength={8} maxLength={300} value={l4Ref} onChange={e => setL4Ref(e.target.value)} placeholder="QA-REPORT-2026-Q4 / Audit Memo" className="field-input mt-1" />
                  </label>
                </div>
                <button disabled={busy} type="submit" className="rounded-xl bg-[#0b796f] px-4 py-2 text-sm font-extrabold text-white">
                  Simpan Pengukuran L4
                </button>
              </form>
            )}

            {ev && ev.businessResults.length === 0 ? (
              <EmptyState title="Belum ada pengukuran KPI bisnis (L4)" description="Tambahkan baseline, target, realisasi, dan referensi dokumen bukti untuk diverifikasi secara independen." />
            ) : (
              ev && (
                <div className="overflow-x-auto">
                  <table className="workspace-table w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th>KPI / Periode</th>
                        <th>Baseline → Target → Aktual</th>
                        <th>Referensi Bukti</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ev.businessResults.map(r => (
                        <tr key={r.id}>
                          <td>
                            <div className="font-bold">{r.kpiName}</div>
                            <div className="text-xs text-slate-600">{r.period}</div>
                          </td>
                          <td className="font-mono text-xs font-bold">
                            {r.baseline} → {r.target} → <span className="text-[#0b796f]">{r.observed}</span> {r.unit}
                          </td>
                          <td className="text-xs">{r.evidenceRef}</td>
                          <td><StatusBadge status={r.status} /></td>
                          <td>
                            {r.status === 'proposed' && ev.canVerify && !r.ownRecord ? (
                              <button type="button" onClick={() => { setVerifyTarget({ kind: 'l4', id: r.id, label: `L4 ${r.kpiName}` }); setVerifyNote(''); }} className="text-xs font-bold text-teal-800 underline">
                                Verifikasi Independen
                              </button>
                            ) : r.status === 'proposed' && r.ownRecord ? (
                              <span className="text-xs text-slate-500">Menunggu checker independen</span>
                            ) : (
                              <span className="text-xs text-slate-500">{r.verificationNote || 'Terverifikasi'}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}

            {verifyTarget && (
              <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                <h3 className="font-bold">Verifikasi Independen: {verifyTarget.label}</h3>
                <label className="block text-sm">
                  Catatan verifikasi independen (min 10 karakter)
                  <textarea maxLength={1000} value={verifyNote} onChange={e => setVerifyNote(e.target.value)} className="field-input field-area mt-1" />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy || verifyNote.trim().length < 10}
                    onClick={() =>
                      void postEvidence(
                        verifyTarget.kind === 'l3'
                          ? { action: 'verify_l3', evidenceId: verifyTarget.id, note: verifyNote }
                          : { action: 'verify_l4', resultId: verifyTarget.id, note: verifyNote },
                        'Bukti evaluasi berhasil diverifikasi secara independen.',
                        () => { setVerifyTarget(null); setVerifyNote(''); }
                      )
                    }
                    className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white"
                  >
                    Konfirmasi Verifikasi
                  </button>
                  <button type="button" onClick={() => setVerifyTarget(null)} className="rounded-xl border bg-white px-4 py-2 text-xs">
                    Batal
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
