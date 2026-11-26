'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EnterpriseShell, KpiCard, LoadingState, StatusBadge } from '@/components/EnterpriseShell';

type Item = { id: string; key: string; title: string; type: string; timer: number; hidden: boolean };
type Data = { status: string; items: Item[] };

export default function ClassFlow() {
  const id = useParams<{ classId: string }>().classId;
  const endpoint = '/api/class/' + encodeURIComponent(id) + '/flow';
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    fetch(endpoint, { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw Error('Akses Super Admin diperlukan atau data tidak tersedia.');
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

  const locked = !data || data.status !== 'scheduled' || busy;

  function patch(i: number, p: Partial<Item>) {
    setData(d => (d ? { ...d, items: d.items.map((x, j) => (j === i ? { ...x, ...p } : x)) } : d));
    setNotice('');
  }

  function move(i: number, j: number) {
    setData(d => {
      if (!d) return d;
      const items = [...d.items];
      [items[i], items[j]] = [items[j], items[i]];
      return { ...d, items };
    });
    setNotice('');
  }

  async function save() {
    if (locked || !data) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: data.items.map(({ id: itemId, timer, hidden }) => ({ id: itemId, timer, hidden })) })
      });
      if (!r.ok) throw Error('Gagal menyimpan. Pastikan kelas belum dimulai dan parameter valid.');
      // Read back canonical server state after a successful write.
      const saved = await fetch(endpoint, { cache: 'no-store' });
      if (!saved.ok) throw Error('Perubahan diterima server, tetapi verifikasi ulang gagal. Muat ulang sebelum menyimpan lagi.');
      const canonical: Data = await saved.json();
      setData(canonical);
      const expected = data.items.map(({id,timer,hidden}) => ({id,timer,hidden}));
      const actual = canonical.items.map(({id,timer,hidden}) => ({id,timer,hidden}));
      if (JSON.stringify(expected) !== JSON.stringify(actual)) {
        throw Error('Konfigurasi server berbeda dari perubahan Anda. Data aktual dimuat ulang; periksa sebelum menyimpan kembali.');
      }
      setNotice('Konfigurasi alur aktivitas kelas tersimpan.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menyimpan');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EnterpriseShell
      classId={id}
      eyebrow="M11 / Parameterized Class Flow"
      title="Class Flow Builder"
      subtitle="Atur urutan, durasi timer, dan visibilitas aktivitas sebelum kelas dimulai (otomatis terkunci setelah kelas live)."
      backHref={`/host/${encodeURIComponent(id)}/admin`}
      backLabel="Kembali ke administrator"
      showEnterpriseNav={false}
    >
      <AlertBanner kind="error" message={error} />
      <AlertBanner kind="success" message={notice} />
      {!data && !error && <LoadingState label="Memuat konfigurasi alur kelas..." />}

      {data && (
        <>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Status Kelas" value={data.status} tone={data.status === 'scheduled' ? 'teal' : 'amber'} />
            <KpiCard label="Total Aktivitas" value={data.items.length} />
            <KpiCard label="Ditampilkan" value={data.items.filter(i => !i.hidden).length} tone="teal" />
          </section>

          {data.status !== 'scheduled' && (
            <AlertBanner kind="info" message="Konfigurasi alur kelas terkunci setelah kelas dimulai untuk menjaga integritas sesi dan penilaian." />
          )}

          <div className="space-y-3">
            {data.items.map((item, i) => (
              <section key={item.id} data-testid="flow-item" className="workspace-card grid gap-3 p-4 sm:grid-cols-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span aria-label="Urutan aktivitas" className="font-mono text-xs font-extrabold text-[#0b796f]">#{i + 1}</span>
                    <StatusBadge status={item.hidden ? 'closed' : 'active'} label={item.hidden ? 'Tersembunyi' : 'Aktif'} />
                  </div>
                  <strong className="mt-1 block text-sm text-[#0c253b]">{item.title}</strong>
                  <p className="font-mono text-xs text-slate-500">{item.key} / {item.type}</p>
                </div>
                <label className="text-sm font-semibold">
                  Timer (detik, 0 = tanpa batas)
                  <input
                    type="number"
                    min={0}
                    max={86400}
                    step={1}
                    disabled={locked}
                    value={item.timer}
                    onChange={e => patch(i, { timer: Number(e.target.value) })}
                    className="field-input mt-1"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={item.hidden} disabled={locked} onChange={e => patch(i, { hidden: e.target.checked })} />
                    Sembunyikan
                  </label>
                  <button type="button" disabled={locked || i === 0} onClick={() => move(i, i - 1)} className="rounded-xl border border-[#cadce1] bg-white px-3 py-2 text-xs font-bold">
                    ↑ Naik
                  </button>
                  <button type="button" disabled={locked || i === data.items.length - 1} onClick={() => move(i, i + 1)} className="rounded-xl border border-[#cadce1] bg-white px-3 py-2 text-xs font-bold">
                    ↓ Turun
                  </button>
                </div>
              </section>
            ))}
          </div>

          <button
            type="button"
            disabled={locked || !data.items.length || data.items.some(i => !Number.isInteger(i.timer) || i.timer < 0 || i.timer > 86400)}
            onClick={() => void save()}
            className="rounded-xl bg-[#0b796f] px-6 py-3 text-sm font-extrabold text-white shadow"
          >
            Simpan Konfigurasi Alur Kelas
          </button>
        </>
      )}
    </EnterpriseShell>
  );
}
