'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { BrandLogoMark } from '@/components/BrandLogo';

type Certificate = {
  id: string;
  number: string;
  title: string;
  status: 'issued' | 'revoked';
  issuedAt: string;
  revokedAt: string | null;
};

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      })
    : '—';

export default function MyCertificates() {
  const { classId } = useParams<{ classId: string }>();
  const [data, setData] = useState<{ classId: string; sessionScope?: string; certificates: Certificate[] } | null>(null);
  const [error, setError] = useState('');
  const [needsRecovery, setNeedsRecovery] = useState(false);
  const [claimToken, setClaimToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setError('');
    setNeedsRecovery(false);
    fetch('/api/class/' + encodeURIComponent(classId) + '/my-certificates', {
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async r => {
        if (r.status === 403) {
          if (active) setNeedsRecovery(true);
          throw Error('Sesi peserta tidak aktif atau telah kedaluwarsa.');
        }
        if (!r.ok) throw Error('Sertifikat tidak dapat dimuat.');
        return r.json();
      })
      .then(d => {
        if (active && d.classId === classId) setData(d);
      })
      .catch(e => {
        if (active && (!(e instanceof Error) || e.name !== 'AbortError')) {
          setError(e instanceof Error ? e.message : 'Sertifikat tidak dapat dimuat.');
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [classId, revision]);

  async function redeem(e: FormEvent) {
    e.preventDefault();
    if (busy || claimToken.trim().length < 32) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch('/api/class/' + encodeURIComponent(classId) + '/certificates/recovery', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ claimToken: claimToken.trim() })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(d.error || 'Token pemulihan tidak valid, sudah digunakan, atau kedaluwarsa.');
      setClaimToken('');
      setNotice('Sesi khusus unduh sertifikat aktif selama 15 menit.');
      setRevision(v => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pemulihan gagal.');
    } finally {
      setBusy(false);
    }
  }

  const m = data?.classId === classId ? data : null;

  return (
    <div className="min-h-screen bg-[#f4f7f9] text-[#0b2338]">
      <a
        href="#my-cert-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0e8c7a] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Lewati ke daftar sertifikat
      </a>

      <header className="bg-gradient-to-br from-[#061c2e] via-[#0a2d42] to-[#0b4a52] text-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 py-5">
          <a href="/" className="inline-flex items-center gap-2.5 text-white no-underline" aria-label="TrainLive — beranda">
            <BrandLogoMark size="md" />
            <span className="text-lg font-extrabold tracking-tight">
              Train<span className="text-[#5eead4]">Live</span>
            </span>
          </a>
          <a
            className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            href={'/class/' + encodeURIComponent(classId)}
          >
            ← Kembali ke Ruang Kelas
          </a>
        </div>
        <div className="mx-auto max-w-3xl px-5 pb-8 pt-2">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#62ebd3]">
            M16 / Participant Credentials
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Sertifikat Saya</h1>
          <p className="mt-2 text-sm text-[#c8dfe8]">
            Unduh dokumen sertifikat resmi berformat PDF Unicode dan verifikasi keabsahan nomor sertifikat Anda.
          </p>
        </div>
      </header>

      <main id="my-cert-main" className="mx-auto max-w-3xl space-y-5 px-5 py-8">
        {notice && (
          <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900">
            {error}
          </p>
        )}
        {!error && !m && (
          <p role="status" className="workspace-card p-6 text-sm text-slate-600">
            Memuat sertifikat...
          </p>
        )}

        {needsRecovery && (
          <form onSubmit={redeem} className="workspace-card space-y-4 p-6">
            <div>
              <h2 className="text-lg font-extrabold text-[#0b2338]">Pemulihan Akses Unduh Sertifikat</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Jika sesi pelatihan 72 jam Anda telah berakhir, masukkan token pemulihan sekali pakai dari penyelenggara pelatihan.
                Nomor sertifikat publik tidak dapat digunakan sebagai kredensial unduhan.
              </p>
            </div>
            <div>
              <label htmlFor="claim-token" className="field-label">
                Token Pemulihan Sekali Pakai <span className="text-rose-600">*</span>
              </label>
              <input
                id="claim-token"
                required
                minLength={32}
                maxLength={128}
                autoComplete="off"
                value={claimToken}
                onChange={e => setClaimToken(e.target.value)}
                placeholder="Tempel token pemulihan dari penyelenggara"
                className="field-input mt-1 font-mono text-sm"
              />
            </div>
            <button
              disabled={busy || claimToken.trim().length < 32}
              type="submit"
              className="rounded-xl bg-[#0e8c7a] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#0b7465] disabled:opacity-50"
            >
              {busy ? 'Memverifikasi...' : 'Aktifkan Sesi Unduh (15 Menit)'}
            </button>
          </form>
        )}

        {m?.sessionScope === 'certificate_only' && (
          <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
            Anda masuk menggunakan sesi pemulihan terbatas (berlaku 15 menit khusus untuk mengunduh sertifikat; akses aktivitas kelas tetap dibatasi).
          </p>
        )}

        {m && !m.certificates.length && (
          <div className="workspace-card p-6 text-sm text-slate-600">
            Belum ada sertifikat yang diterbitkan untuk akun Anda pada kelas ini.
          </div>
        )}

        <div className="space-y-4">
          {m?.certificates.map(c => (
            <article key={c.id} className="workspace-card space-y-3 p-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0b2338]">{c.title}</h2>
                  <p className="mt-1 break-all font-mono text-xs text-slate-600">{c.number}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide ${
                    c.status === 'issued'
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-rose-100 text-rose-900'
                  }`}
                >
                  {c.status === 'issued' ? 'Aktif' : 'Dicabut'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Terbit: <strong>{formatDate(c.issuedAt)}</strong>
                {c.revokedAt ? ` · Dicabut: ${formatDate(c.revokedAt)}` : ''}
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                {c.status === 'issued' && (
                  <a
                    className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#0b7465]"
                    href={'/api/class/' + encodeURIComponent(classId) + '/certificates/' + encodeURIComponent(c.id) + '/pdf'}
                  >
                    Unduh PDF Sertifikat
                  </a>
                )}
                <a
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#0b2338] hover:bg-slate-50"
                  href={'/verify-certificate?number=' + encodeURIComponent(c.number)}
                >
                  Periksa Status Publik
                </a>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
