'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner, EnterpriseShell, KpiCard, LoadingState } from '@/components/EnterpriseShell';

type Item = {
  category: string;
  records: number;
  retentionDays: number | null;
  justification: string | null;
  updatedAt: string | null;
};

type Data = {
  classId: string;
  organization: string;
  canWrite: boolean;
  inventory: Item[];
  enforcement: 'proposal_only';
};

const labels: Record<string, string> = {
  participant_profile: 'Profil peserta',
  assessment: 'Respons (seluruh tipe)',
  worksheet: 'Lembar kerja',
  attendance: 'Persetujuan kehadiran',
  certificate: 'Sertifikat',
  audit: 'Audit trail kelas',
  followup: 'Follow-up'
};

export default function PrivacyCenter() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/privacy';
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  const [days, setDays] = useState('');
  const [justification, setJustification] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const c = new AbortController();
    setData(null);
    setSelected('');
    setDays('');
    setJustification('');
    setError('');
    fetch(endpoint, { cache: 'no-store', signal: c.signal })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses privacy ditolak.' : 'Inventaris gagal dimuat.');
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
  const current = m?.inventory.find(i => i.category === selected);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!m?.canWrite || !current || busy || !/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 36500 || justification.trim().length < 10) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: current.category, retentionDays: Number(days), justification })
      });
      if (!r.ok) throw Error('Usulan ditolak atau gagal disimpan.');
      setNotice('Usulan retensi tersimpan sebagai pending. Persetujuan independen diperlukan; tidak ada data yang dihapus.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operasi gagal');
    } finally {
      setBusy(false);
    }
  }

  const base = `/host/${encodeURIComponent(classId)}/privacy`;

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M19 / Data Privacy & Governance"
      title="Privacy Control Center"
      subtitle="Inventaris agregat tenant, usulan retensi non-destruktif, Data Subject Request, serta tata kelola UU PDP (Legal Hold, Privacy Notice, Lawful Basis, Incidents)."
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

      <section aria-label="Modul Privacy Governance" className="grid gap-3 sm:grid-cols-3">
        <a href={`${base}/retention`} className="workspace-card block p-4 no-underline transition hover:border-[#7fc5bc]">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0b796f]">Retention Policy</p>
          <p className="mt-1 text-base font-extrabold text-[#0c253b]">Register &amp; Version Comparison</p>
          <p className="mt-1 text-xs text-slate-600">Persetujuan maker-checker, filter global server-side, dan perbandingan terhadap kebijakan aktif.</p>
        </a>
        <a href={`${base}/requests`} className="workspace-card block p-4 no-underline transition hover:border-[#7fc5bc]">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0b796f]">Data Subject Rights</p>
          <p className="mt-1 text-base font-extrabold text-[#0c253b]">Data Subject Request Center</p>
          <p className="mt-1 text-xs text-slate-600">Pencatatan hak akses/koreksi/penghapusan, pencarian peserta server-side, dan SLA manual.</p>
        </a>
        <a href={`${base}/governance`} className="workspace-card block p-4 no-underline transition hover:border-[#7fc5bc]">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0b796f]">UU PDP Governance</p>
          <p className="mt-1 text-base font-extrabold text-[#0c253b]">Legal Hold, Notice, Basis &amp; Incidents</p>
          <p className="mt-1 text-xs text-slate-600">Legal hold maker-checker, versi Privacy Notice, Lawful Basis Pasal 20, dan SLA insiden 72 jam.</p>
        </a>
      </section>

      {!m && !error && <LoadingState label="Memuat inventaris data pribadi..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Kategori Data Terpantau" value={m.inventory.length} hint={m.organization} />
            <KpiCard label="Usulan Retensi Tersimpan" value={m.inventory.filter(i => i.retentionDays !== null).length} tone="teal" />
            <KpiCard label="Penghapusan Otomatis" value="OFF" tone="amber" hint="Non-destruktif; memerlukan legal hold & persetujuan" />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <p className="text-xs text-slate-600">
              Jumlah record bukan jumlah subjek data unik. Inventaris ini belum mencakup seluruh penyimpanan, log, backup dan kategori data platform. Usulan bukan kebijakan retensi yang disahkan.
            </p>
            <div className="overflow-x-auto">
              <table className="workspace-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Kategori</th>
                    <th>Record</th>
                    <th>Usulan terakhir (bukan kebijakan aktif)</th>
                    <th>Justifikasi</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {m.inventory.map(i => (
                    <tr key={i.category}>
                      <td className="font-bold">{labels[i.category] || i.category}</td>
                      <td className="tabular-nums">{i.records.toLocaleString('id-ID')}</td>
                      <td>{i.retentionDays !== null ? `${i.retentionDays} hari` : 'Belum ditetapkan'}</td>
                      <td className="max-w-xs whitespace-pre-wrap break-words text-xs">{i.justification || '—'}</td>
                      <td>
                        {m.canWrite && (
                          <button
                            disabled={busy}
                            onClick={() => {
                              setSelected(i.category);
                              setDays(i.retentionDays === null ? '' : String(i.retentionDays));
                              setJustification(i.justification || '');
                            }}
                            className="text-xs font-extrabold text-teal-800 underline"
                          >
                            Ajukan versi baru
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {m.canWrite && current && (
            <form onSubmit={save} className="workspace-card space-y-3 p-5">
              <h2 className="text-lg font-extrabold">Usulan retensi — {labels[current.category]}</h2>
              <label className="block text-sm font-semibold">
                Durasi Retensi (hari, 1–36.500)
                <input required type="number" min={1} max={36500} step={1} value={days} onChange={e => setDays(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="block text-sm font-semibold">
                Justifikasi (min 10 karakter; jangan sertakan data pribadi)
                <textarea required minLength={10} maxLength={1000} value={justification} onChange={e => setJustification(e.target.value)} className="field-input field-area mt-1" />
              </label>
              <button disabled={busy} className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                Simpan Usulan Retensi
              </button>
            </form>
          )}
        </>
      )}
    </EnterpriseShell>
  );
}
