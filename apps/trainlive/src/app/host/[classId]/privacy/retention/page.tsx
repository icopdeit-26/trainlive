'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Version = {
  id: string;
  category: string;
  version: number;
  retentionDays: number;
  justification: string;
  status: string;
  proposedAt?: string;
  decidedAt?: string | null;
  decisionNote: string | null;
  ownProposal: boolean;
};

type ApprovedSnapshot = {
  id: string;
  version: number;
  retentionDays: number;
  justification: string;
  decidedAt: string | null;
};

type Data = {
  page: number;
  pageSize: number;
  total: number;
  classId: string;
  canApprove: boolean;
  statusCounts: { approved: number; pending: number; rejected: number; superseded: number };
  approvedByCategory: Record<string, ApprovedSnapshot>;
  versions: Version[];
};

const CATEGORIES = ['all', 'participant_profile', 'assessment', 'worksheet', 'attendance', 'certificate', 'audit', 'followup'] as const;
const STATUSES = ['all', 'pending', 'approved', 'rejected', 'superseded'] as const;
const SORTS = [
  ['priority', 'Prioritas (Pending/Approved dulu)'],
  ['newest', 'Terbaru diajukan'],
  ['category', 'Kategori (A–Z)'],
  ['days_desc', 'Retensi terlama'],
  ['days_asc', 'Retensi tersingkat']
] as const;

