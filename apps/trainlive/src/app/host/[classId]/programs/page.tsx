'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Program = { id: string; code: string; title: string; description: string; publishedVersions: number; classCount: number };
type Data = { organization: string; programs: Program[] };
type Draft = { id: string | null; code: string; title: string; description: string };
const empty = (): Draft => ({ id: null, code: '', title: '', description: '' });

export default function ProgramManagement() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/programs';
  const { has } = useEnterprisePermissions(classId);
  const [data, setData] = useState<Data | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch(endpoint, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Anda tidak memiliki izin membaca program.' : 'Program tidak dapat dimuat.');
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

  const programs = data?.programs || [];
  const visible = programs.filter(
    p =>
      (filter === 'all' || (filter === 'published' ? p.publishedVersions > 0 : p.publishedVersions === 0)) &&
      [p.code, p.title, p.description].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );
  const canSave = has(draft.id ? 'program.update' : 'program.create');

  function patch(p: Partial<Draft>) {
    setDraft(d => ({ ...d, ...p }));
    setNotice('');
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!canSave || busy || !data) return;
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
            ? 'Kode program sudah digunakan.'
            : r.status === 403
              ? 'Akses perubahan ditolak.'
              : 'Data program tidak dapat disimpan.'
        );
      }
      setDraft(empty());
      setNotice('Program pelatihan berhasil tersimpan.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M06 / Training Program Management"
      title="Katalog Program Pelatihan"
      subtitle={data?.organization || 'Desain katalog, kurikulum, dan kesiapan publikasi program pelatihan institusi.'}
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat katalog program..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <KpiCard label="Total Program" value={programs.length} />
            <KpiCard label="Materi Published" value={programs.filter(p => p.publishedVersions > 0).length} tone="teal" />
            <KpiCard label="Belum Published" value={programs.filter(p => p.publishedVersions === 0).length} tone="amber" />
            <KpiCard label="Total Kelas" value={programs.reduce((n, p) => n + p.classCount, 0)} />
          </section>

          {(has('program.create') || has('program.update')) && (
            <form onSubmit={save} className="workspace-card space-y-4 p-5">
              <h2 className="text-lg font-extrabold">{draft.id ? 'Edit Metadata Program' : 'Tambah Program Baru'}</h2>
              <p className="text-xs text-slate-600">Program baru belum dapat dijalankan sebagai kelas hingga memiliki versi materi published.</p>
              <fieldset disabled={busy || !canSave} className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">
                  Kode program
                  <input required pattern="[A-Z][A-Z0-9_-]{2,31}" maxLength={32} readOnly={!!draft.id} value={draft.code} onChange={e => patch({ code: e.target.value.toUpperCase() })} className="field-input mt-1 font-mono" />
                </label>
                <label className="text-sm font-semibold">
                  Nama program
                  <input required minLength={3} maxLength={160} value={draft.title} onChange={e => patch({ title: e.target.value })} className="field-input mt-1" />
                </label>
                <label className="text-sm font-semibold sm:col-span-2">
                  Deskripsi &amp; tujuan pembelajaran
                  <textarea maxLength={2000} value={draft.description} onChange={e => patch({ description: e.target.value })} className="field-input field-area mt-1" />
                </label>
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <button disabled={busy || !canSave} type="submit" className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
                  Simpan Program
                </button>
                <button disabled={busy} type="button" onClick={() => setDraft(empty())} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2.5 text-sm font-bold">
                  Batal / Reset
                </button>
              </div>
            </form>
          )}

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Daftar Program</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                Cari program
                <input value={search} onChange={e => setSearch(e.target.value)} className="field-input mt-1" />
              </label>
              <label className="text-sm font-semibold">
                Status materi
                <select value={filter} onChange={e => setFilter(e.target.value)} className="field-input mt-1">
                  <option value="all">Semua</option>
                  <option value="published">Published</option>
                  <option value="pending">Belum published</option>
                </select>
              </label>
            </div>
            {!visible.length ? (
              <EmptyState title="Tidak ada program sesuai filter" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Kode</th>
                      <th>Program</th>
                      <th>Versi Published</th>
                      <th>Kelas</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(p => (
                      <tr key={p.id}>
                        <td className="font-mono font-bold">{p.code}</td>
                        <td>
                          <strong>{p.title}</strong>
                          <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-600">{p.description}</p>
                        </td>
                        <td>
                          <StatusBadge status={p.publishedVersions > 0 ? 'published' : 'draft'} label={`${p.publishedVersions} versi`} />
                        </td>
                        <td className="tabular-nums">{p.classCount}</td>
                        <td>
                          {has('program.update') && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => { setDraft({ id: p.id, code: p.code, title: p.title, description: p.description }); setNotice(''); }}
                              className="text-xs font-extrabold text-teal-800 underline"
                            >
                              Edit
                            </button>
                          )}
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
