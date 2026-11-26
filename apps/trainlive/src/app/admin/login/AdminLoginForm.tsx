'use client';

import { useState, type FormEvent } from 'react';

type Step =
  | { kind: 'credentials' }
  | { kind: 'verify'; email: string; displayName: string }
  | { kind: 'enroll'; email: string; displayName: string; qrDataUrl: string; manualKey: string };

export default function AdminLoginForm({ oidcConfigured, localEnabled }: { oidcConfigured: boolean; localEnabled: boolean }) {
  const [step, setStep] = useState<Step>({ kind: 'credentials' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState(false);

  async function submitCredentials(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        step?: 'verify' | 'enroll';
        email?: string;
        displayName?: string;
        qrDataUrl?: string;
        manualKey?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Email atau kata sandi administrator tidak valid.');
      }
      setPassword('');
      setCode('');
      if (data.step === 'enroll' && data.qrDataUrl && data.manualKey) {
        setStep({
          kind: 'enroll',
          email: data.email || email.trim().toLowerCase(),
          displayName: data.displayName || 'Administrator',
          qrDataUrl: data.qrDataUrl,
          manualKey: data.manualKey
        });
      } else {
        setStep({
          kind: 'verify',
          email: data.email || email.trim().toLowerCase(),
          displayName: data.displayName || 'Administrator'
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai login administrator.');
    } finally {
      setBusy(false);
    }
  }

  async function submit2FA(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const clean = code.replace(/\D/g, '');
    if (clean.length !== 6) {
      setError('Masukkan 6 digit angka dari aplikasi Authenticator Anda.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/admin/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean })
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        ok?: boolean;
        redirectTo?: string;
      };
      if (!res.ok || !data.redirectTo) {
        throw new Error(data.error || 'Kode 2FA tidak valid. Silakan coba lagi.');
      }
      window.location.assign(data.redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verifikasi 2FA gagal.');
    } finally {
      setBusy(false);
    }
  }

  async function resetToCredentials() {
    setError('');
    setCode('');
    setStep({ kind: 'credentials' });
    await fetch('/api/auth/admin/verify-2fa', { method: 'DELETE' }).catch(() => {});
  }

  async function copyManualKey(value: string) {
    try {
      await navigator.clipboard.writeText(value.replace(/\s+/g, ''));
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts.
    }
  }

  if (step.kind === 'enroll' || step.kind === 'verify') {
    const isEnroll = step.kind === 'enroll';
    return (
      <form onSubmit={submit2FA} className="mt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ebe6] bg-[#eef9f5] px-3.5 py-2.5 text-xs">
          <div className="min-w-0">
            <span className="block text-[10px] font-extrabold uppercase tracking-[.12em] text-[#0a7a6b]">
              {isEnroll ? 'Langkah 2 dari 2 · Aktivasi 2FA Authenticator' : 'Langkah 2 dari 2 · Verifikasi 2FA'}
            </span>
            <strong className="block truncate text-xs font-extrabold text-[#0b2338]">
              {step.displayName} · {step.email}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => void resetToCredentials()}
            className="shrink-0 text-[11px] font-bold text-[#0b7a6b] underline hover:text-[#085c51]"
          >
            Ganti akun
          </button>
        </div>

        {isEnroll && (
          <div className="rounded-2xl border border-[#dcebed] bg-[#f7fbfb] p-4">
            <p className="text-xs font-semibold leading-relaxed text-[#355365]">
              Pindai QR code berikut di <strong className="text-[#0b2338]">Google Authenticator</strong>,{' '}
              <strong className="text-[#0b2338]">Microsoft Authenticator</strong>, atau{' '}
              <strong className="text-[#0b2338]">Authy</strong> untuk mengaktifkan 2FA:
            </p>
            <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-center">
              <div className="shrink-0 rounded-xl border border-[#d2e6e3] bg-white p-2 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={step.qrDataUrl}
                  alt="QR Code Aktivasi 2FA Authenticator"
                  width={156}
                  height={156}
                  className="block h-[156px] w-[156px]"
                />
              </div>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <span className="block text-[10.5px] font-bold uppercase tracking-[.08em] text-[#5e7787]">
                  Atau masukkan kunci manual:
                </span>
                <code className="mt-1.5 block break-all rounded-lg border border-[#d6e6e9] bg-white px-2.5 py-2 font-mono text-xs font-bold tracking-wider text-[#0b2338]">
                  {step.manualKey}
                </code>
                <button
                  type="button"
                  onClick={() => void copyManualKey(step.manualKey)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#cbe2df] bg-white px-3 py-1 text-[11px] font-bold text-[#0b7a6b] hover:bg-[#eef9f5]"
                >
                  {copiedKey ? '✓ Kunci disalin' : 'Salin kunci manual'}
                </button>
              </div>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="admin-2fa-code" className="block text-xs font-extrabold text-[#0b2338]">
            Kode 2FA Authenticator (6 digit) *
          </label>
          <p className="mt-0.5 text-[11px] text-[#5f7888]">
            {isEnroll
              ? 'Setelah memindai QR, masukkan 6 digit kode yang muncul di aplikasi Authenticator.'
              : 'Buka aplikasi Authenticator di perangkat Anda dan masukkan 6 digit kode terbaru.'}
          </p>
          <input
            id="admin-2fa-code"
            name="totp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="mt-2 h-12 w-full rounded-xl border border-[#c7dde2] bg-white px-4 text-center font-mono text-xl font-black tracking-[0.42em] text-[#0b2338] outline-none transition focus:border-[#0d8877] focus:ring-2 focus:ring-[#0d8877]/20"
          />
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || code.replace(/\D/g, '').length !== 6}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#087365] to-[#0e8c7a] px-5 text-sm font-extrabold text-white shadow-[0_10px_22px_rgba(9,115,101,0.22)] transition hover:brightness-105 disabled:opacity-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
            <polyline points="9 12 11 14 15 10" />
          </svg>
          <span>{busy ? 'Memverifikasi…' : isEnroll ? 'Aktifkan 2FA & Masuk' : 'Verifikasi & Masuk'}</span>
          <span aria-hidden="true">→</span>
        </button>
      </form>
    );
  }

  return (
    <div className="mt-6">
      {localEnabled && <form data-auth-mode="local-totp" onSubmit={submitCredentials} className="space-y-3.5">
        <div>
          <label htmlFor="admin-email" className="block text-xs font-extrabold text-[#0b2338]">
            Email Administrator *
          </label>
          <input
            id="admin-email"
            name="email"
            type="email"
            autoComplete="username"
            required
            placeholder="admin@rtiinstitute.id"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#cddfe4] bg-white px-3.5 text-sm font-medium text-[#0b2338] outline-none transition placeholder:text-[#90a5b2] focus:border-[#0d8877] focus:ring-2 focus:ring-[#0d8877]/20"
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="block text-xs font-extrabold text-[#0b2338]">
            Kata Sandi *
          </label>
          <input
            id="admin-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="Masukkan kata sandi administrator"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="mt-1.5 h-11 w-full rounded-xl border border-[#cddfe4] bg-white px-3.5 text-sm font-medium text-[#0b2338] outline-none transition placeholder:text-[#90a5b2] focus:border-[#0d8877] focus:ring-2 focus:ring-[#0d8877]/20"
          />
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#087365] to-[#0e8c7a] px-5 text-sm font-extrabold text-white shadow-[0_10px_22px_rgba(9,115,101,0.22)] transition hover:brightness-105 disabled:opacity-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
            <polyline points="9 12 11 14 15 10" />
          </svg>
          <span>{busy ? 'Memeriksa kredensial…' : 'Lanjutkan ke Verifikasi 2FA'}</span>
          <span aria-hidden="true">→</span>
        </button>
      </form>}
      {!localEnabled && !oidcConfigured && <p role="alert">Metode login administrator belum dikonfigurasi.</p>}

      {oidcConfigured && (
        <>
          {localEnabled && <div className="my-4 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[.12em] text-[#839aa8]">
            <span className="h-px flex-1 bg-[#e1ecef]" />
            <span>atau</span>
            <span className="h-px flex-1 bg-[#e1ecef]" />
          </div>}
          <a
            href="/api/auth/staff/start?role=admin"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#cde2df] bg-[#f4fbf9] px-4 text-xs font-extrabold text-[#0a6e61] no-underline transition hover:bg-[#e7f7f2]"
          >
            <span>Masuk dengan SSO + MFA</span>
            <span aria-hidden="true">→</span>
          </a>
        </>
      )}
    </div>
  );
}
