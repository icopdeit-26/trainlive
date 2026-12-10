'use client';
import {useParams} from 'next/navigation';
import {useEffect,useState} from 'react';
import {normalizeThemePreset,type ClassThemeBranding} from '@/lib/themes';
import {BrandLogoMark} from '@/components/BrandLogo';

type Summary={
 participants:number;pre_submitted:number;post_submitted:number;post_pass_75:number;
 post_pass_pct_of_enrolled:number;pre_mean:number|null;post_mean:number|null;paired_mean_gain:number|null;
 target_post_met:boolean;target_gain_met:boolean;target_definitions:string;attendance_note:string;
 outcome_profile?:'rbap'|'default';normalized_gain?:number|null;normalized_gain_count?:number;
};
type Participant={
 participant_id:string;display_name:string;unit:string;pre_score:number|null;
 post_score:number|null;heartbeat_count:number;quiz_points:number
};
type Quiz={item_key:string;title:string|null;answered:number;correct:number;correct_pct:number|null};
type Report={classId:string;branding?:Partial<ClassThemeBranding>;summary:Summary;participants:Participant[];quizzes:Quiz[]};
type IconName='arrow'|'chart'|'refresh'|'download'|'check'|'file'|'users'|'lock'|'spark'|'trend'|'clipboard';

