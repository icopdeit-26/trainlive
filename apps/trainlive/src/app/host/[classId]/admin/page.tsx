'use client';
import {useParams} from 'next/navigation';
import {useEffect,useState,type FormEvent} from 'react';
import {LMS_ENABLED} from '@/lib/lms-flags';
import {BrandLogoMark} from '@/components/BrandLogo';
import {DEFAULT_TRAINING_SUBTITLE,THEME_PRESETS,TRAINING_THEME_TEMPLATES,normalizeThemePreset,type ThemePresetId} from '@/lib/themes';

type NewClass={classId:string;joinCode:string;name:string;batch:string;date:string;capacity:number;clientName:string;trainingTitle:string;trainingSubtitle?:string;themePreset?:ThemePresetId};
type Mode='checking'|'sso_login'|'sso_ready'|'manual'|'blocked'|'invalid_class'|'unavailable';
const isFullClassId=(value:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function HeroBatchIllustration(){
 return (
  <svg viewBox="0 0 260 170" className="h-full w-full" aria-hidden="true">
   <defs>
    <linearGradient id="admCardGlass" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#D7FFF5" stopOpacity="0.88"/>
     <stop offset="100%" stopColor="#8DE5D4" stopOpacity="0.62"/>
    </linearGradient>
    <linearGradient id="admCardBack" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#9CECD9" stopOpacity="0.34"/>
     <stop offset="100%" stopColor="#5EC9B8" stopOpacity="0.16"/>
    </linearGradient>
    <linearGradient id="admPlusBadge" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#ECFFF9"/>
     <stop offset="100%" stopColor="#A6F2E0"/>
    </linearGradient>
    <radialGradient id="admBlobGlow" cx="54%" cy="50%" r="48%">
     <stop offset="0%" stopColor="#7CF2DA" stopOpacity="0.28"/>
     <stop offset="100%" stopColor="#7CF2DA" stopOpacity="0"/>
    </radialGradient>
   </defs>
   <ellipse cx="136" cy="86" rx="112" ry="70" fill="url(#admBlobGlow)"/>
   <path d="M52 126 C26 98, 42 36, 108 26 C174 16, 232 42, 236 90 C240 132, 186 154, 126 148 C88 144, 68 142, 52 126 Z" fill="#9AF4E0" fillOpacity="0.11"/>

   {/* Back layered window */}
   <g transform="translate(36 46) skewY(3)">
    <rect x="0" y="0" width="84" height="64" rx="10" fill="url(#admCardBack)" stroke="#C5FFF1" strokeOpacity="0.35" strokeWidth="1.2"/>
    <circle cx="11" cy="11" r="2.2" fill="#D5FFF5" fillOpacity="0.5"/>
    <circle cx="19" cy="11" r="2.2" fill="#D5FFF5" fillOpacity="0.38"/>
    <rect x="10" y="21" width="64" height="22" rx="4" fill="#0B4F55" fillOpacity="0.26"/>
    <rect x="10" y="48" width="44" height="4.5" rx="2.2" fill="#D5FFF5" fillOpacity="0.45"/>
   </g>

   {/* Main glassmorphic course window */}
   <g transform="translate(76 28) skewY(2.5)">
    <rect x="0" y="0" width="132" height="96" rx="13" fill="url(#admCardGlass)" stroke="#EAFFF9" strokeOpacity="0.72" strokeWidth="1.4"/>
    <circle cx="14" cy="13" r="2.7" fill="#0F6B64" fillOpacity="0.45"/>
    <circle cx="23" cy="13" r="2.7" fill="#0F6B64" fillOpacity="0.32"/>
    <circle cx="32" cy="13" r="2.7" fill="#0F6B64" fillOpacity="0.22"/>
    <rect x="12" y="23" width="108" height="44" rx="7" fill="#177A72" fillOpacity="0.48"/>
    <polygon points="60,36 60,54 76,45" fill="#FFFFFF" fillOpacity="0.95"/>
    <rect x="12" y="74" width="66" height="5.5" rx="2.7" fill="#0E5E5C" fillOpacity="0.32"/>
    <rect x="12" y="83" width="46" height="4.5" rx="2.2" fill="#0E5E5C" fillOpacity="0.22"/>
   </g>

   {/* Floating + badge */}
   <g transform="translate(178 86)">
    <rect x="0" y="0" width="52" height="52" rx="14" fill="url(#admPlusBadge)" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.5"/>
    <path d="M26 15v22M15 26h22" stroke="#0A665E" strokeWidth="4.2" strokeLinecap="round"/>
   </g>
  </svg>
 );
}

export default function AdminClassPage(){
 const id=useParams<{classId:string}>().classId;
 const [mode,setMode]=useState<Mode>('checking'),[token,setToken]=useState('');
 const [authRetry,setAuthRetry]=useState(0);
 const [allowed,setAllowed]=useState(false),[busy,setBusy]=useState(false);
 const [name,setName]=useState('TrainLive'),[batch,setBatch]=useState(''),[date,setDate]=useState('');
 const [clientName,setClientName]=useState('');
 const [trainingTitle,setTrainingTitle]=useState('');
 const [trainingSubtitle,setTrainingSubtitle]=useState(DEFAULT_TRAINING_SUBTITLE);
 const [themePreset,setThemePreset]=useState<ThemePresetId>('teal');
 const [currentClient,setCurrentClient]=useState('');
 const [currentTitle,setCurrentTitle]=useState('');
 const [currentSubtitle,setCurrentSubtitle]=useState(DEFAULT_TRAINING_SUBTITLE);
 const [currentTheme,setCurrentTheme]=useState<ThemePresetId>('teal');
 const [brandingSaved,setBrandingSaved]=useState(false);
 const [showCurrentTheme,setShowCurrentTheme]=useState(false);
 const [showNewTheme,setShowNewTheme]=useState(false);
 const [error,setError]=useState(''),[created,setCreated]=useState<NewClass|null>(null);
 const [copied,setCopied]=useState<'code'|'link'|null>(null);
 const access=mode==='sso_ready'||(mode==='manual'&&Boolean(token));
 const authHeaders=():Record<string,string>=>mode==='manual'&&token?{Authorization:'Bearer '+token}:{};

 useEffect(()=>{
  let active=true;
  setMode('checking');
  if(!isFullClassId(id)){
   setMode('invalid_class');
   return()=>{active=false};
  }
  fetch('/api/auth/staff/status?classId='+encodeURIComponent(id),{cache:'no-store'})
   .then(async r=>{
    if(r.status===400)return {invalidClass:true};
    if(!r.ok)throw Error('Login unavailable');
    return r.json();
   })
   .then(s=>{if(active)setMode(s.invalidClass?'invalid_class':
    s.authenticated?'sso_ready':s.configured?'sso_login':s.manualAllowed?'manual':'blocked')})
   .catch(()=>{if(active)setMode('unavailable')});
  return()=>{active=false};
 },[id,authRetry]);

 useEffect(()=>{
  if(!access){setAllowed(false);return;}
  let active=true;
  fetch('/api/class/'+id+'/admin',{headers:authHeaders(),cache:'no-store'})
   .then(async r=>{if(!r.ok)throw Error('Tidak memiliki hak admin');return r.json()})
   .then(x=>{
    if(active){
     setAllowed(x.canCreate===true);
     if(x.branding){
      const sub=x.branding.trainingSubtitle||DEFAULT_TRAINING_SUBTITLE;
      const preset=normalizeThemePreset(x.branding.themePreset);
      setCurrentClient(x.branding.clientName);
      setCurrentTitle(x.branding.trainingTitle);
      setCurrentSubtitle(sub);
      setCurrentTheme(preset);
      setClientName(x.branding.clientName);
      setTrainingTitle(x.branding.trainingTitle);
      setTrainingSubtitle(sub);
      setThemePreset(preset);
     }
    }
   })
   .catch(()=>{if(active)setAllowed(false)});
  return()=>{active=false};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[id,mode,token,access]);

 async function save(event:FormEvent){
  event.preventDefault();
  if(!allowed)return;
  setBusy(true);setError('');setCreated(null);setCopied(null);
  try{
   const r=await fetch('/api/class/'+id+'/admin',{
    method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({name,batch,date,clientName,trainingTitle,trainingSubtitle,themePreset})
   });
   const x=await r.json();
   if(!r.ok)throw Error(x.error||'Gagal membuat kelas');
   setCreated(x as NewClass);
  }catch(e){setError(e instanceof Error?e.message:'Kesalahan membuat kelas');}
  finally{setBusy(false)}
 }

 async function saveExistingBranding(event:FormEvent){
  event.preventDefault();
  if(!allowed||busy)return;
  setBusy(true);setError('');setBrandingSaved(false);
  try{
   const r=await fetch('/api/class/'+id+'/admin',{
    method:'PUT',headers:{...authHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({clientName:currentClient,trainingTitle:currentTitle,trainingSubtitle:currentSubtitle,themePreset:currentTheme})
   });
   const x=await r.json();
   if(!r.ok)throw Error(x.error||'Gagal menyimpan tema training');
   setBrandingSaved(true);
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan tema training');}
  finally{setBusy(false)}
 }

 async function copyText(value:string,kind:'code'|'link'){
  try{await navigator.clipboard.writeText(value);setCopied(kind);setError('')}
  catch{setError('Tidak dapat menyalin otomatis. Silakan salin kode secara manual.')}
 }

 const activeStep=copied?3:created?2:1;

 return (
  <main className="adm-page" data-tl-theme={currentTheme}>
   {/* Dark Top Navigation Bar */}
   <header className="adm-topbar">
    <div className="adm-topbar-inner">
     <a href="/" className="adm-brand gap-2.5">
      <BrandLogoMark size="sm" />
      <span className="adm-brand-word">Train<span className="adm-brand-accent">Live</span></span>
      <span className="adm-brand-role">Administrator</span>
     </a>
     <div className="flex flex-wrap items-center gap-2.5">
      {access&&allowed&&<a className="adm-nav-lms" href={'/host/'+id+'/enterprise'}>Enterprise Workspace</a>}
      {access&&allowed&&<a className="adm-nav-lms" href={'/host/'+id+'/organization'}>Organization Management</a>}
      {access&&allowed&&<a className="adm-nav-lms" href={'/host/'+id+'/employees'}>User Management</a>}
      {access&&allowed&&<a className="adm-nav-lms" href={'/host/'+id+'/flow'}>Class Flow Builder</a>}
      {LMS_ENABLED&&(
       <a className="adm-nav-lms" href={'/host/'+id+'/lms'}>
        <span>LMS Course Builder</span>
        <svg className="h-3.5 w-3.5 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
       </a>
      )}
      <a className="adm-nav-back" href={'/host/'+id}>
       <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
       <span>Kembali ke kelas</span>
      </a>
     </div>
    </div>
   </header>

   <div className="adm-container">
    {/* Dark Teal-Navy Hero Banner */}
    <section className="adm-hero" aria-labelledby="create-title">
     <div className="adm-hero-copy">
      <p className="adm-hero-eyebrow"><span aria-hidden="true">✦</span> CLASS MANAGEMENT / NEW BATCH</p>
      <h1 id="create-title">Buat kelas <span>training baru</span></h1>
      <p>Buat sesi training baru dari materi yang telah dipublikasikan. Sesi ini menggunakan konten yang sama, tanpa mengubah materi aslinya.</p>
      <div className="adm-hero-checks">
       <span className="adm-hero-check">
        <span className="adm-hero-check-dot" aria-hidden="true">
         <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
        <span>Kelas baru</span>
       </span>
       <span className="adm-hero-sep" aria-hidden="true"/>
       <span className="adm-hero-check">
        <span className="adm-hero-check-dot" aria-hidden="true">
         <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
        <span>Kode akses unik</span>
       </span>
       <span className="adm-hero-sep" aria-hidden="true"/>
       <span className="adm-hero-check">
        <span className="adm-hero-check-dot" aria-hidden="true">
         <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
        <span>Data peserta tetap terpisah</span>
       </span>
      </div>
     </div>
     <div className="adm-hero-art">
      <HeroBatchIllustration/>
     </div>
    </section>

    {/* Centered 3-Step Horizontal Flow */}
    <div className="adm-steps" aria-label="Alur pembuatan kelas">
     <span className={'adm-step '+(activeStep===1?'is-active':'is-done')}>
      <span className="adm-step-num">{activeStep>1?'✓':'1'}</span>
      <span>Isi detail kelas</span>
     </span>
     <span className="adm-step-line" aria-hidden="true"/>
     <span className={'adm-step '+(activeStep===2?'is-active':activeStep>2?'is-done':'')}>
      <span className="adm-step-num">{activeStep>2?'✓':'2'}</span>
      <span>Dapatkan kode</span>
     </span>
     <span className="adm-step-line" aria-hidden="true"/>
     <span className={'adm-step '+(activeStep===3?'is-active':'')}>
      <span className="adm-step-num">3</span>
      <span>Bagikan ke peserta</span>
     </span>
    </div>

    {/* Auth / Permission / Error Banners */}
    <div className="space-y-4">
     {mode==='checking'&&<div role="status" className="adm-card text-sm font-semibold text-slate-700">Memeriksa akses administrator…</div>}
     {mode==='invalid_class'&&<div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Tautan kelas sumber tidak lengkap. Buka halaman ini melalui konsol kelas dengan ID lengkap, bukan kode 8 karakter.</div>}
     {mode==='unavailable'&&<div role="alert" className="adm-card text-sm text-slate-800">Tidak dapat memeriksa status login. <button type="button" className="ml-2 font-bold text-[#0a796a] underline" onClick={()=>setAuthRetry(n=>n+1)}>Coba lagi</button></div>}
     {mode==='blocked'&&<div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">SSO/MFA belum disiapkan. Aksi admin dinonaktifkan.</div>}
     {mode==='sso_login'&&(
      <div className="adm-card flex flex-wrap items-center justify-between gap-4">
       <div>
        <h2 className="text-base font-extrabold text-slate-900">Autentikasi Administrator Diperlukan</h2>
        <p className="mt-1 text-xs text-slate-600">Masuk melalui SSO + MFA untuk mengelola identitas kelas dan membuat batch baru.</p>
       </div>
       <a className="adm-btn-primary" href={'/api/auth/staff/start?classId='+encodeURIComponent(id)}>Masuk SSO + MFA</a>
      </div>
     )}
     {mode==='manual'&&(
      <div className="adm-card max-w-md border-amber-200 bg-amber-50/75">
       <label htmlFor="staff-token" className="adm-label">Token staf — hanya staging</label>
       <input id="staff-token" type="password" className="adm-input" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} placeholder="Masukkan token staf staging"/>
      </div>
     )}
     {access&&!allowed&&<div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Hak Super Admin belum diberikan untuk kelas sumber ini. Trainer tetap dapat mengubah tema training melalui Konsol Kelas.</div>}
     {error&&<div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">{error}</div>}
    </div>

    {/* Card 1: Identitas kelas saat ini */}
    {access&&allowed&&(
     <form className="adm-card mt-4 space-y-4" onSubmit={saveExistingBranding} aria-labelledby="branding-settings-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
       <div className="adm-card-head mb-0">
        <span className="adm-card-icon" aria-hidden="true">
         <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>
        </span>
        <div>
         <h2 id="branding-settings-title" className="adm-card-title">Identitas kelas saat ini</h2>
         <p className="adm-card-sub">Nama klien dan judul training kelas ini dapat diperbarui tanpa mengubah konten ataupun kelas lain.</p>
        </div>
       </div>
       <button type="button" onClick={()=>setShowCurrentTheme(v=>!v)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6e5e8] bg-[#f7fbfb] px-3 py-1.5 text-xs font-bold text-[#1d4254] hover:bg-[#edf7f5]" aria-expanded={showCurrentTheme}>
        <span>Tema &amp; palet warna</span>
        <svg className={'h-3.5 w-3.5 transition-transform '+(showCurrentTheme?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
       </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
       <div>
        <label htmlFor="current-client" className="adm-label">Nama klien<span className="adm-label-req">*</span></label>
        <input id="current-client" className="adm-input" required minLength={2} maxLength={160} value={currentClient} onChange={e=>{setCurrentClient(e.target.value);setBrandingSaved(false)}} placeholder="Contoh: PT Bank Pembangunan Daerah Sulawesi Tengah"/>
       </div>
       <div>
        <label htmlFor="current-title" className="adm-label">Judul training<span className="adm-label-req">*</span></label>
        <input id="current-title" className="adm-input" required minLength={3} maxLength={160} value={currentTitle} onChange={e=>{setCurrentTitle(e.target.value);setBrandingSaved(false)}} placeholder="Contoh: Customer Trust Challenge"/>
       </div>
      </div>

      {showCurrentTheme&&(
       <div className="space-y-4 rounded-xl border border-[#e2eef0] bg-[#f8fbfc] p-4">
        <div>
         <span className="adm-label">Template cepat tema</span>
         <div className="trainer-template-chips">
          {TRAINING_THEME_TEMPLATES.map(tpl=>(
           <button key={tpl.id} type="button" className="trainer-template-chip" onClick={()=>{setCurrentTitle(tpl.trainingTitle);setCurrentSubtitle(tpl.trainingSubtitle);setCurrentTheme(tpl.themePreset);setBrandingSaved(false);}}>
            {tpl.label}
           </button>
          ))}
         </div>
        </div>
        <div>
         <label htmlFor="current-subtitle" className="adm-label">Subtema / tagline ruang peserta<span className="adm-label-req">*</span></label>
         <input id="current-subtitle" className="adm-input" required minLength={3} maxLength={240} value={currentSubtitle} onChange={e=>{setCurrentSubtitle(e.target.value);setBrandingSaved(false)}}/>
        </div>
        <div>
         <span className="adm-label">Palet warna tema visual</span>
         <div className="trainer-theme-swatches">
          {THEME_PRESETS.map(p=>(
           <button key={p.id} type="button" className={'trainer-theme-swatch '+(currentTheme===p.id?'is-selected':'')} onClick={()=>{setCurrentTheme(p.id);setBrandingSaved(false);}}>
            <span className="trainer-swatch-dots" aria-hidden="true"><span style={{background:p.swatchDark}}/><span style={{background:p.swatchPrimary}}/><span style={{background:p.swatchAccent}}/></span>
            <span className="trainer-swatch-copy"><strong>{p.name}</strong><small>{p.description}</small></span>
           </button>
          ))}
         </div>
        </div>
       </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
       <button type="submit" disabled={busy||!allowed} className="adm-btn-primary">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
        <span>{busy?'Menyimpan…':'Simpan identitas kelas'}</span>
       </button>
       {brandingSaved&&<p role="status" className="text-xs font-bold text-[#0a796a]">✓ Tersimpan. Tampilan peserta diperbarui otomatis.</p>}
      </div>
     </form>
    )}

    {/* Middle 2-Column Section: Informasi kelas + Siap untuk sesi berikutnya? */}
    <div className="adm-middle-grid">
     {/* Left: Informasi kelas */}
     <form className="adm-card space-y-4" onSubmit={save} aria-labelledby="new-class-title">
      <div className="adm-card-head">
       <span className="adm-card-icon" aria-hidden="true">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
       </span>
       <div>
        <h2 id="new-class-title" className="adm-card-title">Informasi kelas</h2>
        <p className="adm-card-sub">Lengkapi detail batch dan tanggal pelaksanaan.</p>
       </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
       <div className="sm:col-span-2">
        <label htmlFor="name" className="adm-label">Nama kelas<span className="adm-label-req">*</span></label>
        <input id="name" className="adm-input" required minLength={3} maxLength={160} value={name} onChange={e=>setName(e.target.value)} placeholder="Contoh: Customer Trust Challenge — Cabang Palu & Donggala"/>
       </div>

       <div>
        <label htmlFor="clientName" className="adm-label">Nama klien<span className="adm-label-req">*</span></label>
        <input id="clientName" className="adm-input" required minLength={2} maxLength={160} value={clientName} onChange={e=>setClientName(e.target.value)} placeholder="Contoh: PT Bank ABC"/>
       </div>

       <div>
        <label htmlFor="trainingTitle" className="adm-label">Judul training<span className="adm-label-req">*</span></label>
        <input id="trainingTitle" className="adm-input" required minLength={3} maxLength={160} value={trainingTitle} onChange={e=>setTrainingTitle(e.target.value)} placeholder="Contoh: Customer Trust Challenge"/>
       </div>

       <div>
        <label htmlFor="batch" className="adm-label">Kode batch<span className="adm-label-req">*</span></label>
        <input id="batch" className="adm-input" required maxLength={32} pattern="[A-Za-z0-9_-]{1,32}" placeholder="BATCH-02" value={batch} onChange={e=>setBatch(e.target.value)}/>
       </div>

       <div>
        <label htmlFor="date" className="adm-label">Tanggal kelas (WITA)<span className="adm-label-req">*</span></label>
        <input id="date" type="date" className="adm-input" required value={date} onChange={e=>setDate(e.target.value)}/>
       </div>
      </div>

      {/* Optional collapsible theme controls for the new batch */}
      <div>
       <button type="button" onClick={()=>setShowNewTheme(v=>!v)} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0a796a] hover:underline" aria-expanded={showNewTheme}>
        <span>{showNewTheme?'Sembunyikan pengaturan subtema & palet tema':'Atur subtema & palet tema kelas baru (opsional)'}</span>
        <svg className={'h-3.5 w-3.5 transition-transform '+(showNewTheme?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
       </button>
       {showNewTheme&&(
        <div className="mt-2.5 grid gap-3 rounded-xl border border-[#e2eef0] bg-[#f8fbfc] p-3.5">
         <div>
          <label htmlFor="trainingSubtitle" className="adm-label">Subtema / tagline<span className="adm-label-req">*</span></label>
          <input id="trainingSubtitle" className="adm-input" required minLength={3} maxLength={240} value={trainingSubtitle} onChange={e=>setTrainingSubtitle(e.target.value)} placeholder="Kalimat pembuka ruang kelas peserta"/>
         </div>
         <div>
          <label htmlFor="themePreset" className="adm-label">Palet tema visual<span className="adm-label-req">*</span></label>
          <select id="themePreset" className="adm-select" value={themePreset} onChange={e=>setThemePreset(normalizeThemePreset(e.target.value))}>
           {THEME_PRESETS.map(p=><option key={p.id} value={p.id}>{p.name} — {p.description}</option>)}
          </select>
         </div>
        </div>
       )}
      </div>

      <div className="adm-info-hint">
       <svg className="mt-0.5 h-4 w-4 shrink-0 text-[#49707d]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
       <span>Jadwal 09.00–16.00 WITA. Kode peserta berlaku dari satu hari sebelum hingga satu hari setelah kelas.</span>
      </div>

      <div className="pt-0.5">
       <button type="submit" disabled={!allowed||busy} className="adm-btn-primary">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
        <span>{busy?'Menyimpan…':'Buat kelas dan kode peserta'}</span>
        <span aria-hidden="true">→</span>
       </button>
      </div>
     </form>

     {/* Right: Siap untuk sesi berikutnya? */}
     <aside className="adm-card flex flex-col justify-between" aria-label="Informasi pembuatan kelas">
      <div>
       <div className="adm-card-head mb-3">
        <span className="adm-card-icon" aria-hidden="true">
         <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4.5 13.5H11L10 22l9.5-12H13l0-8Z"/></svg>
        </span>
        <div className="flex items-center pt-1.5">
         <h2 className="adm-card-title">Siap untuk sesi berikutnya?</h2>
        </div>
       </div>

       <p className="text-xs leading-relaxed text-[#5c7585]">
        Materi yang sudah dipublikasikan di kelas sumber akan tersedia pada kelas baru.
       </p>

       <div className="mt-5 space-y-4">
        <div className="adm-help-feature">
         <span className="adm-help-badge" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="13" y2="16"/></svg>
         </span>
         <div>
          <h3>Yang ikut disalin</h3>
          <p>Aktivitas dan materi terpublikasi, termasuk kuis serta polling yang tersedia.</p>
         </div>
        </div>

        <div className="adm-help-feature">
         <span className="adm-help-badge" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
         </span>
         <div>
          <h3>Yang tetap terpisah</h3>
          <p>Daftar peserta, respons, skor, dan riwayat aktivitas dari kelas sebelumnya.</p>
         </div>
        </div>
       </div>
      </div>

      <div className="adm-help-schedule">
       <svg className="h-5 w-5 shrink-0 text-[#0a796a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
       <div>
        <strong>09.00–16.00 WITA</strong>
        <span>Kode berlaku H-1 sampai H+1</span>
       </div>
      </div>
     </aside>
    </div>

    {/* Full-Width Success Card: CLASS READY */}
    {created&&(
     <section aria-live="polite" className="adm-success-card" aria-labelledby="create-success-title">
      <div className="adm-success-head">
       <span className="adm-success-check" aria-hidden="true">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
       </span>
       <div>
        <p className="adm-success-kicker">CLASS READY</p>
        <h2 id="create-success-title">Kelas berhasil dibuat!</h2>
       </div>
      </div>

      <div className="mt-3.5 sm:pl-[58px]">
       <p className="text-sm font-extrabold text-[#0b2338]">{created.trainingTitle} · {created.clientName}</p>
       <p className="mt-1 text-xs font-medium text-[#5a7484]">{created.name} · Batch {created.batch} · {created.date}</p>
      </div>

      <div className="adm-code-box">
       <div>
        <span className="adm-code-label">KODE AKSES PESERTA</span>
        <strong className="adm-code-value font-mono" aria-label={'Kode peserta '+created.joinCode}>{created.joinCode}</strong>
       </div>
       <button type="button" className="adm-btn-secondary" onClick={()=>void copyText(created.joinCode,'code')}>
        <svg className="h-4 w-4 text-[#0a796a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        <span>{copied==='code'?'✓ Kode tersalin':'Salin kode'}</span>
       </button>
      </div>

      <p className="mt-3.5 text-xs leading-relaxed text-[#587282]">
       Kapasitas {created.capacity} peserta. Kelas baru tidak membawa data peserta, jawaban, atau skor dari kelas sumber.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
       <a className="adm-btn-primary" href={'/host/'+created.classId}>
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
        <span>Buka konsol kelas</span>
        <span aria-hidden="true">→</span>
       </a>
       <button type="button" className="adm-btn-secondary" onClick={()=>void copyText(window.location.origin+'/?code='+encodeURIComponent(created.joinCode),'link')}>
        <svg className="h-4 w-4 text-[#0a796a]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
        <span>{copied==='link'?'✓ Tautan tersalin':'Salin tautan peserta'}</span>
       </button>
      </div>
     </section>
    )}
   </div>
  </main>
 );
}
