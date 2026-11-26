'use client';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';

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
    <main className="mx-auto max-w-7xl space-y-5 p-6">
      <a href={'/host/' + encodeURIComponent(classId) + '/privacy'} className="text-teal-800 underline">
        Kembali ke Privacy Control Center
      </a>
      <h1 className="text-3xl font-bold">Retention Policy Register</h1>
      <p>Persetujuan independen (maker-checker), pembandingan versi, dan filter server-side global. Tidak ada penghapusan otomatis.</p>
      {error && <p role="alert" className="rounded bg-rose-50 p-3 text-rose-900">{error}</p>}
      {notice && <p role="status" className="rounded bg-teal-50 p-3 text-teal-900">{notice}</p>}

      {m && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['Approved (Aktif)', m.statusCounts.approved],
            ['Pending (Usulan)', m.statusCounts.pending],
            ['Rejected', m.statusCounts.rejected],
            ['Superseded', m.statusCounts.superseded]
          ].map(([label, count]) => (
            <article key={String(label)} className="rounded-xl border bg-white p-4">
              <p className="text-sm text-slate-600">{label}</p>
              <strong className="text-2xl">{count}</strong>
            </article>
          ))}
        </div>
      )}

      <form
        onSubmit={e => {
          e.preventDefault();
          setPage(1);
          setSearchQuery(searchInput.trim());
        }}
        className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-5"
      >
        <label className="text-sm">
          Status (Global)
          <select
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="mt-1 block w-full rounded border p-2"
          >
            {STATUSES.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Kategori
          <select
            value={categoryFilter}
            onChange={e => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="mt-1 block w-full rounded border p-2"
          >
            {CATEGORIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Urutkan
          <select
            value={sort}
            onChange={e => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="mt-1 block w-full rounded border p-2"
          >
            {SORTS.map(([val, lbl]) => (
              <option key={val} value={val}>{lbl}</option>
            ))}
          </select>
        </label>
        <label className="text-sm sm:col-span-2">
          Cari justifikasi / catatan
          <div className="mt-1 flex gap-2">
            <input
              maxLength={120}
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder="Kata kunci..."
              className="block w-full rounded border p-2"
            />
            <button type="submit" disabled={busy} className="rounded bg-teal-800 px-3 py-2 text-sm text-white">
              Cari
            </button>
          </div>
        </label>
      </form>

      {!m && !error && <p role="status">Memuat register...</p>}
      {m && (
        <>
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50">
                  <th className="p-3">Kategori</th>
                  <th className="p-3">Versi</th>
                  <th className="p-3">Hari</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {m.versions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-slate-500">
                      Tidak ada record yang cocok dengan filter.
                    </td>
                  </tr>
                )}
                {m.versions.map(v => (
                  <tr key={v.id} className="border-t">
                    <td className="p-3">{v.category}</td>
                    <td className="p-3">v{v.version}</td>
                    <td className="p-3">{v.retentionDays}</td>
                    <td className="p-3">{v.status}</td>
                    <td className="p-3">
                      <button
                        disabled={busy}
                        onClick={() => {
                          setSelected(v.id);
                          setNote('');
                        }}
                        className="text-teal-800 underline"
                      >
                        Detail &amp; Bandingkan
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button disabled={busy || page <= 1} onClick={() => setPage(p => p - 1)} className="rounded border px-3 py-2">
              Sebelumnya
            </button>
            <span>
              Halaman {m.page} dari {Math.max(1, Math.ceil(m.total / m.pageSize))} · {m.total} record
            </span>
            <button
              disabled={busy || page * m.pageSize >= m.total}
              onClick={() => setPage(p => p + 1)}
              className="rounded border px-3 py-2"
            >
              Berikutnya
            </button>
          </div>

          {current && (
            <section className="space-y-4 rounded-xl border bg-white p-5">
              <h2 className="text-xl font-bold">
                {current.category} — v{current.version} ({current.status})
              </h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border p-4">
                  <h3 className="text-sm font-bold uppercase text-slate-600">Versi Dipilih (v{current.version} · {current.status})</h3>
                  <p className="mt-1 text-lg font-bold">{current.retentionDays} hari</p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{current.justification}</p>
                  {current.decisionNote && <p className="mt-2 text-sm text-slate-700">Catatan keputusan: {current.decisionNote}</p>}
                </div>
                <div className="rounded-lg border bg-slate-50 p-4">
                  <h3 className="text-sm font-bold uppercase text-slate-600">Kebijakan Approved Aktif Saat Ini</h3>
                  {activeApproved ? (
                    <>
                      <p className="mt-1 text-lg font-bold">
                        v{activeApproved.version} · {activeApproved.retentionDays} hari
                        {current.id !== activeApproved.id && (
                          <span className="ml-2 text-sm font-semibold text-teal-800">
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

              {current.status === 'pending' && current.ownProposal && <p>Menunggu pemeriksa independen.</p>}
              {m.canApprove && current.status === 'pending' && !current.ownProposal && (
                <>
                  <label className="block text-sm font-medium">
                    Catatan keputusan independen (min 10 karakter)
                    <textarea
                      maxLength={1000}
                      value={note}
                      onChange={e => setNote(e.target.value)}
                      className="mt-1 block w-full rounded border p-2"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      disabled={busy || note.trim().length < 10}
                      onClick={() => void decide('approved')}
                      className="rounded bg-teal-800 px-4 py-2 text-white disabled:opacity-50"
                    >
                      Setujui
                    </button>
                    <button
                      disabled={busy || note.trim().length < 10}
                      onClick={() => void decide('rejected')}
                      className="rounded border px-4 py-2 disabled:opacity-50"
                    >
                      Tolak
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
        </>
      )}
    </main>
  );
}
