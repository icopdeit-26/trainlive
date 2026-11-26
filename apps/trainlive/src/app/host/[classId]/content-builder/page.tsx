'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useEnterprisePermissions } from '@/components/enterprise-permissions';
import { AlertBanner, EmptyState, EnterpriseShell, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Version = {
  id: string;
  programId: string;
  version: number;
  status: string;
  reviewState: string | null;
  reviewNote: string | null;
  ownDraft: boolean;
  itemCount: number;
  worksheetCount: number;
};

type Item = {
  id: string;
  key: string;
  type: string;
  payload: {
    title?: string;
    prompt?: string;
    timer_sec?: number;
    scenario?: string;
    options?: string[];
    correct?: string;
    explanation?: string;
  };
};

type Catalog = {
  programs: { id: string; title: string; code: string }[];
  versions: Version[];
};

export default function ContentBuilder() {
  const { classId } = useParams<{ classId: string }>();
  const endpoint = '/api/class/' + encodeURIComponent(classId) + '/content-builder';
  const { has } = useEnterprisePermissions(classId);
  const [data, setData] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [edit, setEdit] = useState<{ itemId: string; title: string; prompt: string; timer: number } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    fetch(endpoint, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error('Katalog materi tidak dapat dimuat atau akses ditolak.');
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

  useEffect(() => {
    let active = true;
    setItems([]);
    setEdit(null);
    if (selected) {
      fetch(endpoint + '?versionId=' + encodeURIComponent(selected), { cache: 'no-store' })
        .then(async r => {
          if (!r.ok) throw Error('Preview tidak dapat dimuat.');
          return r.json();
        })
        .then(d => {
          if (active) setItems(d.items);
        })
        .catch(e => {
          if (active) setError(e.message);
        });
    }
    return () => {
      active = false;
    };
  }, [endpoint, selected, revision]);

  const version = data?.versions.find(v => v.id === selected);
  const editable = !!version?.ownDraft && version.status === 'draft' && ['editing', 'returned'].includes(version.reviewState || '') && has('content.author');
  const reviewable = !!version && !version.ownDraft && version.reviewState === 'submitted' && version.status === 'draft' && has('content.review');

  async function action(body: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!r.ok) throw Error(r.status === 403 ? 'Operasi tidak diizinkan.' : 'Operasi gagal atau data tidak valid.');
      const d = await r.json();
      if (d.id) setSelected(d.id);
      setNote('');
      setEdit(null);
      setNotice('Perubahan konten tersimpan.');
      setRevision(v => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operasi gagal');
    } finally {
      setBusy(false);
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    if (editable && edit) void action({ action: 'edit', versionId: selected, ...edit });
  }

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M10 / Content Builder & Authoring"
      title="Scenario & Content Builder"
      subtitle="Versi materi immutable, cloning draft, preview item, dan review/publish independen (maker-checker)."
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat katalog versi materi..." />}

      {data && (
        <section className="workspace-card space-y-4 p-5">
          <h2 className="text-lg font-extrabold">Content Versions</h2>
          <label className="block text-sm font-semibold">
            Pilih versi materi
            <select
              disabled={busy}
              value={selected}
              onChange={e => { setSelected(e.target.value); setNote(''); setNotice(''); }}
              className="field-input mt-1"
            >
              <option value="">Pilih materi</option>
              {data.versions.map(v => (
                <option key={v.id} value={v.id}>
                  {data.programs.find(p => p.id === v.programId)?.title} / v{v.version} / {v.status} / {v.reviewState || 'existing'}
                </option>
              ))}
            </select>
          </label>
          {version && (
            <div className="space-y-3 rounded-xl border border-[#dce9ec] bg-[#f8fbfb] p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <StatusBadge status={version.status} />
                {version.reviewState && <StatusBadge status="pending" label={version.reviewState} />}
                <span>{version.itemCount} item · {version.worksheetCount} worksheet</span>
              </div>
              {version.reviewNote && <p className="text-xs text-slate-700"><strong>Catatan reviewer:</strong> {version.reviewNote}</p>}
              <div className="flex flex-wrap gap-2">
                {version.status === 'published' && has('content.author') && (
                  <button disabled={busy} onClick={() => void action({ action: 'clone', versionId: selected })} className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white">
                    Clone Menjadi Draft Baru
                  </button>
                )}
                {editable && (
                  <button disabled={busy} onClick={() => void action({ action: 'submit', versionId: selected, note: '' })} className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white">
                    Ajukan Review Independen
                  </button>
                )}
              </div>
              {reviewable && (
                <div className="space-y-2 border-t pt-3">
                  <label className="block text-sm font-semibold">
                    Catatan review
                    <textarea maxLength={1000} value={note} onChange={e => setNote(e.target.value)} className="field-input field-area mt-1" />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button disabled={busy} onClick={() => void action({ action: 'return', versionId: selected, note })} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2 text-xs font-bold">
                      Kembalikan Draft
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm('Publikasikan versi ini untuk kelas baru? Versi published bersifat immutable.')) {
                          void action({ action: 'publish', versionId: selected, note });
                        }
                      }}
                      className="rounded-xl bg-[#0b796f] px-4 py-2 text-xs font-extrabold text-white"
                    >
                      Setujui &amp; Publish
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {edit && editable && (
        <form onSubmit={save} className="workspace-card space-y-3 p-5">
          <h2 className="text-lg font-extrabold">Edit Item Draft</h2>
          <label className="block text-sm font-semibold">
            Judul
            <input required minLength={3} maxLength={160} value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} className="field-input mt-1" />
          </label>
          <label className="block text-sm font-semibold">
            Pertanyaan / Prompt
            <textarea maxLength={4000} value={edit.prompt} onChange={e => setEdit({ ...edit, prompt: e.target.value })} className="field-input field-area mt-1" />
          </label>
          <label className="block text-sm font-semibold">
            Timer (detik, 0 = tanpa batas)
            <input type="number" required min={0} max={86400} step={1} value={edit.timer} onChange={e => setEdit({ ...edit, timer: Number(e.target.value) })} className="field-input mt-1" />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-xl bg-[#0b796f] px-5 py-2.5 text-sm font-extrabold text-white">
              Simpan Item
            </button>
            <button type="button" onClick={() => setEdit(null)} className="rounded-xl border border-[#cadce1] bg-white px-4 py-2.5 text-sm font-bold">
              Batal
            </button>
          </div>
        </form>
      )}

      {version && (
        <section className="workspace-card space-y-3 p-5">
          <h2 className="text-lg font-extrabold">Preview Materi ({items.length} Item)</h2>
          {items.length === 0 ? (
            <EmptyState title="Belum ada item materi pada versi ini" />
          ) : (
            items.map(i => (
              <article key={i.id} className="rounded-xl border border-[#dce9ec] bg-[#fafdfd] p-4">
                <p className="font-mono text-xs font-bold text-[#0b796f]">{i.key} / {i.type}</p>
                <h3 className="mt-1 font-extrabold text-[#0c253b]">{i.payload.title || i.key}</h3>
                {i.payload.scenario && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{i.payload.scenario}</p>}
                {i.payload.prompt && <p className="mt-1 whitespace-pre-wrap text-sm">{i.payload.prompt}</p>}
                {i.payload.options?.map((o, j) => (
                  <p key={j} className="mt-0.5 text-xs text-slate-700">{String.fromCharCode(65 + j)}. {o}</p>
                ))}
                {editable && ['single_choice', 'multi_choice', 'open_text'].includes(i.type) && (
                  <button
                    disabled={busy}
                    onClick={() => setEdit({ itemId: i.id, title: i.payload.title || i.key, prompt: i.payload.prompt || '', timer: i.payload.timer_sec ?? 30 })}
                    className="mt-2 text-xs font-extrabold text-teal-800 underline"
                  >
                    Edit judul, prompt &amp; timer
                  </button>
                )}
              </article>
            ))
          )}
        </section>
      )}
    </EnterpriseShell>
  );
}
