'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Data = {
  organization: string;
  programs: { id: string; title: string }[];
  kpi: {
    classes: number;
    live: number;
    closed: number;
    participants: number;
    capacity: number;
    graded: number;
    correct: number;
    submissions: number;
  };
  byProgram: { id: string; title: string; classes: number; participants: number }[];
  recentClasses: {
    id: string;
    name: string;
    title: string;
    status: string;
    start_at: string;
    capacity: number;
    participants: number;
    graded: number;
    correct: number;
    submissions: number;
  }[];
};

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + '%' : '—');
const fmt = (n: number) => n.toLocaleString('id-ID');

export default function ExecutiveDashboard() {
  const id = useParams<{ classId: string }>().classId;
  const { has } = useEnterprisePermissions(id);
  const [from, setFrom] = useState(() => today().slice(0, 8) + '01');
  const [to, setTo] = useState(today);
  const [program, setProgram] = useState('');
  const [applied, setApplied] = useState(() => ({ from: today().slice(0, 8) + '01', to: today(), program: '' }));
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    setData(null);
    setDetail(null);
    const q = new URLSearchParams({ from: applied.from, to: applied.to });
    if (applied.program) q.set('program', applied.program);
    fetch('/api/class/' + encodeURIComponent(id) + '/executive?' + q, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses Executive Dashboard ditolak.' : 'Dashboard tidak dapat dimuat.');
        return r.json();
      })
      .then(d => {
        if (active) setData(d);
      })
      .catch(e => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [id, applied, revision]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (from > to || (Date.parse(to) - Date.parse(from)) / 86400000 > 366) {
      setError('Periode maksimum 366 hari.');
      return;
    }
    setApplied({ from, to, program });
  }

  function reset() {
    const now = today();
    const start = now.slice(0, 8) + '01';
    setFrom(start);
    setTo(now);
    setProgram('');
    setApplied({ from: start, to: now, program: '' });
  }

  const k = data?.kpi;
  const selected = data?.recentClasses.find(c => c.id === detail);

  return (
    <EnterpriseShell
      classId={id}
      eyebrow="M01 / Enterprise Analytics"
      title="Executive Dashboard"
      subtitle={data?.organization || 'Ringkasan kinerja pelatihan institusi berbasis data aktual tenant.'}
      backHref={`/host/${encodeURIComponent(id)}/admin`}
      backLabel="Kembali ke administrator"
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
      <form onSubmit={submit} className="workspace-card grid gap-3 p-4 sm:grid-cols-4">
        <label className="text-sm font-semibold">
          Mulai (WIB)
          <input required type="date" value={from} onChange={e => setFrom(e.target.value)} className="field-input mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Sampai (WIB)
          <input required type="date" value={to} onChange={e => setTo(e.target.value)} className="field-input mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Program
          <select value={program} onChange={e => setProgram(e.target.value)} className="field-input mt-1">
            <option value="">Semua program</option>
            {data?.programs.map(p => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <button type="submit" disabled={busy} className="rounded-xl bg-[#0b796f] px-4 py-2 text-sm font-extrabold text-white">
            Terapkan
          </button>
          <button type="button" onClick={reset} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2 text-sm font-bold">
            Reset
          </button>
        </div>
      </form>

      <AlertBanner kind="error" message={error} />
      {busy && <LoadingState label="Memuat data aktual executive..." />}

      {k && data && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Total Kelas" value={fmt(k.classes)} />
            <KpiCard label="Kelas Live" value={fmt(k.live)} tone="teal" />
            <KpiCard label="Kelas Selesai / Arsip" value={fmt(k.closed)} />
            <KpiCard label="Pendaftaran Peserta" value={fmt(k.participants)} tone="teal" />
            <KpiCard label="Pemanfaatan Kapasitas" value={pct(k.participants, k.capacity)} />
            <KpiCard label="Respons Benar" value={pct(k.correct, k.graded)} tone="teal" />
            <KpiCard label="Respons Dinilai" value={fmt(k.graded)} />
            <KpiCard label="Worksheet Disubmit" value={fmt(k.submissions)} />
          </section>
          <p className="text-xs text-slate-600">
            Pendaftaran dihitung per kelas, bukan pegawai unik. Respons benar adalah proporsi jawaban yang sudah dinilai, bukan kelulusan atau learning gain.
          </p>

          <section className="workspace-card p-5">
            <h2 className="text-lg font-extrabold">Pendaftaran per Program</h2>
            {data.byProgram.length === 0 ? (
              <div className="mt-3"><EmptyState title="Belum ada kelas pada periode ini" /></div>
            ) : (
              data.byProgram.map(p => (
                <div key={p.id} className="mt-4">
                  <div className="flex justify-between gap-2 text-sm font-semibold">
                    <span>{p.title}</span>
                    <span className="tabular-nums text-slate-600">{fmt(p.participants)} peserta / {p.classes} kelas</span>
                  </div>
                  <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-3 rounded-full bg-gradient-to-r from-[#0b796f] to-[#34c3a8]"
                      style={{ width: (k.participants ? (100 * p.participants) / k.participants : 0) + '%' }}
                    />
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="workspace-card p-5">
            <h2 className="text-lg font-extrabold">100 Kelas Terbaru</h2>
            {data.recentClasses.length === 0 ? (
              <div className="mt-3"><EmptyState title="Tidak ada kelas pada filter ini" /></div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Kelas</th>
                      <th>Program</th>
                      <th>Status</th>
                      <th>Peserta</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentClasses.map(c => (
                      <tr key={c.id}>
                        <td className="font-bold">{c.name}</td>
                        <td>{c.title}</td>
                        <td><StatusBadge status={c.status === 'live' ? 'active' : c.status} /></td>
                        <td className="tabular-nums">{c.participants}/{c.capacity}</td>
                        <td>
                          <button
                            type="button"
                            disabled={!has('dashboard.drilldown')}
                            onClick={() => setDetail(c.id)}
                            className="text-xs font-extrabold text-teal-800 underline"
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selected && (
            <section className="workspace-card space-y-2 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold">{selected.name}</h2>
                <button type="button" onClick={() => setDetail(null)} className="text-xs font-bold underline">
                  Tutup
                </button>
              </div>
              <p className="text-sm">{selected.title} — <StatusBadge status={selected.status === 'live' ? 'active' : selected.status} /></p>
              <p className="text-sm">Peserta: {selected.participants}/{selected.capacity} · Respons benar: {pct(selected.correct, selected.graded)} · Worksheet disubmit: {selected.submissions}</p>
            </section>
          )}
        </>
      )}
    </EnterpriseShell>
  );
}
