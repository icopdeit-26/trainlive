'use client';
import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';

type Row = {
  id: string;
  kind: string;
  reference: string;
  status: string;
  dueAt: string;
  overdue: boolean;
  independent: boolean;
};

type Data = {
  participantTotal: number;
  participantPage: number;
  participantPageSize: number;
  page: number;
  pageSize: number;
  total: number;
  classId: string;
  canWrite: boolean;
  canApprove: boolean;
  totals: { open: number; overdue: number; completed: number };
  requests: Row[];
  participants: { id: string; name: string }[];
};

const KINDS = ['access', 'correction', 'erasure', 'restriction', 'withdrawal', 'portability', 'objection', 'other'] as const;
const STATUSES = ['all', 'received', 'verified', 'approved', 'rejected', 'completed'] as const;

export default function PrivacyRequests() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/privacy/requests';

  const [page, setPage] = useState(1);
  const [participantPage, setParticipantPage] = useState(1);
  const [participantSearchInput, setParticipantSearchInput] = useState('');
  const [participantSearch, setParticipantSearch] = useState('');

  const [statusFilter, setStatusFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  const [ref, setRef] = useState('');
  const [participant, setParticipant] = useState('');
  const [kind, setKind] = useState('access');
  const [due, setDue] = useState('');
  const [requestRef, setRequestRef] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const c = new AbortController();
    setData(null);
    setSelected('');
    setRef('');
    setParticipant('');
    setError('');
    const qs = new URLSearchParams({
      page: String(page),
      size: '25',
      status: statusFilter,
      kind: kindFilter,
      search: searchQuery,
      overdueOnly: overdueOnly ? 'true' : 'false',
      participantPage: String(participantPage),
      participantSearch
    });
    fetch(`${endpoint}?${qs.toString()}`, { cache: 'no-store', signal: c.signal })
      .then(async r => {
        if (!r.ok) throw Error('Register gagal dimuat atau akses ditolak.');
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
  }, [endpoint, classId, revision, page, participantPage, participantSearch, statusFilter, kindFilter, searchQuery, overdueOnly]);

  const m = data?.classId === classId ? data : null;
  const current = m?.requests.find(r => r.id === selected);

  async function act(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!r.ok) throw Error('Permintaan ditolak atau gagal disimpan.');
      setNotice('Register diperbarui. Pemenuhan tetap manual.');
      setRequestRef('');
      setDue('');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operasi gagal');
    } finally {
      setBusy(false);
    }
  }

  function create(e: FormEvent) {
    e.preventDefault();
    const d = new Date(due);
    if (m?.canWrite && participant && requestRef.trim().length >= 8 && Number.isFinite(d.getTime())) {
      void act({ action: 'create', participantId: participant, kind, reference: requestRef, dueAt: d.toISOString() });
    }
  }

  const actions = current
    ? current.status === 'received' && m?.canWrite
      ? ['verify']
      : current.status === 'verified' && m?.canApprove && current.independent
        ? ['approve', 'reject']
        : current.status === 'approved' && m?.canWrite
          ? ['complete']
          : []
    : [];

  return (
    <main className="mx-auto max-w-7xl space-y-5 p-6">
      <a href={'/host/' + encodeURIComponent(classId) + '/privacy'} className="text-teal-800 underline">
        Kembali ke Privacy Control Center
      </a>
      <h1 className="text-3xl font-bold">Data Subject Request Center</h1>
      <p>
        Pencatatan permintaan hak subjek data. Gunakan nomor referensi dokumen internal, bukan NIK, email atau isi dokumen
        pribadi. Tidak ada ekspor atau penghapusan otomatis.
      </p>
      {error && <p role="alert" className="rounded bg-rose-50 p-3 text-rose-900">{error}</p>}
      {notice && <p role="status" className="rounded bg-teal-50 p-3 text-teal-900">{notice}</p>}
      {!m && !error && <p role="status">Memuat register...</p>}

      {m && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['Open', m.totals.open],
              ['Overdue', m.totals.overdue],
              ['Completed', m.totals.completed]
            ].map(([t, v]) => (
              <article key={String(t)} className="rounded-xl border bg-white p-4">
                <p className="text-sm text-slate-600">{t}</p>
                <strong className="text-2xl">{v}</strong>
              </article>
            ))}
          </div>

          {m.canWrite && (
            <form onSubmit={create} className="space-y-3 rounded-xl border bg-white p-4">
              <h2 className="font-bold">Registrasi permintaan</h2>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex-1 text-sm">
                  Cari peserta (server-side)
                  <input
                    maxLength={100}
                    value={participantSearchInput}
                    onChange={e => setParticipantSearchInput(e.target.value)}
                    placeholder="Ketik nama peserta..."
                    className="mt-1 block w-full rounded border p-2"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setParticipantPage(1);
                    setParticipantSearch(participantSearchInput.trim());
                  }}
                  className="rounded border px-3 py-2 text-sm"
                >
                  Cari peserta
                </button>
              </div>
              <label className="block text-sm">
                Peserta kelas
                <select required value={participant} onChange={e => setParticipant(e.target.value)} className="mt-1 block w-full rounded border p-2">
                  <option value="">Pilih peserta ({m.participantTotal} cocok)</option>
                  {m.participants.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2 text-sm">
                <button
                  type="button"
                  disabled={busy || participantPage <= 1}
                  onClick={() => setParticipantPage(p => p - 1)}
                  className="rounded border px-2 py-1"
                >
                  Peserta sebelumnya
                </button>
                <span>
                  Halaman peserta {m.participantPage} / {Math.max(1, Math.ceil(m.participantTotal / m.participantPageSize))}
                </span>
                <button
                  type="button"
                  disabled={busy || participantPage * m.participantPageSize >= m.participantTotal}
                  onClick={() => setParticipantPage(p => p + 1)}
                  className="rounded border px-2 py-1"
                >
                  Peserta berikutnya
                </button>
              </div>
              <label className="block text-sm">
                Jenis
                <select value={kind} onChange={e => setKind(e.target.value)} className="mt-1 block w-full rounded border p-2">
                  {KINDS.map(k => (
                    <option key={k} value={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Referensi internal
                <input required minLength={8} maxLength={160} value={requestRef} onChange={e => setRequestRef(e.target.value)} className="mt-1 block w-full rounded border p-2" />
              </label>
              <label className="block text-sm">
                Target operasional (zona waktu perangkat)
                <input type="datetime-local" required value={due} onChange={e => setDue(e.target.value)} className="mt-1 block w-full rounded border p-2" />
              </label>
              <p className="text-sm text-slate-600">
                Target ditentukan petugas sesuai kewajiban yang berlaku; bukan kalkulasi tenggat hukum otomatis.
              </p>
              <button disabled={busy} className="rounded bg-teal-800 px-4 py-2 text-white">
                Registrasi
              </button>
            </form>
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
              Status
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
              Jenis
              <select
                value={kindFilter}
                onChange={e => {
                  setKindFilter(e.target.value);
                  setPage(1);
                }}
                className="mt-1 block w-full rounded border p-2"
              >
                <option value="all">all</option>
                {KINDS.map(k => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 text-sm">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={e => {
                  setOverdueOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Hanya Overdue
            </label>
            <label className="text-sm sm:col-span-2">
              Cari referensi
              <div className="mt-1 flex gap-2">
                <input
                  maxLength={120}
                  value={searchInput}
                  onChange={e => setSearchInput(e.target.value)}
                  placeholder="Nomor referensi..."
                  className="block w-full rounded border p-2"
                />
                <button type="submit" disabled={busy} className="rounded bg-teal-800 px-3 py-2 text-sm text-white">
                  Cari
                </button>
              </div>
            </label>
          </form>

          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50">
                  <th className="p-3">Referensi</th>
                  <th className="p-3">Jenis</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Target</th>
                  <th className="p-3">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {m.requests.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-slate-500">
                      Tidak ada permintaan yang cocok dengan filter.
                    </td>
                  </tr>
                )}
                {m.requests.map(r => (
                  <tr key={r.id} className="border-t">
                    <td className="p-3">{r.reference}</td>
                    <td className="p-3">{r.kind}</td>
                    <td className="p-3">
                      {r.status}
                      {r.overdue ? ' / OVERDUE' : ''}
                    </td>
                    <td className="p-3">{new Date(r.dueAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</td>
                    <td className="p-3">
                      <button
                        disabled={busy}
                        onClick={() => {
                          setSelected(r.id);
                          setRef('');
                        }}
                        className="text-teal-800 underline"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-slate-600">Permintaan yang belum selesai diprioritaskan.</p>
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
            <section className="space-y-3 rounded-xl border bg-white p-4">
              <h2 className="font-bold">
                {current.reference} — {current.status}
              </h2>
              {actions.length > 0 && (
                <>
                  <label className="block text-sm">
                    Referensi bukti tindakan
                    <input minLength={8} maxLength={160} value={ref} onChange={e => setRef(e.target.value)} className="mt-1 block w-full rounded border p-2" />
                  </label>
                  <div className="flex gap-2">
                    {actions.map(action => (
                      <button
                        key={action}
                        disabled={busy || ref.trim().length < 8}
                        onClick={() => {
                          if (window.confirm('Catat tindakan ' + action + '?')) {
                            void act({ action, requestId: current.id, reference: ref });
                          }
                        }}
                        className="rounded border px-4 py-2"
                      >
                        {action}
                      </button>
                    ))}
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
