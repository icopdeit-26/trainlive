'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EnterpriseShell, KpiCard, LoadingState } from '@/components/EnterpriseShell';

type Tenant = {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  brand: { primaryColor?: string; tagline?: string };
  programCount: number;
  classCount: number;
  liveClassCount: number;
};

export default function TenantManagement() {
  const id = useParams<{ classId: string }>().classId;
  const { has } = useEnterprisePermissions(id);
  const endpoint = '/api/class/' + encodeURIComponent(id) + '/tenant';
  const [data, setData] = useState<Tenant | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#137F74');
  const [tagline, setTagline] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);

  function populate(d: Tenant) {
    setData(d);
    setName(d.name);
    setColor(d.brand?.primaryColor || '#137F74');
    setTagline(d.brand?.tagline || '');
  }

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch(endpoint, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses Tenant Management ditolak.' : 'Profil tidak dapat dimuat.');
        return r.json();
      })
      .then(d => {
        if (active) populate(d);
      })
      .catch(e => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [endpoint, revision]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!has('tenant.profile.update') || !data || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, primaryColor: color, tagline })
      });
      if (!r.ok) throw Error('Profil gagal disimpan atau akses ditolak.');
      populate(await r.json());
      setNotice('Profil institusi berhasil disimpan.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EnterpriseShell
      classId={id}
      eyebrow="M02 / Tenant Management"
      title="Profil Institusi & Branding Tenant"
      subtitle="Kelola profil, identitas visual, dan pemantauan penggunaan tenant yang terhubung dengan kelas sumber Anda."
      backHref={`/host/${encodeURIComponent(id)}/admin`}
      backLabel="Kembali ke administrator"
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
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat profil institusi..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Total Program" value={data.programCount} />
            <KpiCard label="Total Kelas" value={data.classCount} tone="teal" />
            <KpiCard label="Kelas Live Aktif" value={data.liveClassCount} tone={data.liveClassCount > 0 ? 'teal' : 'neutral'} />
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <form onSubmit={save} className="workspace-card space-y-4 p-5">
              <h2 className="text-lg font-extrabold">Pengaturan Profil Tenant</h2>
              <label className="block text-sm font-semibold">
                Nama institusi
                <input
                  required
                  minLength={2}
                  maxLength={160}
                  value={name}
                  onChange={e => { setName(e.target.value); setNotice(''); }}
                  className="field-input mt-1"
                />
              </label>
              <label className="block text-sm font-semibold">
                Slug (identitas tetap)
                <input readOnly value={data.slug} className="field-input mt-1 bg-slate-100 font-mono text-sm" />
              </label>
              <label className="block text-sm font-semibold">
                Warna utama institusi
                <input
                  required
                  type="color"
                  value={color}
                  onChange={e => { setColor(e.target.value); setNotice(''); }}
                  className="mt-1 block h-12 w-full rounded-xl border border-[#cadce1] p-1"
                />
              </label>
              <label className="block text-sm font-semibold">
                Tagline
                <textarea
                  maxLength={240}
                  value={tagline}
                  onChange={e => { setTagline(e.target.value); setNotice(''); }}
                  className="field-input field-area mt-1"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={busy || !has('tenant.profile.update')}
                  type="submit"
                  className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white"
                >
                  Simpan Profil
                </button>
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => { populate(data); setNotice(''); }}
                  className="rounded-xl border border-[#cadce1] bg-white px-4 py-2.5 text-sm font-bold"
                >
                  Reset
                </button>
              </div>
            </form>

            <section className="workspace-card space-y-4 p-5">
              <h2 className="text-lg font-extrabold">Pratinjau Branding Tenant</h2>
              <div className="rounded-2xl border border-[#dce9ec] bg-[#fafdfd] p-6">
                <div className="mb-4 h-3 rounded-full" style={{ backgroundColor: color }} />
                <h3 className="text-xl font-black text-[#0c253b]">{name || 'Nama Institusi'}</h3>
                <p className="mt-1 text-sm text-slate-600">{tagline || 'Tagline institusi pelatihan'}</p>
                <p className="mt-4 font-mono text-xs text-slate-500">Tenant slug: {data.slug}</p>
              </div>
              <p className="text-xs text-slate-600">
                Konfigurasi warna dan tagline tersimpan sebagai profil tenant. Isolasi data antar-tenant ditegakkan pada tingkat basis data (PostgreSQL RLS).
              </p>
            </section>
          </div>
        </>
      )}
    </EnterpriseShell>
  );
}