function Icon({name,size='h-[18px] w-[18px]'}:{name:IconName;size?:string}){
 return (
  <svg viewBox="0 0 24 24" className={size} fill="none" stroke="currentColor"
   strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
   {name==='arrow'&&<><path d="m15 18-6-6 6-6"/><path d="M9 12h11"/></>}
   {name==='chart'&&<><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 16v-4m5 4V8m5 8v-6"/></>}
   {name==='refresh'&&<><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.7 9a7 7 0 0 1 12.1-2L20 12M4 12l2.2 5A7 7 0 0 0 18 15"/></>}
   {name==='download'&&<><path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/></>}
   {name==='check'&&<><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>}
   {name==='file'&&<><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Z"/><path d="M13 3v7h7M8 15h8m-8 3h5"/></>}
   {name==='users'&&<><path d="M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 20v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></>}
   {name==='lock'&&<><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>}
   {name==='spark'&&<><path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z"/></>}
   {name==='trend'&&<><path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/></>}
   {name==='clipboard'&&<><rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2m-6 6h6m-6 4h6"/></>}
  </svg>
 );
}

export default function ClassReport(){
 const classId=useParams<{classId:string}>().classId;
 const [token,setToken]=useState(''),[data,setData]=useState<Report|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [loginMode,setLoginMode]=useState<'checking'|'sso_login'|'sso_ready'|'manual'|'blocked'>('checking');
 const [copied,setCopied]=useState(false);
 const [maskPii,setMaskPii]=useState(false);
 const access=loginMode==='sso_ready'||(loginMode==='manual'&&Boolean(token));
 const authHeaders=():Record<string,string>=>loginMode==='manual'&&token
  ?{Authorization:'Bearer '+token}:{};

 useEffect(()=>{
  let mounted=true;
  fetch('/api/auth/staff/status?classId='+encodeURIComponent(classId),{cache:'no-store'})
   .then(async r=>{if(!r.ok)throw Error('status unavailable');return r.json()})
   .then(s=>{if(mounted)setLoginMode(s.authenticated?'sso_ready':
    s.configured?'sso_login':s.manualAllowed?'manual':'blocked')})
   .catch(()=>{if(mounted)setLoginMode('blocked')});
  return()=>{mounted=false};
 },[classId]);

 // Auto-load report when SSO session is verified so staff immediately see metrics
 useEffect(()=>{
  if(loginMode!=='sso_ready')return;
  let active=true;
  setBusy(true);setError('');
  fetch('/api/class/'+classId+'/report',{cache:'no-store'})
   .then(async res=>{
    if(!res.ok)throw Error(res.status===403?'Akun staf tidak memiliki izin untuk kelas ini.':'Laporan tidak dapat dimuat.');
    return res.json() as Promise<Report>;
   })
   .then(rep=>{if(active)setData(rep);})
   .catch(e=>{if(active)setError(e instanceof Error?e.message:'Kesalahan laporan');})
   .finally(()=>{if(active)setBusy(false);});
  return()=>{active=false};
 },[classId,loginMode]);

 async function logout(){
  await fetch('/api/auth/staff/logout',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({classId})}).catch(()=>{});
  window.location.assign('/host/'+classId);
 }

 async function load(){
  setBusy(true);setError('');
  try{
   const res=await fetch('/api/class/'+classId+'/report',
    {headers:authHeaders(),cache:'no-store'});
   if(!res.ok)throw Error(res.status===403?'Akun staf tidak memiliki izin untuk kelas ini.':'Laporan tidak dapat dimuat.');
   setData(await res.json());
  }catch(e){setError(e instanceof Error?e.message:'Kesalahan laporan');}
  finally{setBusy(false)}
 }

 async function exportFile(format:'csv'|'xlsx'|'pdf'){
  setBusy(true);setError('');
  try{
   const res=await fetch('/api/class/'+classId+'/export?format='+format+(maskPii?'&maskPii=true':''),
    {headers:authHeaders(),cache:'no-store'});
   if(!res.ok)throw Error('Ekspor ditolak: '+res.status);
   const blob=await res.blob(),link=document.createElement('a');
   const objectUrl=URL.createObjectURL(blob);
   link.href=objectUrl;link.download='trainlive_'+classId+'_participants'+(maskPii?'_masked':'')+'.'+format;
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),2000);
  }catch(e){setError(e instanceof Error?e.message:'Ekspor gagal');}
  finally{setBusy(false);}
 }

 async function copyId(){
  try{
   await navigator.clipboard.writeText(classId);
   setCopied(true);
   setTimeout(()=>setCopied(false),2500);
  }catch{setError('ID kelas tidak dapat disalin pada perangkat ini.')}
 }

 const summary=data?.summary;
 const pairedCount=data?data.participants.filter(p=>p.pre_score!==null&&p.post_score!==null).length:0;
 const gainLabel=summary?.paired_mean_gain===null||summary?.paired_mean_gain===undefined
  ?'—'
  :(summary.paired_mean_gain>0?'+':'')+summary.paired_mean_gain+' poin';

 const metrics=summary?[
  {label:'Peserta terdaftar',value:summary.participants.toLocaleString('id-ID'),detail:'Total peserta kelas',icon:'users' as IconName},
  {label:'Pre-test masuk',value:summary.pre_submitted.toLocaleString('id-ID'),detail:'Evaluasi awal',icon:'clipboard' as IconName},
  {label:'Post-test masuk',value:summary.post_submitted.toLocaleString('id-ID'),detail:'Evaluasi akhir',icon:'file' as IconName},
  {label:'Nilai post-test ≥ 75',value:summary.post_pass_75.toLocaleString('id-ID'),detail:'Peserta mencapai batas',icon:'check' as IconName},
  {label:'Tingkat kelulusan',value:summary.post_pass_pct_of_enrolled+'%',detail:'Dari total peserta',icon:'chart' as IconName},
  {label:'Kenaikan rata-rata',value:gainLabel,detail:'Peserta dengan nilai lengkap',icon:'trend' as IconName}
 ]:[];

 const statusTone=loginMode==='sso_ready'?'is-ready':loginMode==='blocked'?'is-warn':'is-neutral';
 const statusText=loginMode==='checking'?'Memeriksa akses':loginMode==='sso_ready'?'Staf terverifikasi':loginMode==='sso_login'?'Login diperlukan':loginMode==='manual'?'Akses staging':'Akses belum tersedia';

 return (
  <main className="rpt-page" data-tl-theme={normalizeThemePreset(data?.branding?.themePreset)}>
   {/* Top Navigation Bar */}
   <header className="rpt-topbar">
    <div className="rpt-topbar-inner">
     <a href="/" className="rpt-brand" aria-label="TrainLive — Beranda">
      <BrandLogoMark size="sm" />
      <span className="rpt-brand-word">Train<span className="rpt-brand-accent">Live</span></span>
      <span className="rpt-brand-sub hidden sm:inline">Workspace Fasilitator</span>
     </a>
     <a className="rpt-back-btn" href={'/host/'+classId}>
      <Icon name="arrow" size="h-3.5 w-3.5"/>
      <span>Konsol kelas</span>
     </a>
    </div>
   </header>

   {/* Dark Teal-Navy Hero Banner */}
   <section className="rpt-hero" aria-labelledby="report-hero-title">
    <div className="rpt-hero-inner">
     <span className="rpt-eyebrow-pill">
      <span className="rpt-eyebrow-dot" aria-hidden="true"/>
      <span>Learning intelligence</span>
     </span>
     <div className="rpt-hero-row">
      <div className="max-w-xl">
       <h1 id="report-hero-title">Evaluasi <span>pembelajaran.</span></h1>
       <p className="rpt-hero-desc">
        {data?.branding?.trainingTitle&&(
         <strong className="mb-1 block font-bold text-white">
          {data.branding.trainingTitle}{data.branding.clientName?' · '+data.branding.clientName:''}
         </strong>
        )}
        Pantau kemajuan peserta, pencapaian target, dan kualitas setiap aktivitas dalam satu laporan kelas.
       </p>
      </div>

      <div className="rpt-class-box">
       <span className="rpt-class-lock" aria-hidden="true"><Icon name="lock" size="h-4 w-4"/></span>
       <div className="min-w-0">
        <p className="rpt-class-label">ID Kelas</p>
        <p className="rpt-class-id" title={classId}>{classId}</p>
       </div>
       <button type="button" onClick={()=>void copyId()} aria-label="Salin ID lengkap kelas" className="rpt-copy-btn">
        {copied?'Tersalin':'Salin'}
       </button>
      </div>
     </div>
    </div>
   </section>

   {/* Main Content Stack */}
   <div className="rpt-container">
    {/* Card 1: Report Center */}
    <section aria-labelledby="report-actions-title" className="rpt-card p-5 sm:p-6">
     <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
       <p className="rpt-eyebrow">REPORT CENTER</p>
       <h2 id="report-actions-title" className="rpt-card-title">Laporan &amp; ekspor data</h2>
       <p className="rpt-card-sub">Muat hasil terbaru, lalu unduh dalam format yang dibutuhkan.</p>
      </div>
      <span className={'rpt-status-pill '+statusTone}>
       <span className="rpt-status-dot" aria-hidden="true"/>
       <span>{statusText}</span>
      </span>
     </div>

     {loginMode==='sso_login'&&(
      <div className="mt-4 rounded-xl border border-[#b9e6dd] bg-[#edfaf7] p-4 text-xs sm:text-sm text-[#1e544d]">
       Masuk menggunakan identitas staf dan MFA untuk membuka laporan.
       <div className="mt-3">
        <a className="rpt-btn-primary no-underline" href={'/api/auth/staff/start?classId='+encodeURIComponent(classId)}>
         <Icon name="lock" size="h-3.5 w-3.5"/>
         <span>Masuk SSO + MFA</span>
        </a>
       </div>
      </div>
     )}

     {loginMode==='manual'&&(
      <div className="mt-4 max-w-md rounded-xl border border-amber-200 bg-amber-50/80 p-4">
       <label htmlFor="report-staff-token" className="mb-1.5 block text-xs font-bold text-amber-950">Token staf (khusus pengujian non-produksi)</label>
       <input id="report-staff-token" type="password" placeholder="Masukkan token staging" autoComplete="off"
        className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0a796a] focus:outline-none" value={token} onChange={e=>setToken(e.target.value)}/>
      </div>
     )}

     {loginMode==='blocked'&&(
      <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs sm:text-sm font-medium text-amber-900">
       SSO/MFA belum tersedia. Laporan dan ekspor hanya bisa diakses staf yang berwenang.
      </p>
     )}

     {loginMode==='checking'&&<p role="status" className="mt-4 text-xs text-slate-500">Memeriksa hak akses laporan…</p>}

     <div className="rpt-action-bar">
      <div>
       <p className="rpt-action-label">Perbarui laporan</p>
       <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy||!access} onClick={()=>void load()} className="rpt-btn-primary">
         <Icon name="refresh" size={'h-3.5 w-3.5'+(busy?' animate-spin':'')}/>
         <span>{busy?'Memproses…':data?'Perbarui laporan':'Muat laporan'}</span>
        </button>
        {loginMode==='sso_ready'&&(
         <button type="button" onClick={()=>void logout()} className="rpt-btn-outline">Keluar</button>
        )}
       </div>
      </div>

      <div>
       <p className="rpt-action-label">Unduh hasil</p>
       <label className="mb-2 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={maskPii} onChange={e=>setMaskPii(e.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300"/><span>Samarkan PII (Nama &amp; Email — UU PDP)</span></label>
       <div className="grid grid-cols-3 gap-2">
        {(['csv','xlsx','pdf'] as const).map(format=>(
         <button key={format} type="button" disabled={busy||!data||!access} onClick={()=>void exportFile(format)} className="rpt-btn-outline">
          <span>{format==='xlsx'?'Excel':format.toUpperCase()}</span>
         </button>
        ))}
       </div>
      </div>
     </div>

     {error&&<p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-medium text-rose-800">{error}</p>}
    </section>

    {/* Empty State (before load or awaiting auth) */}
    {!data&&(
     <section aria-labelledby="empty-report-title" className="rpt-card report-empty p-6 text-center sm:p-10">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#e6f7f2] text-[#0c7d70]"><Icon name="chart" size="h-7 w-7"/></span>
      <p className="rpt-eyebrow mt-5">YOUR CLASS INSIGHTS</p>
      <h2 id="empty-report-title" className="mt-1.5 text-xl font-extrabold tracking-tight text-[#0b2338]">Laporan kelas siap ditampilkan</h2>
      <p className="mx-auto mt-2 max-w-lg text-xs sm:text-sm leading-relaxed text-[#647b8c]">
       {access?'Klik “Muat laporan” untuk melihat ringkasan belajar dan analitik peserta secara real-time.':
        'Verifikasi akses fasilitator terlebih dahulu untuk melihat analitik dan mengunduh laporan kelas.'}
      </p>
      <div className="mx-auto mt-7 grid max-w-3xl gap-3 text-left sm:grid-cols-3">
       <div className="report-preview-tile"><span className="report-preview-icon"><Icon name="users"/></span><h3>Partisipasi</h3><p>Pre-test, post-test, dan kehadiran</p></div>
       <div className="report-preview-tile"><span className="report-preview-icon"><Icon name="trend"/></span><h3>Perkembangan</h3><p>Kenaikan nilai dan pencapaian target</p></div>
       <div className="report-preview-tile"><span className="report-preview-icon"><Icon name="spark"/></span><h3>Kualitas soal</h3><p>Akurasi jawaban di setiap aktivitas</p></div>
      </div>
     </section>
    )}

    {/* Loaded Report Content */}
    {data&&(
     <div className="space-y-6" aria-live="polite">
      {/* Section 2: Overview Metrics */}
      <section aria-labelledby="metrics-title">
       <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
        <div>
         <p className="rpt-eyebrow">OVERVIEW</p>
         <h2 id="metrics-title" className="rpt-card-title text-xl">Ringkasan kelas</h2>
        </div>
        <span className="text-[11px] font-semibold text-[#758a99]">Data dari laporan kelas terkini</span>
       </div>

       <div className="rpt-metrics-grid">
        {metrics.map(m=>(
         <article key={m.label} className="rpt-metric-card">
          <div className="min-w-0">
           <p className="rpt-metric-label">{m.label}</p>
           <p className="rpt-metric-value">{m.value}</p>
           <p className="rpt-metric-detail">{m.detail}</p>
          </div>
          <span className="rpt-metric-icon"><Icon name={m.icon}/></span>
         </article>
        ))}
       </div>
      </section>

      {/* Section 3: Learning Outcomes */}
      <section aria-labelledby="targets-title" className="rpt-card p-5 sm:p-6">
       <div className="flex items-start justify-between gap-3">
        <div>
         <p className="rpt-eyebrow">LEARNING OUTCOMES</p>
         <h2 id="targets-title" className="rpt-card-title">Pencapaian target kelas</h2>
        </div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#ebf4fa] text-[#1a6b93]" aria-hidden="true">
         <Icon name="trend" size="h-4 w-4"/>
        </span>
       </div>

       <div className="mt-4 grid gap-3.5 md:grid-cols-2">
        <div className="rpt-outcome-tile">
         <p className="text-[13px] font-extrabold text-[#143145]">{summary?.outcome_profile==='rbap'?'Rata-rata post-test ≥ 75':'≥ 80% peserta meraih nilai ≥ 75'}</p>
         <span className={'rpt-outcome-pill '+(summary?.target_post_met?'is-met':'is-unmet')}>
          {summary?.target_post_met?(
           <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
          ):(
           <Icon name="chart" size="h-3.5 w-3.5"/>
          )}
          <span>{summary?.target_post_met?'Target tercapai':'Belum tercapai'}</span>
         </span>
        </div>

        <div className="rpt-outcome-tile">
         <p className="text-[13px] font-extrabold text-[#143145]">{summary?.outcome_profile==='rbap'?'Normalized gain ≥ 0,4':'Kenaikan rata-rata ≥ 20 poin'}</p>
         <span className={'rpt-outcome-pill '+(summary?.target_gain_met?'is-met':'is-unmet')}>
          {summary?.target_gain_met?(
           <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
          ):(
           <Icon name="chart" size="h-3.5 w-3.5"/>
          )}
          <span>{summary?.target_gain_met?'Target tercapai':'Belum tercapai'}</span>
         </span>
        </div>
       </div>

       {summary?.outcome_profile==='rbap'&&<div className="mt-3 text-sm text-[#143145]"><strong>Normalized gain: {summary.normalized_gain==null?'N/A':summary.normalized_gain.toLocaleString('id-ID',{maximumFractionDigits:3})}</strong><p className="text-xs text-[#748998]">Pasangan nilai valid: {summary.normalized_gain_count??0}. Pre-test 100 dikecualikan karena penyebut nol.</p><p className="text-xs text-[#748998]">{summary.target_definitions}</p></div>}
       <p className="mt-4 text-[11.5px] leading-relaxed text-[#748998]">
        {summary?.pre_mean!==null&&summary?.post_mean!==null
         ?`Rata-rata Pre-Test: ${summary?.pre_mean} · Rata-rata Post-Test: ${summary?.post_mean} · Dihitung dari ${pairedCount.toLocaleString('id-ID')} peserta berpasangan.`
         :(summary?.target_definitions||'Target kelulusan dihitung dari seluruh peserta terdaftar; kenaikan rata-rata dihitung dari peserta dengan nilai pre-test dan post-test lengkap.')}
       </p>
      </section>

      {/* Section 4: Performance Table */}
      <section aria-labelledby="participant-results-title" className="rpt-card overflow-hidden">
       <div className="p-5 pb-4 sm:p-6 sm:pb-5">
        <p className="rpt-eyebrow">PERFORMANCE</p>
        <h2 id="participant-results-title" className="rpt-card-title">Hasil per peserta</h2>
        <p className="rpt-card-sub">Estimasi menit aktif dihitung berdasarkan heartbeat tab peserta setiap 60 detik selama sesi berlangsung.</p>
       </div>

       <div className="overflow-x-auto">
        <table className="rpt-table min-w-[700px]">
         <thead>
          <tr>
           {['Nama peserta','Unit / cabang','Pre','Post','Gain','Aktif (est. menit)','Poin'].map(col=>(
            <th key={col} scope="col">{col}</th>
           ))}
          </tr>
         </thead>
         <tbody>
          {data.participants.map(p=>{
           const gain=p.pre_score!==null&&p.post_score!==null?p.post_score-p.pre_score:null;
           return (
            <tr key={p.participant_id}>
             <td className="font-bold text-[#102c40]">{p.display_name}</td>
             <td className="text-[#5d7485]">{p.unit}</td>
             <td>{p.pre_score??'—'}</td>
             <td>{p.post_score??'—'}</td>
             <td>
              <span className={gain!==null&&gain>0?'font-extrabold text-[#0b8466]':gain!==null&&gain<0?'font-bold text-rose-700':'font-medium text-slate-500'}>
               {gain===null?'—':(gain>0?'+':'')+gain}
              </span>
             </td>
             <td>{p.heartbeat_count}</td>
             <td className="font-extrabold text-[#0f2b40]">{p.quiz_points}</td>
            </tr>
           );
          })}
          {!data.participants.length&&(
           <tr><td colSpan={7} className="py-8 text-center text-slate-500">Belum ada peserta dalam laporan.</td></tr>
          )}
         </tbody>
        </table>
       </div>
      </section>

      {/* Section 5: Question Analytics Table */}
      <section aria-labelledby="quiz-quality-title" className="rpt-card overflow-hidden">
       <div className="p-5 pb-4 sm:p-6 sm:pb-5">
        <p className="rpt-eyebrow">QUESTION ANALYTICS</p>
        <h2 id="quiz-quality-title" className="rpt-card-title">Analitik kualitas soal</h2>
        <p className="rpt-card-sub">Distribusi jawaban benar membantu mengidentifikasi materi yang perlu diperkuat.</p>
       </div>

       <div className="overflow-x-auto">
        <table className="rpt-table min-w-[540px]">
         <thead>
          <tr>
           <th scope="col">Aktivitas</th>
           <th scope="col">Terjawab</th>
           <th scope="col">Benar</th>
           <th scope="col">Akurasi</th>
          </tr>
         </thead>
         <tbody>
          {data.quizzes.map(q=>{
           const pct=q.correct_pct===null?null:Math.round(q.correct_pct);
           return (
            <tr key={q.item_key}>
             <td className="font-semibold text-[#133246]">{q.title||q.item_key}</td>
             <td>{q.answered}</td>
             <td>{q.correct}</td>
             <td className="min-w-[150px]">
              <div className="flex items-center gap-3">
               <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#e6eff1]" aria-hidden="true">
                <div className="h-full rounded-full bg-[#0b7c6f]" style={{width:Math.max(0,Math.min(100,q.correct_pct??0))+'%'}}/>
               </div>
               <span className="font-extrabold text-[#123145]">{pct===null?'—':pct+'%'}</span>
              </div>
             </td>
            </tr>
           );
          })}
          {!data.quizzes.length&&(
           <tr><td colSpan={4} className="py-8 text-center text-slate-500">Belum ada data kualitas soal.</td></tr>
          )}
         </tbody>
        </table>
       </div>
      </section>
     </div>
    )}

    <footer className="py-4 text-center text-[11.5px] leading-6 text-[#7b909e]">
     TrainLive · Laporan pembelajaran terproteksi · Data hanya untuk staf berwenang
    </footer>
   </div>
  </main>
 );
}
