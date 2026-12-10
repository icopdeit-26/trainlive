'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type LegalHold = {
  id: string;
  reference: string;
  category: string;
  reason: string;
  legalBasis: string;
  status: 'active' | 'released';
  placedAt: string;
  releasedAt: string | null;
  releaseNote: string | null;
  ownAction: boolean;
};

type PrivacyNotice = {
  id: string;
  versionCode: string;
  title: string;
  summary: string;
  status: 'draft' | 'published' | 'superseded';
  authoredAt: string;
  publishedAt: string | null;
  ownDraft: boolean;
};

type ConsentBasis = {
  id: string;
  activity: string;
  category: string;
  lawfulBasis: string;
  purpose: string;
  noticeVersionId: string | null;
  status: string;
  updatedAt: string;
};

type PrivacyIncident = {
  id: string;
  reference: string;
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedCategories: string;
  estimatedSubjects: number;
  discoveredAt: string;
  notificationDeadline: string;
  overdue: boolean;
  status: 'open' | 'investigating' | 'contained' | 'notified' | 'closed';
  summary: string;
  closedAt: string | null;
  closureNote: string | null;
  ownReport: boolean;
};

type GovernanceData = {
  classId: string;
  organization: string;
  canWrite: boolean;
  canApprove: boolean;
  summary: {
    activeLegalHolds: number;
    publishedNotices: number;
    activeConsentBases: number;
    openIncidents: number;
    overdueIncidents: number;
  };
  legalHolds: LegalHold[];
  notices: PrivacyNotice[];
  consentBases: ConsentBasis[];
  incidents: PrivacyIncident[];
};

const DATA_CATEGORIES = ['participant_profile', 'assessment', 'worksheet', 'attendance', 'certificate', 'audit', 'followup'] as const;
const LAWFUL_BASES = [
  ['consent', 'Persetujuan eksplisit (Pasal 20(2)(a))'],
  ['contract', 'Pemenuhan kewajiban perjanjian (Pasal 20(2)(b))'],
  ['legal_obligation', 'Kewajiban hukum (Pasal 20(2)(c))'],
  ['vital_interest', 'Kepentingan vital subjek data (Pasal 20(2)(d))'],
  ['public_interest', 'Kepentingan umum / otoritas (Pasal 20(2)(e))'],
  ['legitimate_interest', 'Kepentingan sah lainnya (Pasal 20(2)(f))']
] as const;

type Tab = 'holds' | 'notices' | 'consent' | 'incidents';

