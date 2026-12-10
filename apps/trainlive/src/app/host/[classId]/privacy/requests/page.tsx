'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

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
    <EnterpriseShell
      classId={classId}
      eyebrow="M19 / Data Subject Rights"
      title="Data Subject Request Center"
      subtitle="Pencatatan permintaan hak subjek data (UU PDP Pasal 5–13). Gunakan nomor referensi dokumen internal, bukan NIK/email. Pemenuhan tetap manual."
      backHref={`/host/${encodeURIComponent(classId)}/privacy`}
      backLabel="Kembali ke Privacy Center"
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!m && !error && <LoadingState label="Memuat register Data Subject Request..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Open Requests" value={m.totals.open} tone="amber" />
            <KpiCard label="Overdue SLA" value={m.totals.overdue} tone={m.totals.overdue > 0 ? 'rose' : 'teal'} />
            <KpiCard label="Completed" value={m.totals.completed} tone="teal" />
          </section>

          {m.canWrite && (
            <form onSubmit={create} className="workspace-card space-y-4 p-5">
              <h2 className="text-lg font-extrabold">Registrasi Permintaan Hak Subjek Data</h2>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex-1 text-sm font-semibold">
                  Cari peserta (server-side)
                  <input maxLength={100} value={participantSearchInput} onChange={e => setParticipantSearchInput(e.target.value)} placeholder="Ketik nama peserta..." className="field-input mt-1" />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => { setParticipantPage(1); setParticipantSearch(participantSearchInput.trim()); }}
                  className="rounded-xl border border-[#cadce1] bg-white px-4 py-3 text-xs font-extrabold"
                >
                  Cari Peserta
                </button>
              </div>
              <label className="block text-sm font-semibold">
                Peserta kelas
                <select required value={participant} onChange={e => setParticipant(e.target.value)} className="field-input mt-1">
                  <option value="">Pilih peserta ({m.participantTotal} cocok)</option>
                  {m.participants.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <button type="button" disabled={busy || participantPage <= 1} onClick={() => setParticipantPage(p => p - 1)} className="rounded-lg border bg-white px-3 py-1.5">
                  Peserta sebelumnya
                </button>
                <span>
                  Halaman peserta {m.participantPage} / {Math.max(1, Math.ceil(m.participantTotal / m.participantPageSize))}
                </span>
                <button type="button" disabled={busy || participantPage * m.participantPageSize >= m.participantTotal} onClick={() => setParticipantPage(p => p + 1)} className="rounded-lg border bg-white px-3 py-1.5">
                  Peserta berikutnya
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-semibold">
                  Jenis hak
                  <select value={kind} onChange={e => setKind(e.target.value)} className="field-input mt-1">
                    {KINDS.map(k => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  Referensi internal (min 8 karakter)
                  <input required minLength={8} maxLength={160} value={requestRef} onChange={e => setRequestRef(e.target.value)} className="field-input mt-1" />
                </label>
                <label className="text-sm font-semibold">
                  Target operasional
                  <input type="datetime-local" required value={due} onChange={e => setDue(e.target.value)} className="field-input mt-1" />
                </label>
              </div>
              <p className="text-xs text-slate-600">Target ditentukan petugas sesuai kewajiban yang berlaku; bukan kalkulasi tenggat hukum otomatis.</p>
              <button disabled={busy} className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                Registrasi Permintaan
              </button>
            </form>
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
              Status
              <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }} className="field-input mt-1">
                {STATUSES.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Jenis
              <select value={kindFilter} onChange={e => { setKindFilter(e.target.value); setPage(1); }} className="field-input mt-1">
                <option value="all">all</option>
                {KINDS.map(k => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 text-sm font-semibold">
              <input type="checkbox" checked={overdueOnly} onChange={e => { setOverdueOnly(e.target.checked); setPage(1); }} />
              Hanya Overdue
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Cari referensi
              <div className="mt-1 flex gap-2">
                <input maxLength={120} value={searchInput} onChange={e => setSearchInput(e.target.value)} placeholder="Nomor referensi..." className="field-input" />
                <button type="submit" disabled={busy} className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white">
                  Cari
                </button>
              </div>
            </label>
          </form>

          <section className="workspace-card overflow-x-auto p-5">
            {m.requests.length === 0 ? (
              <EmptyState title="Tidak ada permintaan yang cocok dengan filter" />
            ) : (
              <table className="workspace-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Referensi</th>
                    <th>Jenis</th>
                    <th>Status</th>
                    <th>Target (WIB)</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {m.requests.map(r => (
                    <tr key={r.id}>
                      <td className="font-mono font-bold">{r.reference}</td>
                      <td>{r.kind}</td>
                      <td>
                        <StatusBadge status={r.overdue ? 'overdue' : r.status} label={r.overdue ? `${r.status} / OVERDUE` : r.status} />
                      </td>
                      <td>{new Date(r.dueAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</td>
                      <td>
                        <button disabled={busy} onClick={() => { setSelected(r.id); setRef(''); }} className="text-xs font-extrabold text-teal-800 underline">
                          Detail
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
            <section className="workspace-card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold">{current.reference}</h2>
                <StatusBadge status={current.overdue ? 'overdue' : current.status} />
              </div>
              {actions.length > 0 && (
                <div className="space-y-3 rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-4">
                  <label className="block text-sm font-bold">
                    Referensi bukti tindakan (min 8 karakter)
                    <input minLength={8} maxLength={160} value={ref} onChange={e => setRef(e.target.value)} className="field-input mt-1" />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {actions.map(action => (
                      <button
                        key={action}
                        disabled={busy || ref.trim().length < 8}
                        onClick={() => {
                          if (window.confirm('Catat tindakan ' + action + '?')) {
                            void act({ action, requestId: current.id, reference: ref });
                          }
                        }}
                        className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white"
                      >
                        {action}
                      </button>
                    ))}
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
