'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Row = {
  id: string;
  name: string;
  status: 'unreviewed' | 'pending' | 'approved' | 'rejected';
  evidence: string | null;
  decisionNote: string | null;
  ownRequest: boolean;
};

type HistoryEntry = {
  id: string;
  participantId: string;
  participantName: string;
  action: 'submitted' | 'approved' | 'rejected';
  actorName: string;
  note: string;
  recordedAt: string;
};

type Data = {
  classId: string;
  classStatus: string;
  canApprove: boolean;
  participants: Row[];
  history?: HistoryEntry[];
};

export default function AttendanceApproval() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/attendance-approval';
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState('');
  const [note, setNote] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    const c = new AbortController();
    setData(null);
    setSelected('');
    setNote('');
    setError('');
    fetch(endpoint, { cache: 'no-store', signal: c.signal })
      .then(async r => {
        if (!r.ok) throw Error('Register kehadiran tidak tersedia atau akses ditolak.');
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
  }, [endpoint, classId, revision]);

  const m = data?.classId === classId ? data : null;
  const current = m?.participants.find(p => p.id === selected);
  const currentHistory = (m?.history ?? []).filter(h => !current || h.participantId === current.id);

  async function act(action: 'submit' | 'approved' | 'rejected') {
    if (!m || !current || busy || note.trim().length < 10) return;
    if (!window.confirm('Simpan tindakan ' + action + '?')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          participantId: current.id,
          ...(action === 'submit' ? { evidence: note } : { note })
        })
      });
      if (!r.ok) throw Error('Tindakan ditolak atau persyaratan belum terpenuhi.');
      setNotice('Register kehadiran diperbarui dan dicatat pada riwayat permanen.');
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
      eyebrow="M14 / Attendance Governance"
      title="Formal Attendance Approval"
      subtitle="Persetujuan kehadiran independen (maker-checker) dengan riwayat keputusan permanen dan ekspor CSV teraudit. Heartbeat bukan bukti kehadiran formal."
      backHref={`/host/${encodeURIComponent(classId)}/attendance-overview`}
      backLabel="Kembali ke Attendance Overview"
      showEnterpriseNav={false}
      actions={
        m && (
          <div className="flex flex-wrap gap-2">
            <a
              href={`${endpoint}/export`}
              className="inline-flex min-h-[42px] items-center rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white no-underline shadow hover:brightness-110"
            >
              Export CSV Kehadiran (Teraudit)
            </a>
            <a
              href={`${endpoint}/export?maskPii=true`}
              className="inline-flex min-h-[42px] items-center rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white no-underline hover:bg-white/20"
            >
              Export CSV (Samarkan PII)
            </a>
          </div>
        )
      }
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!m && !error && <LoadingState label="Memuat register kehadiran formal..." />}

      {m && (
        <>
          <div className="rounded-xl border border-[#dce9ec] bg-white px-4 py-3 text-sm font-medium text-slate-700">
            Status kelas: <StatusBadge status={m.classStatus === 'closed' ? 'completed' : 'pending'} label={m.classStatus} />{' '}
            <span className="ml-2 text-xs text-slate-600">Pengajuan dan persetujuan kehadiran formal hanya berlaku untuk kelas berstatus closed.</span>
          </div>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KpiCard label="Unreviewed" value={m.participants.filter(p => p.status === 'unreviewed').length} />
            <KpiCard label="Pending Review" value={m.participants.filter(p => p.status === 'pending').length} tone="amber" />
            <KpiCard label="Approved" value={m.participants.filter(p => p.status === 'approved').length} tone="teal" />
            <KpiCard label="Rejected" value={m.participants.filter(p => p.status === 'rejected').length} tone="rose" />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <label className="block text-sm font-bold">
              Cari peserta
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Ketik nama peserta..." className="field-input mt-1" />
            </label>
            {m.participants.length === 0 ? (
              <EmptyState title="Belum ada peserta pada kelas ini" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Peserta</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.participants
                      .filter(p => p.name.toLowerCase().includes(search.toLowerCase()))
                      .map(p => (
                        <tr key={p.id}>
                          <td className="font-semibold">{p.name}</td>
                          <td><StatusBadge status={p.status} /></td>
                          <td>
                            <button
                              disabled={busy}
                              onClick={() => {
                                setSelected(p.id);
                                setNote('');
                              }}
                              className="text-xs font-extrabold text-teal-800 underline"
                            >
                              Detail &amp; Riwayat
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
            <section className="workspace-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold">{current.name}</h2>
                <StatusBadge status={current.status} />
              </div>
              {current.evidence && <p className="break-words text-sm"><strong>Bukti terakhir:</strong> {current.evidence}</p>}
              {current.decisionNote && <p className="break-words text-sm"><strong>Catatan keputusan terakhir:</strong> {current.decisionNote}</p>}

              {m.classStatus === 'closed' &&
                (current.status === 'unreviewed' ||
                  current.status === 'rejected' ||
                  (current.status === 'pending' && m.canApprove && !current.ownRequest)) && (
                  <div className="space-y-3 rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-4">
                    <label className="block text-sm font-bold">
                      {current.status === 'pending' ? 'Catatan keputusan independen (min 10 karakter)' : 'Referensi bukti kehadiran (min 10 karakter)'}
                      <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={1000} className="field-input field-area mt-1" />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {current.status === 'pending' ? (
                        <>
                          <button
                            disabled={busy || note.trim().length < 10}
                            onClick={() => void act('approved')}
                            className="rounded-xl bg-[#0b796f] px-4 py-2 text-sm font-extrabold text-white"
                          >
                            Setujui Kehadiran
                          </button>
                          <button
                            disabled={busy || note.trim().length < 10}
                            onClick={() => void act('rejected')}
                            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-900"
                          >
                            Tolak
                          </button>
                        </>
                      ) : (
                        <button
                          disabled={busy || note.trim().length < 10}
                          onClick={() => void act('submit')}
                          className="rounded-xl bg-[#0b796f] px-4 py-2 text-sm font-extrabold text-white"
                        >
                          {current.status === 'rejected' ? 'Ajukan Ulang Bukti Kehadiran' : 'Ajukan Kehadiran Formal'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

              {current.status === 'pending' && current.ownRequest && (
                <p className="text-sm font-medium text-amber-800">Menunggu pemeriksa independen (maker tidak dapat menyetujui pengajuan sendiri).</p>
              )}

              <div className="pt-2">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
                  Riwayat Keputusan Permanen ({currentHistory.length})
                </h3>
                {currentHistory.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Belum ada riwayat tindakan tercatat untuk peserta ini.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {currentHistory.map(h => (
                      <li key={h.id} className="rounded-xl border border-[#e2edf0] bg-white p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold">
                            <StatusBadge status={h.action === 'submitted' ? 'pending' : h.action} label={h.action} /> · {h.actorName}
                          </span>
                          <span className="text-slate-500">
                            {new Date(h.recordedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                          </span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-slate-700">{h.note}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </EnterpriseShell>
  );
}
