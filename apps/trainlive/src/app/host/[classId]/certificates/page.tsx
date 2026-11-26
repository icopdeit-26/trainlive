'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Certificate = {
  id: string;
  participantId: string;
  name: string;
  title: string;
  status: 'pending' | 'issued' | 'revoked';
  number: string | null;
  postScore: number;
  attendanceEvidence: string;
  requestedAt: string;
  issuedAt: string | null;
  revokedAt: string | null;
  ownRequest: boolean;
};

type Data = {
  classId: string;
  canApprove: boolean;
  participants: { id: string; name: string }[];
  certificates: Certificate[];
};

type RecoveryToken = { certificateId: string; claimToken: string; expiresAt: string };

export default function CertificateRegister() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/certificates';
  const [data, setData] = useState<Data | null>(null);
  const [participant, setParticipant] = useState('');
  const [evidence, setEvidence] = useState('');
  const [selected, setSelected] = useState('');
  const [reason, setReason] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [recovery, setRecovery] = useState<RecoveryToken | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setError('');
    setParticipant('');
    setEvidence('');
    setSelected('');
    setReason('');
    setRecovery(null);
    fetch(endpoint, { cache: 'no-store', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses register sertifikat ditolak.' : 'Register gagal dimuat.');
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
  const rows = m?.certificates || [];
  const current = rows.find(c => c.id === selected);

  async function act(body: Record<string, unknown>) {
    if (busy || !m) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!r.ok) {
        throw Error(
          r.status === 403
            ? 'Operasi tidak diizinkan atau kelas belum ditutup.'
            : r.status === 409
              ? 'Sertifikat peserta sudah terdaftar.'
              : 'Persyaratan atau data sertifikat belum terpenuhi.'
        );
      }
      setNotice('Perubahan register tersimpan.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operasi gagal');
    } finally {
      setBusy(false);
    }
  }

  async function issueRecovery(certificateId: string) {
    if (busy || !m) return;
    setBusy(true);
    setError('');
    setNotice('');
    setRecovery(null);
    try {
      const r = await fetch(endpoint + '/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ certificateId, ttlMinutes: 30 })
      });
      if (!r.ok) throw Error('Gagal membuat token pemulihan sertifikat.');
      const d = await r.json();
      setRecovery({ certificateId, claimToken: d.claimToken, expiresAt: d.expiresAt });
      setNotice('Token pemulihan sekali pakai dibuat (berlaku 30 menit). Kirimkan secara privat hanya kepada peserta yang bersangkutan.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operasi gagal');
    } finally {
      setBusy(false);
    }
  }

  function request(e: FormEvent) {
    e.preventDefault();
    if (participant && evidence.trim().length >= 10) void act({ action: 'request', participantId: participant, evidence });
  }

  const filtered = rows.filter(c => filter === 'all' || c.status === filter);

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M16 / Certificate Management"
      title="Completion Certificate Register"
      subtitle="Pengajuan berbasis kehadiran formal & post-test >= 75, persetujuan independen (maker-checker), PDF Unicode + QR, pemulihan unduhan aman, dan pencabutan sertifikat."
      showEnterpriseNav={false}
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!m && !error && <LoadingState label="Memuat register sertifikat..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Pending Approval" value={rows.filter(c => c.status === 'pending').length} tone="amber" />
            <KpiCard label="Issued (Aktif)" value={rows.filter(c => c.status === 'issued').length} tone="teal" />
            <KpiCard label="Revoked (Dicabut)" value={rows.filter(c => c.status === 'revoked').length} tone="rose" />
          </section>

          <form onSubmit={request} className="workspace-card space-y-3 p-5">
            <h2 className="text-lg font-extrabold">Pengajuan Sertifikat</h2>
            <p className="text-xs text-slate-600">
              Kelas harus closed, post-test minimal 75, dan kehadiran formal harus disetujui secara independen terlebih dahulu. Heartbeat bukan bukti kehadiran formal.
            </p>
            <fieldset disabled={busy} className="space-y-3">
              <label className="block text-sm font-semibold">
                Peserta (hanya yang kehadiran formalnya telah approved)
                <select required value={participant} onChange={e => setParticipant(e.target.value)} className="field-input mt-1">
                  <option value="">Pilih peserta</option>
                  {m.participants
                    .filter(p => !rows.some(c => c.participantId === p.id))
                    .map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                </select>
              </label>
              <label className="block text-sm font-semibold">
                Bukti kehadiran (referensi dokumen dan hasil konfirmasi, min 10 karakter)
                <textarea required minLength={10} maxLength={1000} value={evidence} onChange={e => setEvidence(e.target.value)} className="field-input field-area mt-1" />
              </label>
              <button type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                Ajukan Sertifikat
              </button>
            </fieldset>
          </form>

          <section className="workspace-card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold">Certificate Register</h2>
              <label className="flex items-center gap-2 text-sm font-semibold">
                Status
                <select value={filter} onChange={e => setFilter(e.target.value)} className="rounded-lg border border-[#cadce1] bg-white px-3 py-1.5 text-sm">
                  {['all', 'pending', 'issued', 'revoked'].map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            {filtered.length === 0 ? (
              <EmptyState title="Belum ada sertifikat pada filter ini" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Peserta / Program</th>
                      <th>Post-Test</th>
                      <th>Status</th>
                      <th>Nomor</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(c => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.name}</strong>
                          <p className="text-xs text-slate-600">{c.title}</p>
                        </td>
                        <td className="font-bold tabular-nums">{c.postScore}</td>
                        <td><StatusBadge status={c.status} /></td>
                        <td className="break-all font-mono text-xs">{c.number || '—'}</td>
                        <td>
                          <button
                            disabled={busy}
                            type="button"
                            onClick={() => {
                              setSelected(c.id);
                              setReason('');
                              setRecovery(null);
                            }}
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

          {current && (
            <section className="workspace-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold">{current.name}</h2>
                <StatusBadge status={current.status} />
              </div>
              <p className="whitespace-pre-wrap break-words text-sm"><strong>Bukti kehadiran:</strong> {current.attendanceEvidence}</p>
              <p className="text-sm"><strong>Post-test:</strong> {current.postScore}</p>

              {current.status === 'issued' && (
                <div className="space-y-3 rounded-xl border border-[#cde5e0] bg-[#f4fbf9] p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      className="inline-flex min-h-[42px] items-center rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white no-underline"
                      href={endpoint + '/' + encodeURIComponent(current.id) + '/pdf'}
                    >
                      Unduh PDF Sertifikat (Unicode + QR)
                    </a>
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => void issueRecovery(current.id)}
                      className="rounded-xl border border-teal-700 bg-white px-4 py-2 text-xs font-extrabold text-teal-900"
                    >
                      Terbitkan Token Pemulihan Unduhan (30 menit, sekali pakai)
                    </button>
                  </div>
                  {recovery && recovery.certificateId === current.id && (
                    <div role="status" className="rounded-lg border border-teal-300 bg-white p-3 text-xs">
                      <p className="font-bold text-teal-900">Token pemulihan sekali pakai (hanya tampil sekali):</p>
                      <code className="mt-1 block break-all rounded bg-slate-50 p-2 font-mono text-xs">{recovery.claimToken}</code>
                      <p className="mt-1 text-slate-600">
                        Berlaku sampai: {new Date(recovery.expiresAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB. Peserta menukarkan token ini pada halaman <code>/class/{classId}/my-certificates</code>.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {m.canApprove && current.status === 'pending' && !current.ownRequest && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => {
                    if (window.confirm('Terbitkan sertifikat setelah memeriksa bukti kehadiran?')) {
                      void act({ action: 'issue', certificateId: current.id });
                    }
                  }}
                  className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white"
                >
                  Setujui Penerbitan Sertifikat
                </button>
              )}

              {current.ownRequest && current.status === 'pending' && (
                <p className="text-sm font-medium text-amber-800">Menunggu reviewer independen.</p>
              )}

              {m.canApprove && current.status === 'issued' && (
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    if (window.confirm('Cabut sertifikat ini? Token pemulihan yang belum digunakan juga akan langsung dibatalkan.')) {
                      void act({ action: 'revoke', certificateId: current.id, reason });
                    }
                  }}
                  className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/50 p-4"
                >
                  <label className="block text-sm font-bold text-rose-900">
                    Alasan pencabutan (min 10 karakter)
                    <textarea required minLength={10} maxLength={1000} value={reason} onChange={e => setReason(e.target.value)} className="field-input field-area mt-1" />
                  </label>
                  <button disabled={busy} type="submit" className="rounded-xl border border-rose-700 bg-white px-4 py-2 text-xs font-extrabold text-rose-800">
                    Cabut Sertifikat
                  </button>
                </form>
              )}
            </section>
          )}
        </>
      )}
    </EnterpriseShell>
  );
}
