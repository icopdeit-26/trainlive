'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Matrix = {
  permissions: string[];
  roles: { code: string; scope: string; permissions: string[] }[];
  effective: string[];
};

export default function PermissionMatrix() {
  const { classId } = useParams<{ classId: string }>();
  const [data, setData] = useState<Matrix | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch('/api/class/' + encodeURIComponent(classId) + '/permission-matrix', { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Anda tidak memiliki izin membaca matriks.' : 'Matriks tidak dapat dimuat.');
        return r.json();
      })
      .then(d => {
        if (active) setData(d);
      })
      .catch(e => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [classId, revision]);

  const roles = data?.roles.filter(r => [r.code, r.scope].join(' ').includes(search.trim().toLowerCase())) || [];

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M05 / Access Governance"
      title="Permission Matrix (Database-Enforced)"
      subtitle="Katalog grant aktual langsung dari PostgreSQL (`enterprise_role_permission`). Read-only."
      actions={
        <button
          type="button"
          onClick={() => setRevision(x => x + 1)}
          className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
        >
          Refresh
        </button>
      }
    >
      <AlertBanner kind="error" message={error} />
      {!data && !error && <LoadingState label="Memuat permission matrix..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Role Catalog" value={data.roles.length} />
            <KpiCard label="Permission Catalog" value={data.permissions.length} tone="teal" />
            <KpiCard label="Hak Akses Efektif Anda" value={data.effective.length} tone="teal" />
          </section>

          <section className="workspace-card p-5">
            <h2 className="text-lg font-extrabold">Hak Akses Efektif Sesi Ini</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {data.effective.length === 0 ? (
                <p className="text-sm text-slate-600">Tidak ada permission enterprise.</p>
              ) : (
                data.effective.map(p => <StatusBadge key={p} status="active" label={p} />)
              )}
            </div>
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Matriks Role dan Permission</h2>
            <p className="text-xs text-slate-600">
              Grant katalog bukan bukti bahwa role telah ditugaskan kepada pengguna. Akses aktual selalu diverifikasi pada sesi, penugasan kelas, dan isolasi tenant.
            </p>
            <label className="block text-sm font-semibold">
              Cari role atau scope
              <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
            </label>
            <div className="overflow-x-auto">
              <table className="workspace-table w-full text-left text-xs">
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Scope</th>
                    {data.permissions.map(p => (
                      <th key={p} className="min-w-28">{p}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {roles.map(r => (
                    <tr key={r.code}>
                      <th className="font-mono font-bold text-[#0c253b]">{r.code}</th>
                      <td>{r.scope}</td>
                      {data.permissions.map(p => (
                        <td key={p} className="text-center">
                          {r.permissions.includes(p) ? <StatusBadge status="approved" label="Grant" /> : '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
