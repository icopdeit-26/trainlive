'use client';
import {useParams} from 'next/navigation';
import {useEffect,useState} from 'react';
type Metrics={classId:string;passingGrade:number;joined:number;preSubmitted:number;postSubmitted:number;paired:number;passed:number;preMean:number|null;postMean:number|null;pairedGain:number|null;passRateEnrolled:number|null;passRateSubmitted:number|null};
const fmt=(n:number|null,suffix='')=>n===null?'—':n.toLocaleString('id-ID',{maximumFractionDigits:1})+suffix;
export default function AssessmentOverview(){
 const {classId}=useParams<{classId:string}>();
 const [grade,setGrade]=useState(75),[data,setData]=useState<Metrics|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;const controller=new AbortController();setData(null);setError('');
 fetch('/api/class/'+encodeURIComponent(classId)+'/assessment-overview?passingGrade='+grade,{cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error(r.status===403?'Akses asesmen ditolak.':'Data asesmen gagal dimuat.');return r.json()}).then(d=>{if(active&&d.classId===classId&&d.passingGrade===grade)setData(d)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false;controller.abort()}},[classId,grade,revision]);
 const m=data?.classId===classId&&data.passingGrade===grade?data:null;
 return <main className="mx-auto max-w-7xl space-y-5 p-5 sm:p-8"><header className="rounded-xl bg-slate-900 p-6 text-white"><a href={'/host/'+encodeURIComponent(classId)} className="text-teal-200 underline">Kembali ke konsol staff</a><p className="mt-4 text-xs uppercase tracking-widest">M12 / Assessment Engine</p><h1 className="text-3xl font-bold">Learning Effectiveness</h1><p>Statistik asesmen yang telah ditutup atau direveal.</p></header>
 <section className="rounded-xl border bg-white p-4"><label>Passing grade simulasi <select value={grade} onChange={e=>setGrade(Number(e.target.value))} className="ml-2 rounded border p-2">{Array.from({length:101},(_,i)=>i).map(n=><option key={n} value={n}>{n}</option>)}</select></label><button type="button" onClick={()=>setRevision(v=>v+1)} className="ml-3 rounded border px-4 py-2">Refresh</button><p className="mt-2 text-sm text-slate-600">Parameter analisis saja; tidak mengubah skor, kebijakan kelulusan atau sertifikat.</p></section>
 {error&&<p role="alert" className="rounded bg-rose-50 p-3 text-rose-900">{error}</p>}{!m&&!error&&<p role="status">Memuat statistik...</p>}
 {m&&<><section className="grid gap-3 sm:grid-cols-4">{[['Pre-test mean',fmt(m.preMean)],['Post-test mean',fmt(m.postMean)],['Paired gain',fmt(m.pairedGain,' poin')],['Pass rate enrolled',fmt(m.passRateEnrolled,'%')]].map(([t,v])=><article key={t} className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">{t}</p><p className="text-3xl font-bold">{v}</p></article>)}</section>
 <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Assessment participation</h2>{[['Peserta bergabung',m.joined],['Pre-test submitted',m.preSubmitted],['Post-test submitted',m.postSubmitted],['Paired respondents',m.paired],['Memenuhi passing grade',m.passed]].map(([t,n])=><div key={t}><p>{t}: {n}</p><progress className="w-full" max={Math.max(1,m.joined)} value={Number(n)}/></div>)}<p>Pass rate peserta yang submit: {fmt(m.passRateSubmitted,'%')}</p><p className="text-sm text-slate-600">Paired gain menggunakan peserta yang mengikuti kedua tes. Rata-rata pre dan post dapat memiliki populasi berbeda. Tanda — berarti denominator atau data belum tersedia.</p></section></>}
 </main>
}
