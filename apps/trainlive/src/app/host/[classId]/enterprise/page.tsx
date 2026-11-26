'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Data = {
  organization: string;
  programCount: number;
  classCount: number;
  roles: { code: string; scope: string }[];
  staff: { id: string; name: string; roles: string[] }[];
};

const label = (v: string) => v.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function EnterpriseWorkspace() {
  const id = useParams<{ classId: string }>().classId;
  const [data, setData] = useState<Data | null>(null);
  const [staff, setStaff] = useState('');
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const endpoint = '/api/class/' + encodeURIComponent(id) + '/enterprise';

  async function refresh() {
    const r = await fetch(endpoint, { cache: 'no-store' });
    if (!r.ok) throw Error(r.status === 403 ? 'Akses Super Admin diperlukan.' : 'Gagal memuat workspace.');
    setData(await r.json());
  }

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch(endpoint, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses Super Admin diperlukan.' : 'Gagal memuat workspace.');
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
  }, [endpoint]);

  async function change(staffId: string, code: string, action: 'assign' | 'revoke') {
    if (busy || !staffId || !code) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffId, role: code, action })
      });
      if (!r.ok) throw Error('Penugasan ditolak atau gagal disimpan.');
      await refresh();
      setNotice('Penugasan role enterprise diperbarui dan dicatat dalam audit trail.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Terjadi kesalahan.');
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void change(staff, role, 'assign');
  }

  return (
    <EnterpriseShell
      classId={id}
      eyebrow="M05 / Role & Access Management"
      title="Enterprise Workspace & Role Assignment"
      subtitle={data?.organization || 'Katalog role enterprise dan penugasan role tingkat tenant berbasis least-privilege.'}
      backHref={`/host/${encodeURIComponent(id)}/admin`}
      backLabel="Kembali ke administrator"
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat Enterprise Workspace..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Role Katalog" value={data.roles.length} tone="teal" />
            <KpiCard label="Program Tenant" value={data.programCount} />
            <KpiCard label="Kelas Tenant" value={data.classCount} />
          </section>

          <section className="workspace-card space-y-3 p-5">
            <h2 className="text-lg font-extrabold">Penugasan Role Tenant</h2>
            <p className="text-xs text-slate-600">Pilih staf non-super-admin yang telah ditugaskan pada kelas sumber.</p>
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold">
                Staf
                <select required value={staff} onChange={e => setStaff(e.target.value)} className="field-input mt-1">
                  <option value="">Pilih staf</option>
                  {data.staff.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Role Tenant
                <select required value={role} onChange={e => setRole(e.target.value)} className="field-input mt-1">
                  <option value="">Pilih role</option>
                  {data.roles
                    .filter(r => r.scope === 'tenant')
                    .map(r => (
                      <option key={r.code} value={r.code}>{label(r.code)}</option>
                    ))}
                </select>
              </label>
              <div className="flex items-end">
                <button disabled={busy || !staff || !role} className="w-full rounded-xl bg-[#0b796f] px-4 py-3 text-sm font-extrabold text-white" type="submit">
                  Simpan Penugasan
                </button>
              </div>
            </form>
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Daftar Staf &amp; Penugasan Role</h2>
            <label className="block text-sm font-semibold">
              Cari staf
              <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" placeholder="Nama staf..." />
            </label>
            {!data.staff.length ? (
              <EmptyState title="Belum ada staf yang memenuhi syarat" />
            ) : (
              <div className="divide-y divide-[#edf2f4]">
                {data.staff
                  .filter(s => s.name.toLowerCase().includes(search.toLowerCase()))
                  .map(s => (
                    <div key={s.id} className="py-3">
                      <h3 className="font-bold text-[#0c253b]">{s.name}</h3>
                      {s.roles.length === 0 && <p className="mt-1 text-xs text-slate-500">Belum ada penugasan role tenant</p>}
                      <div className="mt-2 flex flex-wrap gap-2">
                        {s.roles.map(r => (
                          <span key={r} className="inline-flex items-center gap-2 rounded-xl border border-[#cde2df] bg-[#f4fbf9] px-3 py-1.5 text-xs font-bold">
                            {label(r)}
                            <button
                              disabled={busy}
                              type="button"
                              className="min-h-0 font-extrabold text-rose-700 underline"
                              onClick={() => {
                                if (window.confirm('Cabut penugasan ' + label(r) + '?')) void change(s.id, r, 'revoke');
                              }}
                            >
                              Cabut
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="workspace-card p-5">
            <h2 className="text-lg font-extrabold">Katalog {data.roles.length} Role Enterprise</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {data.roles.map(r => (
                <div key={r.code} className="flex items-center justify-between rounded-xl border border-[#dce9ec] bg-[#fafdfd] p-3">
                  <span className="text-sm font-bold">{label(r.code)}</span>
                  <StatusBadge status="active" label={label(r.scope)} />
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
