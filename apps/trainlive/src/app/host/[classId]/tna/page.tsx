'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';
import { buildCsvDocument } from '@/lib/csv';

type Need = {
  id: string;
  employeeId: string;
  programId: string | null;
  competency: string;
  current: number;
  target: number;
  importance: number;
  gap: number;
  score: number;
  status: 'identified' | 'planned' | 'completed';
};

type Data = {
  organization: string;
  employees: { id: string; name: string; code: string; position: string; unit: string | null; active: boolean }[];
  programs: { id: string; title: string }[];
  needs: Need[];
};

type Draft = Omit<Need, 'id' | 'gap' | 'score'> & { id: string | null };
const empty = (): Draft => ({ id: null, employeeId: '', programId: null, competency: '', current: 1, target: 3, importance: 3, status: 'identified' });
const priority = (score: number) => (score >= 15 ? 'Tinggi' : score >= 6 ? 'Sedang' : score > 0 ? 'Rendah' : 'Tidak ada gap');
const labels = { identified: 'Teridentifikasi', planned: 'Direncanakan', completed: 'Selesai' } as const;

export default function TrainingNeeds() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/tna';
  const { has } = useEnterprisePermissions(classId);
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    setDraft(empty());
    fetch(endpoint + '?year=' + year, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses TNA ditolak.' : 'Data TNA gagal dimuat.');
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
  }, [endpoint, year, revision]);

  const needs = data?.needs || [];
  const employees = data?.employees || [];
  const programs = data?.programs || [];
  const employee = (eid: string) => employees.find(e => e.id === eid);
  const program = (pid: string | null) => programs.find(p => p.id === pid)?.title || 'Belum dipetakan';
  const visible = needs.filter(
    n =>
      (filter === 'all' || n.status === filter) &&
      [n.competency, employee(n.employeeId)?.name, employee(n.employeeId)?.unit, program(n.programId)]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );
  const canWrite = has('tna.write');
  const gap = Math.max(draft.target - draft.current, 0);
  const score = gap * draft.importance;

  function patch(p: Partial<Draft>) {
    setDraft(d => ({ ...d, ...p }));
    setNotice('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!canWrite || busy || !data) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, year })
      });
      if (!r.ok) {
        throw Error(
          r.status === 409
            ? 'Kompetensi pegawai untuk tahun ini sudah ada.'
            : r.status === 403
              ? 'Akses atau referensi pegawai/program ditolak.'
              : 'Data TNA tidak valid atau gagal disimpan.'
        );
      }
      setNotice('Kebutuhan pelatihan tersimpan.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const csv = buildCsvDocument(
      ['Tahun', 'Kode Pegawai', 'Nama Pegawai', 'Unit', 'Kompetensi', 'Aktual', 'Target', 'Gap', 'Kepentingan', 'Skor', 'Prioritas', 'Program Rekomendasi', 'Status'],
      visible.map(n => {
        const emp = employee(n.employeeId);
        return [year, emp?.code || '', emp?.name || '', emp?.unit || '', n.competency, n.current, n.target, n.gap, n.importance, n.score, priority(n.score), program(n.programId), labels[n.status]];
      })
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `trainlive-tna-${year}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M08 / Training Need Analysis"
      title="Analisis Kebutuhan Pelatihan & Competency Gap"
      subtitle={data?.organization || 'Identifikasi kesenjangan kompetensi, prioritas pengembangan, dan rencana pelatihan tahunan.'}
      actions={
        data && (
          <button
            type="button"
            disabled={!visible.length}
            onClick={exportCsv}
            className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white shadow disabled:opacity-50"
          >
            Export TNA CSV
          </button>
        )
      }
    >
      <section className="workspace-card flex flex-wrap items-center gap-3 p-4">
        <label className="flex items-center gap-2 text-sm font-bold">
          Tahun rencana
          <select
            disabled={busy}
            value={year}
            onChange={e => { setYear(Number(e.target.value)); setNotice(''); }}
            className="rounded-xl border border-[#cadce1] bg-white px-3 py-2 text-sm"
          >
            {Array.from({ length: 101 }, (_, i) => 2000 + i).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>
      </section>

      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat data TNA..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Total Kebutuhan" value={needs.length} />
            <KpiCard label="Prioritas Tinggi Aktif" value={needs.filter(n => n.score >= 15 && n.status !== 'completed').length} tone="rose" />
            <KpiCard label="Direncanakan" value={needs.filter(n => n.status === 'planned').length} tone="amber" />
            <KpiCard label="Selesai" value={needs.filter(n => n.status === 'completed').length} tone="teal" />
          </section>

          {canWrite && (
            <form onSubmit={save} className="workspace-card space-y-4 p-5">
              <h2 className="text-lg font-extrabold">{draft.id ? 'Edit Kebutuhan Pelatihan' : 'Tambah Kebutuhan Pelatihan (IDP / TNA)'}</h2>
              <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Pegawai
                  <select required disabled={!!draft.id} value={draft.employeeId} onChange={e => patch({ employeeId: e.target.value })} className="field-input mt-1">
                    <option value="">Pilih pegawai</option>
                    {employees
                      .filter(e => e.active || e.id === draft.employeeId)
                      .map(e => (
                        <option key={e.id} value={e.id}>{e.code} — {e.name} / {e.unit || 'Tanpa unit'}</option>
                      ))}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Kompetensi
                  <input required minLength={3} maxLength={160} value={draft.competency} onChange={e => patch({ competency: e.target.value })} className="field-input mt-1" />
                </label>
                {(['current', 'target', 'importance'] as const).map(k => (
                  <label key={k} className="text-sm font-semibold">
                    {({ current: 'Level aktual', target: 'Level target', importance: 'Tingkat kepentingan' })[k]}
                    <select value={draft[k]} onChange={e => patch({ [k]: Number(e.target.value) })} className="field-input mt-1">
                      {[1, 2, 3, 4, 5].map(n => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                ))}
                <label className="text-sm font-semibold">
                  Program yang direkomendasikan
                  <select value={draft.programId || ''} required={draft.status === 'planned'} onChange={e => patch({ programId: e.target.value || null })} className="field-input mt-1">
                    <option value="">Belum dipetakan</option>
                    {programs.map(p => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Status
                  <select value={draft.status} onChange={e => patch({ status: e.target.value as Draft['status'] })} className="field-input mt-1">
                    {Object.entries(labels).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </label>
              </fieldset>
              <p className="rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-3 text-xs font-semibold text-slate-700">
                Gap: <strong>{gap}</strong> · Skor prioritas: <strong>{score}</strong> ({priority(score)}). Skor = gap × kepentingan. Status selesai dicatat manual, bukan bukti kelulusan asesmen.
              </p>
              <div className="flex flex-wrap gap-2">
                <button disabled={busy || !canWrite} type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                  Simpan TNA
                </button>
                <button disabled={busy} type="button" onClick={() => setDraft(empty())} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2.5 text-sm font-bold">
                  Reset
                </button>
              </div>
            </form>
          )}

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Rencana Kebutuhan Tahunan ({year})</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Cari pegawai, unit, atau kompetensi
                <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Status
                <select value={filter} onChange={e => setFilter(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  {Object.entries(labels).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            {!visible.length ? (
              <EmptyState title="Tidak ada kebutuhan sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Pegawai / Unit</th>
                      <th>Kompetensi</th>
                      <th>Aktual / Target</th>
                      <th>Gap</th>
                      <th>Prioritas</th>
                      <th>Program</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(n => (
                      <tr key={n.id}>
                        <td>
                          <strong>{employee(n.employeeId)?.name}</strong>
                          <p className="text-xs text-slate-600">{employee(n.employeeId)?.unit || '—'}</p>
                        </td>
                        <td>{n.competency}</td>
                        <td className="tabular-nums">{n.current} / {n.target}</td>
                        <td className="font-bold tabular-nums">{n.gap}</td>
                        <td>
                          <StatusBadge status={n.score >= 15 ? 'high' : n.score >= 6 ? 'medium' : 'active'} label={`${n.score} · ${priority(n.score)}`} />
                        </td>
                        <td>{program(n.programId)}</td>
                        <td><StatusBadge status={n.status === 'completed' ? 'completed' : 'pending'} label={labels[n.status]} /></td>
                        <td>
                          {canWrite && employee(n.employeeId)?.active && (
                            <button
                              disabled={busy}
                              type="button"
                              onClick={() => {
                                setDraft({
                                  id: n.id,
                                  employeeId: n.employeeId,
                                  programId: n.programId,
                                  competency: n.competency,
                                  current: n.current,
                                  target: n.target,
                                  importance: n.importance,
                                  status: n.status
                                });
                                setNotice('');
                              }}
                              className="text-xs font-extrabold text-teal-800 underline"
                            >
                              Edit
                            </button>
                          )}
                        </td>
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
