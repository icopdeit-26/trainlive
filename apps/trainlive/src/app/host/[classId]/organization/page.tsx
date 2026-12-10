'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';
import { buildCsvDocument } from '@/lib/csv';
import { parseOrgUnitImportCsv, type OrgUnitCsvRow } from '@/lib/csv-import';

const kinds = ['division', 'department', 'region', 'branch', 'business_unit', 'team'] as const;
type Kind = (typeof kinds)[number];
const labels: Record<Kind, string> = {
  division: 'Divisi',
  department: 'Departemen',
  region: 'Wilayah',
  branch: 'Cabang',
  business_unit: 'Unit bisnis',
  team: 'Tim'
};
type Unit = { id: string; parentId: string | null; code: string; name: string; kind: Kind; active: boolean };
type Data = { organization: string; units: Unit[] };
type Draft = Omit<Unit, 'id'> & { id: string | null };
const empty = (): Draft => ({ id: null, parentId: null, code: '', name: '', kind: 'division', active: true });

export default function OrganizationManagement() {
  const id = useParams<{ classId: string }>().classId;
  const { has } = useEnterprisePermissions(id);
  const endpoint = '/api/class/' + encodeURIComponent(id) + '/organization';
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<OrgUnitCsvRow[]>([]);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch(endpoint, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses Organization Management ditolak.' : 'Gagal memuat struktur organisasi.');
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
  }, [endpoint, revision]);

  const units = data?.units || [];

  function path(u: Unit) {
    const names = [u.name];
    const seen = new Set([u.id]);
    let parent = u.parentId;
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      const p = units.find(x => x.id === parent);
      if (!p) break;
      names.unshift(p.name);
      parent = p.parentId;
    }
    return names.join(' / ');
  }

  function descendant(u: Unit) {
    let parent: string | null = u.id;
    const seen = new Set<string>();
    while (parent && !seen.has(parent)) {
      if (parent === draft.id) return true;
      seen.add(parent);
      parent = units.find(x => x.id === parent)?.parentId || null;
    }
    return false;
  }

  const visible = units.filter(
    u =>
      (filter === 'all' || u.kind === filter) &&
      (status === 'all' || u.active === (status === 'active')) &&
      [u.name, u.code, path(u)].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );

  function patch(p: Partial<Draft>) {
    setDraft(d => ({ ...d, ...p }));
    setNotice('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!(has(draft.id ? 'organization.unit.update' : 'organization.unit.create') && (draft.active || has('organization.unit.deactivate')))) return;
    if (busy || !data) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft)
      });
      if (!r.ok) {
        throw Error(
          r.status === 409
            ? 'Kode unit sudah digunakan.'
            : r.status === 422
              ? 'Hierarki atau status unit tidak valid.'
              : 'Penyimpanan gagal atau akses ditolak.'
        );
      }
      setDraft(empty());
      setNotice('Unit organisasi berhasil disimpan.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kesalahan penyimpanan');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const csv = buildCsvDocument(
      ['code', 'name', 'kind', 'parent_code', 'status', 'hierarchy'],
      units.map(u => [
        u.code,
        u.name,
        u.kind,
        units.find(p => p.id === u.parentId)?.code || '',
        u.active ? 'active' : 'inactive',
        path(u)
      ])
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trainlive-organization-units.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function previewCsv() {
    setError('');
    setNotice('');
    try {
      setPreview(parseOrgUnitImportCsv(csvText));
    } catch (e) {
      setPreview([]);
      setError(e instanceof Error ? e.message : 'CSV tidak valid.');
    }
  }

  async function runBulkImport() {
    if (!has('organization.unit.create') || busy || !preview.length) return;
    const validRows = preview.filter(r => !r.error);
    if (!validRows.length) return;
    setBusy(true);
    setError('');
    setNotice('');
    let ok = 0;
    let failed = 0;
    const codeToId = new Map(units.map(u => [u.code, u.id]));
    try {
      for (const row of validRows) {
        const parentId = row.parentCode ? codeToId.get(row.parentCode) ?? null : null;
        const r = await fetch(endpoint, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: null, code: row.code, name: row.name, kind: row.kind, parentId, active: true })
        });
        if (r.ok) {
          ok++;
          const res = await fetch(endpoint, { cache: 'no-store' });
          if (res.ok) {
            const refreshed = (await res.json()) as Data;
            refreshed.units.forEach(u => codeToId.set(u.code, u.id));
          }
        } else {
          failed++;
        }
      }
      setNotice(`Impor unit selesai: ${ok} berhasil, ${failed} dilewati/gagal (duplikat atau hierarki tidak valid).`);
      setPreview([]);
      setCsvText('');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impor gagal.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EnterpriseShell
      classId={id}
      eyebrow="M03 / Organization Management"
      title="Struktur & Hierarki Organisasi"
      subtitle={data?.organization || 'Kelola hierarki direktorat, divisi, departemen, wilayah, dan cabang institusi.'}
      backHref={`/host/${encodeURIComponent(id)}/admin`}
      backLabel="Kembali ke administrator"
      actions={
        data && (
          <button
            type="button"
            onClick={exportCsv}
            className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white shadow"
          >
            Export CSV Unit
          </button>
        )
      }
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat struktur organisasi..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Total Unit" value={units.length} />
            <KpiCard label="Unit Aktif" value={units.filter(u => u.active).length} tone="teal" />
            <KpiCard label="Divisi" value={units.filter(u => u.kind === 'division').length} />
            <KpiCard label="Cabang" value={units.filter(u => u.kind === 'branch').length} />
          </section>

          <form onSubmit={save} className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">{draft.id ? 'Edit Unit Organisasi' : 'Tambah Unit Organisasi'}</h2>
            <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Kode unit
                <input required pattern="[A-Z][A-Z0-9_-]{1,31}" maxLength={32} readOnly={!!draft.id} value={draft.code} onChange={e => patch({ code: e.target.value.toUpperCase() })} className="field-input mt-1 font-mono" />
              </label>
              <label className="text-sm font-semibold">
                Nama unit
                <input required minLength={2} maxLength={160} value={draft.name} onChange={e => patch({ name: e.target.value })} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Jenis unit
                <select value={draft.kind} onChange={e => patch({ kind: e.target.value as Kind })} className="field-input mt-1">
                  {kinds.map(k => (
                    <option key={k} value={k}>{labels[k]}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Unit induk
                <select value={draft.parentId || ''} onChange={e => patch({ parentId: e.target.value || null })} className="field-input mt-1">
                  <option value="">Tanpa induk</option>
                  {units
                    .filter(u => !descendant(u) && (u.active || u.id === draft.parentId))
                    .map(u => (
                      <option key={u.id} value={u.id}>{path(u)}</option>
                    ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={draft.active} onChange={e => patch({ active: e.target.checked })} />
                Unit aktif
              </label>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={busy || !(has(draft.id ? 'organization.unit.update' : 'organization.unit.create') && (draft.active || has('organization.unit.deactivate')))}
                type="submit"
                className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white"
              >
                Simpan Unit
              </button>
              <button disabled={busy} type="button" onClick={() => setDraft(empty())} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2.5 text-sm font-bold">
                Batal / Reset
              </button>
            </div>
          </form>

          {has('organization.unit.create') && (
            <section className="workspace-card space-y-3 p-5">
              <h2 className="text-lg font-extrabold">Bulk Import CSV Struktur Organisasi</h2>
              <p className="text-xs text-slate-600">
                Header wajib: <code>code,name,kind,parent_code</code> (maks 500 baris; urutkan unit induk di baris atas sebelum sub-unit).
              </p>
              <textarea
                rows={4}
                value={csvText}
                onChange={e => setCsvText(e.target.value)}
                placeholder={'code,name,kind,parent_code\nDIV_OPS,Divisi Operasional,division,\nCAB_PALU,Cabang Utama Palu,branch,DIV_OPS'}
                className="field-input field-area font-mono text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy || !csvText.trim()} onClick={previewCsv} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2 text-xs font-extrabold">
                  Validasi &amp; Pratinjau CSV
                </button>
                {preview.some(r => !r.error) && (
                  <button type="button" disabled={busy} onClick={() => void runBulkImport()} className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white">
                    Impor {preview.filter(r => !r.error).length} Baris Valid
                  </button>
                )}
              </div>
              {preview.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="workspace-table w-full text-left text-xs">
                    <thead>
                      <tr>
                        <th>Baris</th>
                        <th>Kode</th>
                        <th>Nama</th>
                        <th>Jenis</th>
                        <th>Induk</th>
                        <th>Status Validasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map(r => (
                        <tr key={r.line}>
                          <td>{r.line}</td>
                          <td className="font-mono font-bold">{r.code}</td>
                          <td>{r.name}</td>
                          <td>{r.kind}</td>
                          <td className="font-mono">{r.parentCode || '—'}</td>
                          <td>{r.error ? <span className="font-bold text-rose-700">{r.error}</span> : <StatusBadge status="verified" label="Valid" />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Direktori &amp; Hierarki Unit</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold">
                Cari unit
                <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Jenis
                <select value={filter} onChange={e => setFilter(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  {kinds.map(k => (
                    <option key={k} value={k}>{labels[k]}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Status
                <select value={status} onChange={e => setStatus(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </label>
            </div>
            {!visible.length ? (
              <EmptyState title="Tidak ada unit sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Kode</th>
                      <th>Hierarki</th>
                      <th>Jenis</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(u => (
                      <tr key={u.id}>
                        <td className="font-mono font-bold">{u.code}</td>
                        <td>{path(u)}</td>
                        <td>{labels[u.kind]}</td>
                        <td><StatusBadge status={u.active ? 'active' : 'closed'} label={u.active ? 'Aktif' : 'Nonaktif'} /></td>
                        <td>
                          <button
                            type="button"
                            disabled={busy || !has('organization.unit.update')}
                            onClick={() => { setDraft({ ...u }); setNotice(''); }}
                            className="text-xs font-extrabold text-teal-800 underline"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
