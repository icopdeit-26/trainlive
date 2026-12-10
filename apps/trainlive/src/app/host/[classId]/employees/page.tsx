'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';
import { buildCsvDocument } from '@/lib/csv';
import { parseEmployeeImportCsv, type EmployeeCsvRow } from '@/lib/csv-import';

type Employee = { id: string; code: string; name: string; unitId: string | null; position: string; level: string; active: boolean };
type Unit = { id: string; name: string; code: string; active: boolean };
type Data = { organization: string; employees: Employee[]; units: Unit[] };
type Draft = Omit<Employee, 'id'> & { id: string | null };
const empty = (): Draft => ({ id: null, code: '', name: '', unitId: null, position: '', level: '', active: true });

export default function UserManagement() {
  const id = useParams<{ classId: string }>().classId;
  const { has } = useEnterprisePermissions(id);
  const endpoint = '/api/class/' + encodeURIComponent(id) + '/employees';
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [search, setSearch] = useState('');
  const [unit, setUnit] = useState('all');
  const [status, setStatus] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [csvText, setCsvText] = useState('');
  const [preview, setPreview] = useState<EmployeeCsvRow[]>([]);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch(endpoint, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses direktori pegawai ditolak.' : 'Direktori tidak dapat dimuat.');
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

  const employees = data?.employees || [];
  const units = data?.units || [];
  const unitName = (uid: string | null) => units.find(u => u.id === uid)?.name || 'Belum ditetapkan';
  const visible = employees.filter(
    e =>
      (unit === 'all' || (unit === 'none' ? !e.unitId : e.unitId === unit)) &&
      (status === 'all' || e.active === (status === 'active')) &&
      [e.name, e.code, e.position, e.level, unitName(e.unitId)].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );

  function patch(p: Partial<Draft>) {
    setDraft(d => ({ ...d, ...p }));
    setNotice('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!(has(draft.id ? 'employee.update' : 'employee.create') && (draft.active || has('employee.deactivate')))) return;
    if (busy || !data) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const r = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft)
      });
      if (!r.ok) {
        throw Error(
          r.status === 409
            ? 'Kode pegawai sudah digunakan.'
            : r.status === 422
              ? 'Unit kerja atau data tidak valid.'
              : 'Penyimpanan gagal atau akses ditolak.'
        );
      }
      setDraft(empty());
      setNotice('Profil pegawai berhasil disimpan.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const csv = buildCsvDocument(
      ['code', 'name', 'unit_code', 'unit_name', 'position', 'level', 'status'],
      employees.map(e => {
        const u = units.find(x => x.id === e.unitId);
        return [e.code, e.name, u?.code || '', u?.name || '', e.position, e.level, e.active ? 'active' : 'inactive'];
      })
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trainlive-employee-directory.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function previewCsv() {
    setError('');
    setNotice('');
    try {
      setPreview(parseEmployeeImportCsv(csvText));
    } catch (e) {
      setPreview([]);
      setError(e instanceof Error ? e.message : 'CSV pegawai tidak valid.');
    }
  }

  async function runBulkImport() {
    if (!has('employee.create') || busy || !preview.length) return;
    const validRows = preview.filter(r => !r.error);
    if (!validRows.length) return;
    setBusy(true);
    setError('');
    setNotice('');
    let ok = 0;
    let failed = 0;
    const unitByCode = new Map(units.filter(u => u.active).map(u => [u.code, u.id]));
    try {
      for (const row of validRows) {
        const unitId = row.unitCode ? unitByCode.get(row.unitCode) ?? null : null;
        const r = await fetch(endpoint, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: null,
            code: row.code,
            name: row.name,
            unitId,
            position: row.position,
            level: row.level,
            active: true
          })
        });
        if (r.ok) ok++;
        else failed++;
      }
      setNotice(`Impor pegawai selesai: ${ok} berhasil, ${failed} dilewati/gagal (kode duplikat atau tidak valid).`);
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
      eyebrow="M04 / User & Employee Management"
      title="Direktori Pegawai Institusi"
      subtitle={`${data?.organization || 'Kelola profil pegawai dan unit kerja'} — terpisah secara domain dari akun autentikasi aplikasi.`}
      backHref={`/host/${encodeURIComponent(id)}/admin`}
      backLabel="Kembali ke administrator"
      actions={
        data && (
          <button type="button" onClick={exportCsv} className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white shadow">
            Export CSV Pegawai
          </button>
        )
      }
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat direktori pegawai..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Total Pegawai" value={employees.length} />
            <KpiCard label="Aktif" value={employees.filter(e => e.active).length} tone="teal" />
            <KpiCard label="Nonaktif" value={employees.filter(e => !e.active).length} />
            <KpiCard label="Belum Dipetakan Unit" value={employees.filter(e => !e.unitId).length} tone="amber" />
          </section>

          <form onSubmit={save} className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">{draft.id ? 'Edit Profil Pegawai' : 'Tambah Pegawai'}</h2>
            <p className="text-xs text-slate-600">Status profil pegawai bukan status akun login; tidak memberikan atau mencabut akses autentikasi aplikasi.</p>
            <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Kode pegawai / NIP
                <input required pattern="[A-Z0-9][A-Z0-9_-]{1,39}" maxLength={40} readOnly={!!draft.id} value={draft.code} onChange={e => patch({ code: e.target.value.toUpperCase() })} className="field-input mt-1 font-mono" />
              </label>
              <label className="text-sm font-semibold">
                Nama pegawai
                <input required minLength={2} maxLength={160} value={draft.name} onChange={e => patch({ name: e.target.value })} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Unit kerja
                <select value={draft.unitId || ''} onChange={e => patch({ unitId: e.target.value || null })} className="field-input mt-1">
                  <option value="">Belum ditetapkan</option>
                  {units
                    .filter(u => u.active || u.id === draft.unitId || !draft.active)
                    .map(u => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name}
                        {u.active ? '' : ' (nonaktif)'}
                      </option>
                    ))}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Jabatan
                <input maxLength={160} value={draft.position} onChange={e => patch({ position: e.target.value })} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Job level
                <input maxLength={80} value={draft.level} onChange={e => patch({ level: e.target.value })} className="field-input mt-1" />
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={draft.active} onChange={e => patch({ active: e.target.checked })} />
                Profil aktif
              </label>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={busy || !(has(draft.id ? 'employee.update' : 'employee.create') && (draft.active || has('employee.deactivate')))}
                type="submit"
                className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white"
              >
                Simpan Pegawai
              </button>
              <button disabled={busy} type="button" onClick={() => setDraft(empty())} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2.5 text-sm font-bold">
                Batal / Reset
              </button>
            </div>
          </form>

          {has('employee.create') && (
            <section className="workspace-card space-y-3 p-5">
              <h2 className="text-lg font-extrabold">Bulk Import CSV Direktori Pegawai</h2>
              <p className="text-xs text-slate-600">
                Header wajib: <code>code,name,unit_code,position,level</code> (maks 500 baris / 256 KB; jangan masukkan NIK sensitif atau password).
              </p>
              <textarea
                rows={4}
                value={csvText}
                onChange={e => setCsvText(e.target.value)}
                placeholder={'code,name,unit_code,position,level\nEMP101,Rina Kusuma,CAB_PALU,Customer Service,Officer'}
                className="field-input field-area font-mono text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy || !csvText.trim()} onClick={previewCsv} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2 text-xs font-extrabold">
                  Validasi &amp; Pratinjau CSV
                </button>
                {preview.some(r => !r.error) && (
                  <button type="button" disabled={busy} onClick={() => void runBulkImport()} className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white">
                    Impor {preview.filter(r => !r.error).length} Pegawai Valid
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
                        <th>Kode Unit</th>
                        <th>Jabatan / Level</th>
                        <th>Validasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map(r => (
                        <tr key={r.line}>
                          <td>{r.line}</td>
                          <td className="font-mono font-bold">{r.code}</td>
                          <td>{r.name}</td>
                          <td className="font-mono">{r.unitCode || '—'}</td>
                          <td>{r.position || '—'} / {r.level || '—'}</td>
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
            <h2 className="text-lg font-extrabold">Daftar Pegawai</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold">
                Cari
                <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Unit kerja
                <select value={unit} onChange={e => setUnit(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  <option value="none">Belum ditetapkan</option>
                  {units.map(u => (
                    <option key={u.id} value={u.id}>{u.name}</option>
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
              <EmptyState title="Tidak ada pegawai sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Kode</th>
                      <th>Nama</th>
                      <th>Unit</th>
                      <th>Jabatan / Level</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(e => (
                      <tr key={e.id}>
                        <td className="font-mono font-bold">{e.code}</td>
                        <td className="font-semibold">{e.name}</td>
                        <td>{unitName(e.unitId)}</td>
                        <td>{e.position || '—'} / {e.level || '—'}</td>
                        <td><StatusBadge status={e.active ? 'active' : 'closed'} label={e.active ? 'Aktif' : 'Nonaktif'} /></td>
                        <td>
                          <button
                            type="button"
                            disabled={busy || !has('employee.update')}
                            onClick={() => { setDraft({ ...e }); setNotice(''); }}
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
