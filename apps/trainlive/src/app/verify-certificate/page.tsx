import type { Metadata } from 'next';
import { transaction } from '@/lib/db';
import { BrandLogoMark } from '@/components/BrandLogo';

export const metadata: Metadata = {
  title: 'Verifikasi Sertifikat | TrainLive Enterprise',
  robots: { index: false, follow: false },
  referrer: 'no-referrer'
};
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function VerifyCertificate({
  searchParams
}: {
  searchParams: Promise<{ number?: string | string[] }>;
}) {
  const q = await searchParams;
  const number = typeof q.number === 'string' ? q.number.trim().toUpperCase() : '';
  let result: { status: string; issuedAt?: string; revokedAt?: string } | null = null;
  if (/^TL-[A-F0-9]{32}$/.test(number)) {
    try {
      result = await transaction(
        null,
        async db => (await db.query('SELECT trainlive.verify_certificate($1) AS result', [number])).rows[0].result
      );
    } catch {
      result = { status: 'unavailable' };
    }
  } else if (number) {
    result = { status: 'not_found' };
  }

  const formatDate = (value?: string) =>
    value
      ? new Date(value).toLocaleDateString('id-ID', {
          timeZone: 'Asia/Jakarta',
          day: '2-digit',
          month: 'long',
          year: 'numeric'
        })
      : '—';

  const statusMeta =
    result?.status === 'issued'
      ? {
          badge: 'bg-emerald-100 text-emerald-900 border-emerald-200',
          card: 'border-emerald-200 bg-emerald-50/70',
          label: 'Terdaftar — Aktif'
        }
      : result?.status === 'revoked'
        ? {
            badge: 'bg-rose-100 text-rose-900 border-rose-200',
            card: 'border-rose-200 bg-rose-50/70',
            label: 'Sertifikat Dicabut'
          }
        : result?.status === 'not_found'
          ? {
              badge: 'bg-amber-100 text-amber-950 border-amber-200',
              card: 'border-amber-200 bg-amber-50/70',
              label: 'Nomor Tidak Ditemukan'
            }
          : {
              badge: 'bg-slate-200 text-slate-900 border-slate-300',
              card: 'border-slate-200 bg-slate-50',
              label: 'Layanan Sementara Tidak Tersedia'
            };

  return (
    <div className="min-h-screen bg-[#f4f7f9] text-[#0b2338]">
      <a
        href="#verify-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0e8c7a] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Lewati ke formulir verifikasi
      </a>

      <header className="bg-gradient-to-br from-[#061c2e] via-[#0a2d42] to-[#0b4a52] text-white">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-5 py-5">
          <a href="/" className="inline-flex items-center gap-2.5 text-white no-underline" aria-label="TrainLive — beranda">
            <BrandLogoMark size="md" />
            <span className="text-lg font-extrabold tracking-tight">
              Train<span className="text-[#5eead4]">Live</span>
            </span>
          </a>
          <a
            href="/"
            className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
          >
            Beranda Peserta
          </a>
        </div>
        <div className="mx-auto max-w-2xl px-5 pb-8 pt-2">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#62ebd3]">
            M16 / Public Certificate Verification
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Verifikasi Sertifikat</h1>
          <p className="mt-2 text-sm text-[#c8dfe8]">
            Periksa status keabsahan nomor sertifikat yang tercetak atau terpindai dari QR code dokumen TrainLive.
          </p>
        </div>
      </header>

      <main id="verify-main" className="mx-auto max-w-2xl space-y-5 px-5 py-8">
        <form action="/verify-certificate" method="get" className="workspace-card space-y-4 p-6">
          <div>
            <label htmlFor="cert-number" className="field-label">
              Nomor Sertifikat <span className="text-rose-600">*</span>
            </label>
            <input
              id="cert-number"
              name="number"
              defaultValue={number.slice(0, 35)}
              required
              maxLength={35}
              pattern="TL-[A-Fa-f0-9]{32}"
              placeholder="TL-0123456789ABCDEF0123456789ABCDEF"
              className="field-input mt-1 font-mono text-sm uppercase tracking-wide"
              autoComplete="off"
              aria-describedby="cert-format-hint"
            />
            <p id="cert-format-hint" className="mt-1.5 text-xs text-slate-600">
              Format: awalan <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">TL-</code> diikuti 32 karakter heksadesimal.
            </p>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#0e8c7a] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-[#0b7465]"
          >
            Verifikasi Status
          </button>
        </form>

        {result && (
          <section role="status" aria-live="polite" className={`space-y-3 rounded-2xl border p-6 shadow-sm ${statusMeta.card}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold">{statusMeta.label}</h2>
              <span className={`rounded-full border px-3 py-1 text-xs font-extrabold uppercase tracking-wide ${statusMeta.badge}`}>
                {result.status}
              </span>
            </div>
            {number && (
              <p className="break-all font-mono text-xs text-slate-700">
                Nomor diperiksa: <strong>{number}</strong>
              </p>
            )}
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {result.issuedAt && (
                <div className="rounded-xl bg-white/80 p-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tanggal Terbit</dt>
                  <dd className="mt-0.5 font-bold text-[#0b2338]">{formatDate(result.issuedAt)}</dd>
                </div>
              )}
              {result.revokedAt && (
                <div className="rounded-xl bg-white/80 p-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-rose-700">Tanggal Dicabut</dt>
                  <dd className="mt-0.5 font-bold text-rose-900">{formatDate(result.revokedAt)}</dd>
                </div>
              )}
            </dl>
            <p className="text-xs leading-relaxed text-slate-600">
              Pemeriksaan ini hanya membuktikan status nomor dalam register resmi TrainLive. Demi pelindungan data pribadi (UU PDP),
              halaman publik ini tidak menampilkan nama pemegang, isi PDF, atau tautan unduhan. Hubungi penerbit pelatihan untuk
              verifikasi identitas dan dokumen.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