export default function PrivacyGovernancePage() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = `/api/class/${encodeURIComponent(classId)}/privacy/governance`;

  const [tab, setTab] = useState<Tab>('holds');
  const [data, setData] = useState<GovernanceData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  // Legal hold form
  const [holdRef, setHoldRef] = useState('');
  const [holdCat, setHoldCat] = useState('all');
  const [holdBasis, setHoldBasis] = useState('');
  const [holdReason, setHoldReason] = useState('');
  const [releaseTarget, setReleaseTarget] = useState('');
  const [releaseNote, setReleaseNote] = useState('');

  // Notice draft form
  const [noticeCode, setNoticeCode] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeSummary, setNoticeSummary] = useState('');

  // Consent basis form
  const [activity, setActivity] = useState('');
  const [basisCat, setBasisCat] = useState('participant_profile');
  const [lawful, setLawful] = useState('consent');
  const [purpose, setPurpose] = useState('');
  const [linkedNotice, setLinkedNotice] = useState('');

  // Incident form
  const [incRef, setIncRef] = useState('');
  const [incTitle, setIncTitle] = useState('');
  const [incSeverity, setIncSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [incCategories, setIncCategories] = useState('participant_profile');
  const [incSubjects, setIncSubjects] = useState('0');
  const [incDiscovered, setIncDiscovered] = useState('');
  const [incSummary, setIncSummary] = useState('');
  const [incTarget, setIncTarget] = useState('');
  const [incNote, setIncNote] = useState('');

  useEffect(() => {
    let active = true;
    const c = new AbortController();
    setData(null);
    setError('');
    fetch(endpoint, { cache: 'no-store', signal: c.signal })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses tata kelola privasi ditolak.' : 'Register gagal dimuat.');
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

  async function submitAction(body: Record<string, unknown>, successMsg: string, onSuccess?: () => void) {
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
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw Error(d.error || 'Tindakan ditolak atau tidak memenuhi maker-checker.');
      }
      onSuccess?.();
      setNotice(successMsg);
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operasi gagal.');
    } finally {
      setBusy(false);
    }
  }

  function submitHold(e: FormEvent) {
    e.preventDefault();
    void submitAction(
      { action: 'place_hold', reference: holdRef, category: holdCat, legalBasis: holdBasis, reason: holdReason },
      'Legal hold aktif dicatat. Pelepasan memerlukan persetujuan independen.',
      () => {
        setHoldRef('');
        setHoldBasis('');
        setHoldReason('');
      }
    );
  }

  function submitNoticeDraft(e: FormEvent) {
    e.preventDefault();
    void submitAction(
      { action: 'draft_notice', versionCode: noticeCode, title: noticeTitle, summary: noticeSummary },
      'Draft pemberitahuan privasi tersimpan. Publikasi memerlukan pemeriksa independen.',
      () => {
        setNoticeCode('');
        setNoticeTitle('');
        setNoticeSummary('');
      }
    );
  }

  function submitBasis(e: FormEvent) {
    e.preventDefault();
    void submitAction(
      {
        action: 'upsert_basis',
        activity,
        category: basisCat,
        lawfulBasis: lawful,
        purpose,
        noticeVersionId: linkedNotice || null
      },
      'Dasar pemrosesan (Lawful Basis) diperbarui dan dicatat dalam audit trail.',
      () => {
        setActivity('');
        setPurpose('');
      }
    );
  }

  function submitIncident(e: FormEvent) {
    e.preventDefault();
    const dt = new Date(incDiscovered);
    if (!Number.isFinite(dt.getTime())) {
      setError('Masukkan waktu penemuan insiden yang valid.');
      return;
    }
    void submitAction(
      {
        action: 'create_incident',
        reference: incRef,
        title: incTitle,
        severity: incSeverity,
        affectedCategories: incCategories,
        estimatedSubjects: Number(incSubjects) || 0,
        discoveredAt: dt.toISOString(),
        summary: incSummary
      },
      'Insiden privasi dicatat dengan batas notifikasi 3×24 jam (UU PDP Pasal 46).',
      () => {
        setIncRef('');
        setIncTitle('');
        setIncSummary('');
      }
    );
  }

  const m = data?.classId === classId ? data : null;
  const fmtDt = (s?: string | null) => (s ? `${new Date(s).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB` : '—');

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M19 / UU PDP Governance Suite"
      title="Legal Hold, Privacy Notice, Consent Basis & Incidents"
      subtitle="Pengendalian tata kelola pelindungan data pribadi per tenant (UU No. 27 Tahun 2022). Fitur teknis mendukung kepatuhan operasional dan tidak menggantikan penetapan DPO atau persetujuan hukum."
      backHref={`/host/${encodeURIComponent(classId)}/privacy`}
      backLabel="Kembali ke Privacy Center"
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
      {!m && !error && <LoadingState label="Memuat register tata kelola privasi..." />}

      {m && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard label="Active Legal Holds" value={m.summary.activeLegalHolds} tone={m.summary.activeLegalHolds > 0 ? 'amber' : 'neutral'} />
            <KpiCard label="Published Notice" value={m.summary.publishedNotices} tone="teal" />
            <KpiCard label="Lawful Bases" value={m.summary.activeConsentBases} tone="neutral" />
            <KpiCard label="Open Incidents" value={m.summary.openIncidents} tone={m.summary.openIncidents > 0 ? 'amber' : 'neutral'} />
            <KpiCard label="Overdue 72h SLA" value={m.summary.overdueIncidents} tone={m.summary.overdueIncidents > 0 ? 'rose' : 'teal'} />
          </section>

          <div role="tablist" aria-label="Register privasi" className="flex flex-wrap gap-2">
            {(
              [
                ['holds', `Legal Hold (${m.legalHolds.length})`],
                ['notices', `Privacy Notice (${m.notices.length})`],
                ['consent', `Consent & Lawful Basis (${m.consentBases.length})`],
                ['incidents', `Privacy Incidents (${m.incidents.length})`]
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={
                  tab === key
                    ? 'rounded-xl bg-[#0b796f] px-4 py-2 text-sm font-extrabold text-white'
                    : 'rounded-xl border border-[#dce9ec] bg-white px-4 py-2 text-sm font-bold text-[#1a3d50] hover:bg-[#f0faf8]'
                }
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'holds' && (
            <div className="space-y-5">
              {m.canWrite && (
                <form onSubmit={submitHold} className="workspace-card space-y-3 p-5">
                  <h2 className="text-lg font-extrabold">Catat Legal Hold Baru</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-sm font-semibold">
                      Referensi Legal Hold
                      <input required minLength={6} maxLength={120} value={holdRef} onChange={e => setHoldRef(e.target.value)} placeholder="LH-2026-001" className="field-input mt-1" />
                    </label>
                    <label className="text-sm font-semibold">
                      Cakupan Kategori
                      <select value={holdCat} onChange={e => setHoldCat(e.target.value)} className="field-input mt-1">
                        <option value="all">Seluruh kategori (all)</option>
                        {DATA_CATEGORIES.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Dasar Hukum / Surat Perintah
                      <input required minLength={6} maxLength={300} value={holdBasis} onChange={e => setHoldBasis(e.target.value)} placeholder="Surat Pemeriksaan / Litigasi" className="field-input mt-1" />
                    </label>
                  </div>
                  <label className="block text-sm font-semibold">
                    Alasan Legal Hold (min 10 karakter)
                    <textarea required minLength={10} maxLength={1000} value={holdReason} onChange={e => setHoldReason(e.target.value)} className="field-input field-area mt-1" />
                  </label>
                  <button disabled={busy} type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                    Aktifkan Legal Hold
                  </button>
                </form>
              )}

              <section className="workspace-card overflow-x-auto p-5">
                <h2 className="mb-3 text-lg font-extrabold">Register Legal Hold</h2>
                {m.legalHolds.length === 0 ? (
                  <EmptyState title="Belum ada Legal Hold tercatat" description="Legal Hold aktif mencegah penghapusan data di masa depan hingga dilepas oleh pemeriksa independen." />
                ) : (
                  <table className="workspace-table w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th>Referensi</th>
                        <th>Kategori</th>
                        <th>Dasar Hukum</th>
                        <th>Status</th>
                        <th>Waktu</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.legalHolds.map(h => (
                        <tr key={h.id}>
                          <td className="font-bold">{h.reference}</td>
                          <td>{h.category}</td>
                          <td>{h.legalBasis}</td>
                          <td><StatusBadge status={h.status} /></td>
                          <td>{fmtDt(h.placedAt)}</td>
                          <td>
                            {h.status === 'active' && m.canApprove && !h.ownAction ? (
                              <button type="button" onClick={() => { setReleaseTarget(h.id); setReleaseNote(''); }} className="text-xs font-bold text-teal-800 underline">
                                Lepas (Independen)
                              </button>
                            ) : h.status === 'active' && h.ownAction ? (
                              <span className="text-xs text-slate-500">Menunggu checker independen</span>
                            ) : (
                              <span className="text-xs text-slate-500">{h.releaseNote || '—'}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {releaseTarget && (
                  <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <h3 className="font-bold">Konfirmasi Pelepasan Legal Hold (Maker-Checker)</h3>
                    <label className="block text-sm">
                      Catatan persetujuan hukum (min 10 karakter)
                      <textarea maxLength={1000} value={releaseNote} onChange={e => setReleaseNote(e.target.value)} className="field-input field-area mt-1" />
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy || releaseNote.trim().length < 10}
                        onClick={() =>
                          void submitAction(
                            { action: 'release_hold', holdId: releaseTarget, note: releaseNote },
                            'Legal Hold dilepas oleh pemeriksa independen.',
                            () => { setReleaseTarget(''); setReleaseNote(''); }
                          )
                        }
                        className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white"
                      >
                        Simpan Pelepasan
                      </button>
                      <button type="button" onClick={() => setReleaseTarget('')} className="rounded-xl border bg-white px-4 py-2 text-xs font-bold">
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'notices' && (
            <div className="space-y-5">
              {m.canWrite && (
                <form onSubmit={submitNoticeDraft} className="workspace-card space-y-3 p-5">
                  <h2 className="text-lg font-extrabold">Buat Draft Pemberitahuan Privasi (Privacy Notice)</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-sm font-semibold">
                      Kode Versi
                      <input required minLength={2} maxLength={40} value={noticeCode} onChange={e => setNoticeCode(e.target.value)} placeholder="v2026.1" className="field-input mt-1" />
                    </label>
                    <label className="text-sm font-semibold sm:col-span-2">
                      Judul Pemberitahuan
                      <input required minLength={5} maxLength={200} value={noticeTitle} onChange={e => setNoticeTitle(e.target.value)} placeholder="Pemberitahuan Privasi Peserta Pelatihan" className="field-input mt-1" />
                    </label>
                  </div>
                  <label className="block text-sm font-semibold">
                    Ringkasan Pemberitahuan (min 20 karakter)
                    <textarea required minLength={20} maxLength={4000} value={noticeSummary} onChange={e => setNoticeSummary(e.target.value)} className="field-input field-area mt-1" />
                  </label>
                  <button disabled={busy} type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                    Simpan Draft Versi
                  </button>
                </form>
              )}

              <section className="workspace-card overflow-x-auto p-5">
                <h2 className="mb-3 text-lg font-extrabold">Riwayat Versi Privacy Notice</h2>
                {m.notices.length === 0 ? (
                  <EmptyState title="Belum ada versi Privacy Notice" description="Buat draft dan sahkan melalui persetujuan independen untuk mempublikasikan pemberitahuan privasi aktif." />
                ) : (
                  <table className="workspace-table w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th>Versi</th>
                        <th>Judul</th>
                        <th>Status</th>
                        <th>Publikasi</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.notices.map(n => (
                        <tr key={n.id}>
                          <td className="font-bold">{n.versionCode}</td>
                          <td>
                            <div className="font-semibold">{n.title}</div>
                            <p className="mt-0.5 max-w-xl text-xs text-slate-600">{n.summary}</p>
                          </td>
                          <td><StatusBadge status={n.status} /></td>
                          <td>{fmtDt(n.publishedAt)}</td>
                          <td>
                            {n.status === 'draft' && m.canApprove && !n.ownDraft ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  if (window.confirm(`Publikasikan Privacy Notice ${n.versionCode}? Versi aktif sebelumnya akan menjadi superseded.`)) {
                                    void submitAction({ action: 'publish_notice', noticeId: n.id }, `Privacy Notice ${n.versionCode} dipublikasikan.`);
                                  }
                                }}
                                className="rounded-lg bg-[#0b796f] px-3 py-1.5 text-xs font-extrabold text-white"
                              >
                                Publikasikan
                              </button>
                            ) : n.status === 'draft' && n.ownDraft ? (
                              <span className="text-xs text-slate-500">Menunggu checker independen</span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          )}

          {tab === 'consent' && (
            <div className="space-y-5">
              {m.canWrite && (
                <form onSubmit={submitBasis} className="workspace-card space-y-3 p-5">
                  <h2 className="text-lg font-extrabold">Register Dasar Pemrosesan (Lawful Basis — UU PDP Pasal 20)</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-semibold">
                      Aktivitas Pemrosesan
                      <input required minLength={5} maxLength={160} value={activity} onChange={e => setActivity(e.target.value)} placeholder="Registrasi Peserta Pelatihan Interaktif" className="field-input mt-1" />
                    </label>
                    <label className="text-sm font-semibold">
                      Kategori Data
                      <select value={basisCat} onChange={e => setBasisCat(e.target.value)} className="field-input mt-1">
                        {DATA_CATEGORIES.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Dasar Pemrosesan (Lawful Basis)
                      <select value={lawful} onChange={e => setLawful(e.target.value)} className="field-input mt-1">
                        {LAWFUL_BASES.map(([val, lbl]) => (
                          <option key={val} value={val}>{lbl}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Tautan Versi Privacy Notice (Opsional)
                      <select value={linkedNotice} onChange={e => setLinkedNotice(e.target.value)} className="field-input mt-1">
                        <option value="">Tidak ditautkan</option>
                        {m.notices.map(n => (
                          <option key={n.id} value={n.id}>{n.versionCode} ({n.status})</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="block text-sm font-semibold">
                    Tujuan Pemrosesan Spesifik (min 10 karakter)
                    <textarea required minLength={10} maxLength={1000} value={purpose} onChange={e => setPurpose(e.target.value)} className="field-input field-area mt-1" />
                  </label>
                  <button disabled={busy} type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                    Simpan Dasar Pemrosesan
                  </button>
                </form>
              )}

              <section className="workspace-card overflow-x-auto p-5">
                <h2 className="mb-3 text-lg font-extrabold">Daftar Aktivitas &amp; Dasar Hukum Pemrosesan</h2>
                {m.consentBases.length === 0 ? (
                  <EmptyState title="Belum ada dasar pemrosesan terdaftar" description="Petakan setiap kategori data pelatihan terhadap dasar hukum UU PDP Pasal 20 ayat (2)." />
                ) : (
                  <table className="workspace-table w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th>Aktivitas</th>
                        <th>Kategori</th>
                        <th>Lawful Basis</th>
                        <th>Tujuan</th>
                        <th>Diperbarui</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.consentBases.map(b => (
                        <tr key={b.id}>
                          <td className="font-bold">{b.activity}</td>
                          <td>{b.category}</td>
                          <td><StatusBadge status="active" label={b.lawfulBasis} /></td>
                          <td className="max-w-md text-xs">{b.purpose}</td>
                          <td>{fmtDt(b.updatedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>
          )}

          {tab === 'incidents' && (
            <div className="space-y-5">
              {m.canWrite && (
                <form onSubmit={submitIncident} className="workspace-card space-y-3 p-5">
                  <h2 className="text-lg font-extrabold">Registrasi Insiden Pelindungan Data Pribadi (SLA 3×24 Jam)</h2>
                  <p className="text-xs text-slate-600">
                    Batas waktu pemberitahuan dihitung otomatis 72 jam sejak waktu penemuan (UU PDP Pasal 46). Jangan masukkan NIK, email, atau data pribadi subjek ke dalam ringkasan.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-sm font-semibold">
                      Referensi Insiden
                      <input required minLength={6} maxLength={120} value={incRef} onChange={e => setIncRef(e.target.value)} placeholder="INC-PDP-2026-001" className="field-input mt-1" />
                    </label>
                    <label className="text-sm font-semibold">
                      Tingkat Keparahan
                      <select value={incSeverity} onChange={e => setIncSeverity(e.target.value as 'low' | 'medium' | 'high' | 'critical')} className="field-input mt-1">
                        {(['low', 'medium', 'high', 'critical'] as const).map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Estimasi Subjek Terdampak
                      <input required type="number" min={0} max={10000000} value={incSubjects} onChange={e => setIncSubjects(e.target.value)} className="field-input mt-1" />
                    </label>
                    <label className="text-sm font-semibold sm:col-span-2">
                      Judul Insiden
                      <input required minLength={6} maxLength={200} value={incTitle} onChange={e => setIncTitle(e.target.value)} className="field-input mt-1" />
                    </label>
                    <label className="text-sm font-semibold">
                      Waktu Ditemukan
                      <input required type="datetime-local" value={incDiscovered} onChange={e => setIncDiscovered(e.target.value)} className="field-input mt-1" />
                    </label>
                  </div>
                  <label className="block text-sm font-semibold">
                    Kategori Data Terdampak
                    <input required minLength={3} maxLength={300} value={incCategories} onChange={e => setIncCategories(e.target.value)} className="field-input mt-1" />
                  </label>
                  <label className="block text-sm font-semibold">
                    Ringkasan Penanganan Awal / Containment (min 10 karakter)
                    <textarea required minLength={10} maxLength={2000} value={incSummary} onChange={e => setIncSummary(e.target.value)} className="field-input field-area mt-1" />
                  </label>
                  <button disabled={busy} type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                    Catat Insiden Privasi
                  </button>
                </form>
              )}

              <section className="workspace-card overflow-x-auto p-5">
                <h2 className="mb-3 text-lg font-extrabold">Register Insiden Privasi</h2>
                {m.incidents.length === 0 ? (
                  <EmptyState title="Tidak ada insiden privasi tercatat" description="Seluruh insiden yang tercatat dipantau terhadap tenggat pemberitahuan 3×24 jam." />
                ) : (
                  <table className="workspace-table w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th>Referensi / Judul</th>
                        <th>Severity</th>
                        <th>Status</th>
                        <th>Batas 72 Jam (WIB)</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.incidents.map(inc => (
                        <tr key={inc.id}>
                          <td>
                            <div className="font-bold">{inc.reference}</div>
                            <div className="text-xs text-slate-600">{inc.title} ({inc.estimatedSubjects} subjek)</div>
                          </td>
                          <td><StatusBadge status={inc.severity} /></td>
                          <td>
                            <StatusBadge status={inc.overdue ? 'overdue' : inc.status} label={inc.overdue ? `${inc.status} / OVERDUE` : inc.status} />
                          </td>
                          <td>{fmtDt(inc.notificationDeadline)}</td>
                          <td>
                            {inc.status !== 'closed' && (m.canWrite || m.canApprove) ? (
                              <button type="button" onClick={() => { setIncTarget(inc.id); setIncNote(''); }} className="text-xs font-bold text-teal-800 underline">
                                Kelola Status
                              </button>
                            ) : (
                              <span className="text-xs text-slate-500">{inc.closureNote || 'Ditutup'}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {incTarget && (() => {
                  const sel = m.incidents.find(i => i.id === incTarget);
                  if (!sel) return null;
                  return (
                    <div className="mt-4 space-y-3 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
                      <h3 className="font-bold">Pembaruan Insiden: {sel.reference} ({sel.status})</h3>
                      <p className="text-xs text-slate-700">{sel.summary}</p>
                      <label className="block text-sm">
                        Catatan investigasi / containment / penutupan (min 10 karakter)
                        <textarea maxLength={1000} value={incNote} onChange={e => setIncNote(e.target.value)} className="field-input field-area mt-1" />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {m.canWrite &&
                          (['investigating', 'contained', 'notified'] as const).map(st => (
                            <button
                              key={st}
                              type="button"
                              disabled={busy || incNote.trim().length < 10}
                              onClick={() =>
                                void submitAction(
                                  { action: 'transition_incident', incidentId: sel.id, status: st, note: incNote },
                                  `Status insiden diperbarui menjadi ${st}.`,
                                  () => { setIncTarget(''); setIncNote(''); }
                                )
                              }
                              className="rounded-xl border bg-white px-3.5 py-2 text-xs font-bold"
                            >
                              Tandai: {st}
                            </button>
                          ))}
                        {m.canApprove && !sel.ownReport && (
                          <button
                            type="button"
                            disabled={busy || incNote.trim().length < 10}
                            onClick={() =>
                              void submitAction(
                                { action: 'transition_incident', incidentId: sel.id, status: 'closed', note: incNote },
                                'Insiden ditutup oleh pemeriksa independen.',
                                () => { setIncTarget(''); setIncNote(''); }
                              )
                            }
                            className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white"
                          >
                            Tutup Insiden (Independen)
                          </button>
                        )}
                        <button type="button" onClick={() => setIncTarget('')} className="rounded-xl border bg-white px-3.5 py-2 text-xs">
                          Batal
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </section>
            </div>
          )}
        </>
      )}
    </EnterpriseShell>
  );
}
