'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertBanner, EmptyState, EnterpriseShell, KpiCard, LoadingState } from '@/components/EnterpriseShell';
import { buildCsvDocument } from '@/lib/csv';

type Portfolio = {
  program_id: string;
  title: string;
  classes: number;
  completed_classes: number;
  capacity: number;
  joined: number;
  pre_submitted: number;
  post_submitted: number;
  passed: number;
  paired_count: number;
  paired_gain: number | null;
  pass_rate_enrolled: number | null;
  worksheet_submitted: number;
  worksheet_reviewed: number;
  certificates_issued: number;
  survey_responses: number;
  followups_completed: number;
};

type Report = {
  classId: string;
  organization: string;
  from: string;
  to: string;
  programId: string | null;
  programs: { id: string; title: string }[];
  portfolio: Portfolio[];
  totals: {
    classes: number;
    completedClasses: number;
    capacity: number;
    joined: number;
    preSubmitted: number;
    postSubmitted: number;
    passed: number;
    paired: number;
    pairedGain: number | null;
    passRateEnrolled: number | null;
    worksheetSubmitted: number;
    worksheetReviewed: number;
    certificatesIssued: number;
    surveyResponses: number;
    followupsCompleted: number;
  };
};

const fmt = (v: number | null, suffix = '') => (v === null ? '—' : v.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + suffix);
const fields: (keyof Portfolio)[] = [
  'title',
  'classes',
  'completed_classes',
  'capacity',
  'joined',
  'pre_submitted',
  'post_submitted',
  'passed',
  'paired_count',
  'paired_gain',
  'pass_rate_enrolled',
  'worksheet_submitted',
  'worksheet_reviewed',
  'certificates_issued',
  'survey_responses',
  'followups_completed'
];

function download(m: Report) {
  const csv = buildCsvDocument(
    ['Organization', m.organization, 'From', m.from, 'To', m.to, 'Timezone', 'Asia/Jakarta'],
    [fields, ...m.portfolio.map(p => fields.map(k => p[k]))]
  );
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'trainlive-portfolio-' + m.from + '-' + m.to + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export default function EnterpriseReporting() {
  const { classId } = useParams<{ classId: string }>();
  const [from, setFrom] = useState(() => today().slice(0, 4) + '-01-01');
  const [to, setTo] = useState(today);
  const [program, setProgram] = useState('');
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setData(null);
    setError('');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from || (Date.parse(to) - Date.parse(from)) / 86400000 > 366) {
      setError('Pilih periode valid maksimal selisih 366 hari.');
      return;
    }
    const q = new URLSearchParams({ from, to });
    if (program) q.set('program', program);
    fetch('/api/class/' + encodeURIComponent(classId) + '/enterprise-reporting?' + q, { cache: 'no-store', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw Error(r.status === 403 ? 'Akses laporan ditolak.' : 'Laporan gagal dimuat.');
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
  }, [classId, from, to, program, revision]);

  const m = data?.classId === classId && data.from === from && data.to === to && (data.programId || '') === program ? data : null;

  return (
    <EnterpriseShell
      classId={classId}
      eyebrow="M18 / Reporting & Analytics"
      title="Enterprise Training Performance"
      subtitle="Laporan agregat lintas program dalam tenant dengan ekspor CSV aman terhadap formula injection."
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRevision(v => v + 1)}
            className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            Refresh
          </button>
          <button
            type="button"
            disabled={!m}
            onClick={() => { if (m) download(m); }}
            className="rounded-xl bg-[#0e8c7a] px-4 py-2 text-xs font-extrabold text-white shadow disabled:opacity-50"
          >
            Export CSV (Excel)
          </button>
        </div>
      }
    >
      <section className="workspace-card p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-semibold">
            Dari (WIB)
            <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="field-input mt-1" />
          </label>
          <label className="text-sm font-semibold">
            Sampai (WIB)
            <input type="date" value={to} onChange={e => setTo(e.target.value)} className="field-input mt-1" />
          </label>
          <label className="text-sm font-semibold">
            Program
            <select value={program} onChange={e => setProgram(e.target.value)} className="field-input mt-1">
              <option value="">Semua program</option>
              {program && !m && <option value={program}>Program terpilih</option>}
              {m?.programs.map(p => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <AlertBanner kind="error" message={error} />
      {!m && !error && <LoadingState label="Memuat laporan enterprise..." />}

      {m && (
        <>
          <h2 className="text-xl font-extrabold text-[#0c253b]">{m.organization}</h2>
          <section className="grid gap-3 sm:grid-cols-3">
            <KpiCard label="Total Kelas" value={m.totals.classes} hint={`${m.totals.completedClasses} selesai`} />
            <KpiCard label="Registrasi Peserta" value={m.totals.joined} tone="teal" />
            <KpiCard label="Passing Rate (75)" value={fmt(m.totals.passRateEnrolled, '%')} tone="teal" />
            <KpiCard label="Paired Learning Gain" value={fmt(m.totals.pairedGain, ' poin')} tone="teal" />
            <KpiCard label="Sertifikat Issued" value={m.totals.certificatesIssued} />
            <KpiCard label="Worksheet Reviewed" value={m.totals.worksheetReviewed} />
            <KpiCard label="Respons Survey" value={m.totals.surveyResponses} />
            <KpiCard label="Follow-up Selesai" value={m.totals.followupsCompleted} />
            <KpiCard label="Kapasitas Total" value={m.totals.capacity} />
          </section>

          <section className="workspace-card space-y-4 p-5">
            <h2 className="text-lg font-extrabold">Portfolio per Program</h2>
            {!m.portfolio.length ? (
              <EmptyState title="Tidak ada kelas pada periode ini" />
            ) : (
              <div className="overflow-x-auto">
                <table className="workspace-table w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th>Program</th>
                      <th>Kelas</th>
                      <th>Registrasi</th>
                      <th>Pass Rate</th>
                      <th>Paired Gain</th>
                      <th>Worksheet Reviewed</th>
                      <th>Sertifikat Issued</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.portfolio.map(p => (
                      <tr key={p.program_id}>
                        <td className="font-bold">{p.title}</td>
                        <td className="tabular-nums">{p.classes}</td>
                        <td className="tabular-nums">{p.joined}</td>
                        <td className="tabular-nums">{fmt(p.pass_rate_enrolled, '%')}</td>
                        <td className="tabular-nums">{fmt(p.paired_gain)}</td>
                        <td className="tabular-nums">{p.worksheet_reviewed}</td>
                        <td className="tabular-nums">{p.certificates_issued}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-600">
              Periode berdasarkan tanggal mulai kelas (WIB), bukan tanggal transaksi. Registrasi bukan jumlah karyawan unik. Passing rate terhadap seluruh registrasi; paired gain hanya peserta dengan kedua tes. CSV berisi agregat per program, bukan identitas peserta.
            </p>
          </section>
        </>
      )}
    </EnterpriseShell>
  );
}
