'use client';

import { type ReactNode } from 'react';
import { BrandLogoMark } from './BrandLogo';
import { EnterpriseNavigation } from './enterprise-permissions';

type EnterpriseShellProps = {
  classId: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  backHref?: string;
  backLabel?: string;
  showEnterpriseNav?: boolean;
  actions?: ReactNode;
  children: ReactNode;
};

export function EnterpriseShell({
  classId,
  eyebrow,
  title,
  subtitle,
  backHref,
  backLabel = 'Kembali ke konsol staff',
  showEnterpriseNav = true,
  actions,
  children
}: EnterpriseShellProps) {
  const resolvedBack = backHref ?? `/host/${encodeURIComponent(classId)}`;
  return (
    <div className="trainlive-workspace min-h-screen pb-14">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#081f31] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Langsung ke konten utama
      </a>

      <header className="workspace-nav text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <a href={resolvedBack} className="inline-flex items-center gap-2.5 text-white no-underline">
              <BrandLogoMark size="sm" />
              <span className="text-lg font-extrabold tracking-[-.04em]">
                Train<span className="text-[#5eead4]">Live</span>
              </span>
            </a>
            <span className="hidden border-l border-white/20 pl-3 text-xs font-semibold text-[#b9d0de] sm:inline">
              Enterprise Workspace
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-[11px] font-semibold text-[#d1f3ed] md:inline">
              Scope: {classId.slice(0, 8)}
            </span>
            <a
              href={resolvedBack}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#e6fbf6] no-underline transition hover:bg-white/20"
            >
              <span aria-hidden="true">←</span>
              <span>{backLabel}</span>
            </a>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl space-y-6 px-5 pt-6 sm:px-8">
        <section className="report-hero rounded-2xl p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-3xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#8ef5e3]">{eyebrow}</p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{title}</h1>
              <p className="mt-2 text-sm leading-relaxed text-[#cde7e8]">{subtitle}</p>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        </section>

        {showEnterpriseNav && <EnterpriseNavigation classId={classId} />}

        {children}
      </main>
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  tone = 'neutral'
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'neutral' | 'teal' | 'amber' | 'rose';
}) {
  const toneStyles: Record<string, string> = {
    neutral: 'border-[#dce9ec] bg-white text-[#0c253b]',
    teal: 'border-[#b9e2da] bg-[#f2fbf9] text-[#085c51]',
    amber: 'border-[#f3dca8] bg-[#fffbeb] text-[#855209]',
    rose: 'border-[#f3c6c6] bg-[#fff5f5] text-[#9b1c1c]'
  };
  return (
    <article className={`rounded-2xl border p-4 shadow-sm ${toneStyles[tone]}`}>
      <p className="text-xs font-bold uppercase tracking-wider text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-black tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-600">{hint}</p>}
    </article>
  );
}

export function StatusBadge({
  status,
  label
}: {
  status: 'active' | 'approved' | 'published' | 'issued' | 'completed' | 'verified' | 'pending' | 'draft' | 'received' | 'investigating' | 'contained' | 'notified' | 'rejected' | 'revoked' | 'overdue' | 'critical' | 'high' | 'superseded' | 'released' | 'closed' | string;
  label?: string;
}) {
  const positive = new Set(['active', 'approved', 'published', 'issued', 'completed', 'verified', 'contained', 'notified']);
  const warning = new Set(['pending', 'draft', 'received', 'investigating', 'medium']);
  const danger = new Set(['rejected', 'revoked', 'overdue', 'critical', 'high']);
  const cls = positive.has(status)
    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
    : warning.has(status)
      ? 'border-amber-200 bg-amber-50 text-amber-900'
      : danger.has(status)
        ? 'border-rose-200 bg-rose-50 text-rose-900'
        : 'border-slate-200 bg-slate-100 text-slate-800';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${cls}`}>
      {label ?? status}
    </span>
  );
}

export function AlertBanner({ kind, message }: { kind: 'error' | 'success' | 'info'; message: string }) {
  if (!message) return null;
  const styles =
    kind === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-900'
      : kind === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
        : 'border-teal-200 bg-teal-50 text-teal-950';
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${styles}`}>
      {message}
    </div>
  );
}

export function LoadingState({ label = 'Memuat data aktual...' }: { label?: string }) {
  return (
    <div role="status" className="rounded-2xl border border-[#dce9ec] bg-white p-8 text-center text-sm font-semibold text-slate-600">
      {label}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#c7dfe0] bg-[#f8fbfb] p-8 text-center">
      <p className="text-sm font-bold text-[#113247]">{title}</p>
      {description && <p className="mt-1 text-xs text-slate-600">{description}</p>}
    </div>
  );
}
