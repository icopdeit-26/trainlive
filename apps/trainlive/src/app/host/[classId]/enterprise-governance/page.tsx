'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Governance = {
  classId: string;
  from: string;
  to: string;
  organization: string;
  totals: {
    auditEvents: number;
    roleAssignments: number;
    staffWithClassAccess: number;
    superAdminsWithClassAccess: number;
    rolesWithoutClassAssignment: number;
  };
  actionCounts: { action: string; events: number }[];
  recentEvents: { id: number; class_id: string; actor_role: string; action: string; at: string }[];
  accessReview: { id: string; display_name: string; is_super_admin: boolean; assigned_classes: number }[];
  roleAssignments: {
    staff_id: string;
    role_code: string;
    granted_at: string;
    permission_count: number;
    has_class_assignment: boolean;
  }[];
};

const day = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const time = (s: string) => new Date(s).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });

export default function Governance() {
  const { classId } = useParams<{ classId: string }>();
  const [from, setFrom] = useState(() => day(new Date(Date.now() - 29 * 86400000)));
  const [to, setTo] = useState(() => day(new Date()));
  const [data, setData] = useState<Governance | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setError('');
    if (!from || !to || to < from || (Date.parse(to) - Date.parse(from)) / 86400000 > 92) {
      setError('Pilih periode valid maksimal selisih 92 hari.');
      return;
    }
    fetch('/api/class/' + encodeURIComponent(classId) + '/enterprise-governance?' + new URLSearchParams({ from, to }), {
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses governance ditolak.' : 'Data governance gagal dimuat.');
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
  }, [classId, from, to, revision]);

  const m = data?.classId === classId && data.from === from && data.to === to ? data : null;

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M19 / Governance, Risk & Compliance"
      title="Governance Control Center"
      subtitle="Audit metadata, tinjauan hak akses (access review), dan pemantauan penugasan role tingkat tenant."
      actions={
        <button
          type="button"
          onClick={() => setRevision(v => v + 1)}
          className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
        >
          Refresh
        </button>
      }
    >
      <section className="workspace-card grid gap-3 p-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Dari (WIB)
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="field-input mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Sampai (WIB)
          <input type="date" value={to} onChange={e => setTo(e.target.value)} className="field-input mt-1" />
        </label>
      </section>

      <AlertBanner kind="error" message={error} />
      {!m && !error && <LoadingState label="Memuat data governance & audit..." />}

      {m && (
        <>
          <h2 className="text-xl font-extrabold text-[#0c253b]">{m.organization}</h2>
          <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <KpiCard label="Audit Events" value={m.totals.auditEvents} tone="teal" />
            <KpiCard label="Role Assignments" value={m.totals.roleAssignments} />
            <KpiCard label="Staff Berakses Kelas" value={m.totals.staffWithClassAccess} />
            <KpiCard label="Super Admin Kelas" value={m.totals.superAdminsWithClassAccess} tone="amber" />
            <KpiCard label="Role Tanpa Kelas" value={m.totals.rolesWithoutClassAssignment} tone={m.totals.rolesWithoutClassAssignment > 0 ? 'amber' : 'neutral'} />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Distribusi Aktivitas Audit</h2>
            {m.actionCounts.map(a => (
              <div key={a.action}>
                <div className="flex justify-between text-xs font-bold">
                  <span className="font-mono">{a.action}</span>
                  <span className="tabular-nums">{a.events}</span>
                </div>
                <progress className="mt-1 w-full" max={Math.max(1, m.totals.auditEvents)} value={a.events} />
              </div>
            ))}
            <h3 className="pt-2 text-base font-extrabold">200 Aktivitas Terakhir pada Periode</h3>
            {!m.recentEvents.length ? (
              <EmptyState title="Belum ada aktivitas audit pada periode ini" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-xs">
                  <thead>
                    <tr>
                      <th>Waktu (WIB)</th>
                      <th>Role Aktor</th>
                      <th>Aktivitas</th>
                      <th>Kelas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.recentEvents.map(e => (
                      <tr key={e.id}>
                        <td>{time(e.at)}</td>
                        <td className="font-semibold">{e.actor_role}</td>
                        <td className="font-mono font-bold">{e.action}</td>
                        <td className="font-mono">{e.class_id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-600">Payload sensitif dan identitas mentah aktor audit tidak ditampilkan untuk menjaga minimisasi data.</p>
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Access Review Snapshot</h2>
            <label className="block text-sm font-semibold">
              Cari staff
              <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
            </label>
            <div className="overflow-x-auto">
              <table className="workspace-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Super Admin</th>
                    <th>Jumlah Kelas</th>
                  </tr>
                </thead>
                <tbody>
                  {m.accessReview
                    .filter(s => s.display_name.toLowerCase().includes(search.toLowerCase()))
                    .map(s => (
                      <tr key={s.id}>
                        <td className="font-semibold">{s.display_name}</td>
                        <td><StatusBadge status={s.is_super_admin ? 'pending' : 'closed'} label={s.is_super_admin ? 'Ya' : 'Tidak'} /></td>
                        <td className="tabular-nums">{s.assigned_classes}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <h3 className="pt-2 text-base font-extrabold">Tenant Role Assignments</h3>
            <div className="overflow-x-auto">
              <table className="workspace-table w-full text-left text-sm">
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Role</th>
                    <th>Permissions</th>
                    <th>Penugasan Kelas</th>
                  </tr>
                </thead>
                <tbody>
                  {m.roleAssignments.map(r => (
                    <tr key={r.staff_id + r.role_code}>
                      <td className="font-semibold">{m.accessReview.find(s => s.id === r.staff_id)?.display_name || r.staff_id}</td>
                      <td className="font-mono text-xs font-bold">{r.role_code}</td>
                      <td className="tabular-nums">{r.permission_count}</td>
                      <td>
                        <StatusBadge
                          status={r.has_class_assignment ? 'active' : 'pending'}
                          label={r.has_class_assignment ? 'Ada' : 'Perlu ditinjau'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-600">
              Inventaris akses adalah kondisi saat ini, bukan historis. Workspace bersifat read-only; review formal dan remediasi dicatat terpisah.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