export default function RetentionRegister() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/privacy/retention';

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sort, setSort] = useState('priority');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const c = new AbortController();
    setData(null);
    setSelected('');
    setNote('');
    setError('');
    const qs = new URLSearchParams({
      page: String(page),
      size: '25',
      status: statusFilter,
      category: categoryFilter,
      search: searchQuery,
      sort
    });
    fetch(`${endpoint}?${qs.toString()}`, { cache: 'no-store', signal: c.signal })
      .then(async r => {
        if (!r.ok) throw Error('Register retensi tidak tersedia atau akses ditolak.');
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
      c.abort();
    };
  }, [endpoint, classId, revision, page, statusFilter, categoryFilter, searchQuery, sort]);

  const m = data?.classId === classId ? data : null;
  const current = m?.versions.find(v => v.id === selected);
  const activeApproved = current ? m?.approvedByCategory?.[current.category] : undefined;

  async function decide(action: 'approved' | 'rejected') {
    if (!m?.canApprove || !current || current.ownProposal || current.status !== 'pending' || busy || note.trim().length < 10) return;
    if (!window.confirm('Simpan keputusan ' + action + '?')) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId: current.id, action, note })
      });
      if (!r.ok) throw Error('Keputusan ditolak atau gagal disimpan.');
      setNotice('Keputusan tersimpan. Penghapusan otomatis tetap nonaktif.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operasi gagal');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M19 / Retention Governance"
      title="Retention Policy Register"
      subtitle="Persetujuan independen (maker-checker), pembandingan versi terhadap kebijakan aktif, dan filter server-side global. Tidak ada penghapusan otomatis."
      backHref={`/host/${encodeURIComponent(classId)}/privacy`}
      backLabel="Kembali ke Privacy Center"
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />

      {m && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiCard label="Approved (Aktif)" value={m.statusCounts.approved} tone="teal" />
          <KpiCard label="Pending (Usulan)" value={m.statusCounts.pending} tone="amber" />
          <KpiCard label="Rejected" value={m.statusCounts.rejected} tone="rose" />
          <KpiCard label="Superseded" value={m.statusCounts.superseded} />
        </section>
      )}

      <form
        onSubmit={e => {
          e.preventDefault();
          setPage(1);
          setSearchQuery(searchInput.trim());
        }}
        className="workspace-card grid gap-3 p-4 sm:grid-cols-5"
      >
        <label className="text-sm font-semibold">
          Status (Global)
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }} className="field-input mt-1">
            {STATUSES.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Kategori
          <select value={categoryFilter} onChange={e => { setCategoryFilter(e.target.value); setPage(1); }} className="field-input mt-1">
            {CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Urutkan
          <select value={sort} onChange={e => { setSort(e.target.value); setPage(1); }} className="field-input mt-1">
            {SORTS.map(([val, lbl]) => (
              <option key={val} value={val}>{lbl}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Cari justifikasi / catatan
          <div className="mt-1 flex gap-2">
            <input maxLength={120} value={searchInput} onChange={e => setSearchInput(e.target.value)} placeholder="Kata kunci..." className="field-input" />
            <button type="submit" disabled={busy} className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white">
              Cari
            </button>
          </div>
        </label>
      </form>

      {!m && !error && <LoadingState label="Memuat register retensi..." />}

      {m && (
        <>
          <section className="workspace-card overflow-x-auto p-5">
            {m.versions.length === 0 ? (
              <EmptyState title="Tidak ada record yang cocok dengan filter" />
            ) : (
              <table className="workspace-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Kategori</th>
                    <th>Versi</th>
                    <th>Hari</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {m.versions.map(v => (
                    <tr key={v.id}>
                      <td className="font-bold">{v.category}</td>
                      <td className="font-mono">v{v.version}</td>
                      <td className="tabular-nums">{v.retentionDays}</td>
                      <td><StatusBadge status={v.status} /></td>
                      <td>
                        <button disabled={busy} onClick={() => { setSelected(v.id); setNote(''); }} className="text-xs font-extrabold text-teal-800 underline">
                          Detail &amp; Bandingkan
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <div className="flex flex-wrap items-center gap-3 text-sm font-semibold">
            <button disabled={busy || page <= 1} onClick={() => setPage(p => p - 1)} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2">
              Sebelumnya
            </button>
            <span>
              Halaman {m.page} dari {Math.max(1, Math.ceil(m.total / m.pageSize))} · {m.total} record
            </span>
            <button disabled={busy || page * m.pageSize >= m.total} onClick={() => setPage(p => p + 1)} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2">
              Berikutnya
            </button>
          </div>

          {current && (
            <section className="workspace-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold">{current.category} — v{current.version}</h2>
                <StatusBadge status={current.status} />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[#dce9ec] bg-white p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Versi Dipilih (v{current.version} · {current.status})</h3>
                  <p className="mt-1 text-lg font-black">{current.retentionDays} hari</p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{current.justification}</p>
                  {current.decisionNote && <p className="mt-2 text-xs text-slate-600"><strong>Catatan keputusan:</strong> {current.decisionNote}</p>}
                </div>
                <div className="rounded-xl border border-[#cde5e0] bg-[#f4fbf9] p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0b796f]">Kebijakan Approved Aktif Saat Ini</h3>
                  {activeApproved ? (
                    <>
                      <p className="mt-1 text-lg font-black">
                        v{activeApproved.version} · {activeApproved.retentionDays} hari
                        {current.id !== activeApproved.id && (
                          <span className="ml-2 text-sm font-bold text-[#0b796f]">
                            (Selisih: {current.retentionDays - activeApproved.retentionDays >= 0 ? '+' : ''}
                            {current.retentionDays - activeApproved.retentionDays} hari)
                          </span>
                        )}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm">{activeApproved.justification}</p>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600">Belum ada kebijakan yang disetujui untuk kategori ini.</p>
                  )}
                </div>
              </div>

              {current.status === 'pending' && current.ownProposal && (
                <p className="text-sm font-medium text-amber-800">Menunggu pemeriksa independen.</p>
              )}
              {m.canApprove && current.status === 'pending' && !current.ownProposal && (
                <div className="space-y-3 rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-4">
                  <label className="block text-sm font-bold">
                    Catatan keputusan independen (min 10 karakter)
                    <textarea maxLength={1000} value={note} onChange={e => setNote(e.target.value)} className="field-input field-area mt-1" />
                  </label>
                  <div className="flex gap-2">
                    <button disabled={busy || note.trim().length < 10} onClick={() => void decide('approved')} className="rounded-xl bg-[#0b796f] px-4 py-2 text-sm font-extrabold text-white">
                      Setujui
                    </button>
                    <button disabled={busy || note.trim().length < 10} onClick={() => void decide('rejected')} className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-900">
                      Tolak
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </EnterpriseShell>
  );
}
