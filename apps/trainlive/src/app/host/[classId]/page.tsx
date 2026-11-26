'use client';
import {EnterpriseNavigation} from '@/components/enterprise-permissions';

import {useParams} from 'next/navigation';
import {useEffect,useState,type FormEvent} from 'react';
import {LMS_ENABLED} from '@/lib/lms-flags';
import {BrandLogoMark} from '@/components/BrandLogo';
import {DEFAULT_TRAINING_SUBTITLE,THEME_PRESETS,TRAINING_THEME_TEMPLATES,normalizeThemePreset,type ClassThemeBranding,type ThemePresetId} from '@/lib/themes';

type Item={id:string;item_key:string;state:string;type:string;module_no:number;slide_ref:number|null;payload:{title?:string;prompt?:string}};
type Score={participant_id:string;display_name:string;unit:string;points:number;rank_no:number};
type ChatMessage={id:string;body:string;display_name:string;hidden:boolean;read_aloud:boolean;created_at:string};
type LoginMode='checking'|'sso_login'|'sso_ready'|'manual'|'blocked'|'invalid_class'|'unavailable';
const isFullClassId=(value:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const getInitials=(name:string)=>name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(p=>p[0].toLocaleUpperCase('id-ID')).join('')||'P';

function HostConsoleIllustration(){
 return (
  <svg viewBox="0 0 280 155" className="h-[146px] w-[264px] shrink-0" aria-hidden="true">
   <defs>
    <linearGradient id="hcScr" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#65ECD4"/>
     <stop offset="100%" stopColor="#0E8879"/>
    </linearGradient>
    <linearGradient id="hcLeaf" x1="0" y1="1" x2="1" y2="0">
     <stop offset="0%" stopColor="#17987E"/>
     <stop offset="100%" stopColor="#B8F7C6"/>
    </linearGradient>
   </defs>
   <ellipse cx="145" cy="138" rx="115" ry="12" fill="#042936" fillOpacity="0.5"/>
   {/* Spark rays */}
   <g stroke="#F5DC6B" strokeWidth="2.6" strokeLinecap="round" opacity="0.9">
    <line x1="62" y1="30" x2="73" y2="42"/>
    <line x1="78" y1="18" x2="82" y2="33"/>
    <line x1="52" y1="48" x2="66" y2="51"/>
   </g>
   {/* Right leaves */}
   <path d="M214 128 C230 100, 248 78, 266 72 C258 98, 240 120, 214 128 Z" fill="url(#hcLeaf)"/>
   <path d="M220 130 C236 118, 254 114, 270 116 C256 128, 238 134, 220 130 Z" fill="#59D6B6" opacity="0.85"/>
   {/* Laptop */}
   <g transform="translate(88 26)">
    <rect x="0" y="0" width="136" height="86" rx="9" fill="#17324A" stroke="#7BA6C5" strokeWidth="1.5"/>
    <rect x="6" y="6" width="124" height="74" rx="4.5" fill="#EFFAF8"/>
    <rect x="6" y="6" width="124" height="10" rx="3.5" fill="#0F8B7A"/>
    <circle cx="13" cy="11" r="1.8" fill="#B5F8EB"/>
    <circle cx="19" cy="11" r="1.8" fill="#B5F8EB" fillOpacity="0.65"/>
    <rect x="13" y="23" width="60" height="50" rx="5" fill="url(#hcScr)"/>
    <polygon points="38,40 38,56 52,48" fill="#FFFFFF"/>
    {[24,41,58].map(y=>(
     <g key={y}>
      <rect x="81" y={y+1} width="10" height="10" rx="2.5" fill="#118E7C"/>
      <polyline points={`83.5,${y+6} 85.2,${y+8} 88.5,${y+4}`} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round"/>
      <rect x="95" y={y+2.5} width="28" height="3.2" rx="1.6" fill="#8BB9B4"/>
      <rect x="95" y={y+8} width="20" height="2.6" rx="1.3" fill="#B5D3D0"/>
     </g>
    ))}
   </g>
   {/* Headset over top-right */}
   <g transform="translate(184 8)">
    <path d="M8 38 C8 14, 52 14, 52 38" fill="none" stroke="#64E7D1" strokeWidth="5.5" strokeLinecap="round"/>
    <rect x="1" y="34" width="14" height="24" rx="6" fill="#0D475B" stroke="#78EFD9" strokeWidth="1.4"/>
    <rect x="45" y="34" width="14" height="24" rx="6" fill="#0D475B" stroke="#78EFD9" strokeWidth="1.4"/>
    <path d="M52 56 C52 70, 38 74, 24 72" fill="none" stroke="#78EFD9" strokeWidth="2.5" strokeLinecap="round"/>
    <circle cx="22" cy="72" r="3.2" fill="#0D475B" stroke="#78EFD9" strokeWidth="1.4"/>
   </g>
   {/* Keyboard base */}
   <path d="M70 112 L226 112 L208 130 L52 130 Z" fill="#D5E7F0"/>
   <path d="M52 130 L208 130 L208 134 L52 134 Z" fill="#8EACC0"/>
   {/* Stacked books left */}
   <g transform="translate(22 92)">
    <path d="M0 16 L46 8 L80 20 L34 30 Z" fill="#F2BE42"/>
    <path d="M0 16 L34 30 L34 40 L0 26 Z" fill="#C68716"/>
    <path d="M34 30 L80 20 L80 29 L34 40 Z" fill="#FFF7DF"/>
    <path d="M6 6 L52 -2 L82 9 L36 18 Z" fill="#1AA686"/>
    <path d="M6 6 L36 18 L36 28 L6 16 Z" fill="#0D755E"/>
    <path d="M36 18 L82 9 L82 18 L36 28 Z" fill="#E8FFF8"/>
   </g>
  </svg>
 );
}

export default function HostPage(){
 const id=useParams<{classId:string}>().classId;
 const [token,setToken]=useState(''),[items,setItems]=useState<Item[]>([]),[score,setScore]=useState<Score[]>([]);
 const [messages,setMessages]=useState<ChatMessage[]>([]);
 const [classStatus,setClassStatus]=useState<'scheduled'|'live'|'closed'|'archived'|null>(null);
 const [role,setRole]=useState<'facilitator'|'cohost'|'observer'|null>(null);
 const [canCreateClass,setCanCreateClass]=useState(false);
 const canManage=Boolean(role&&role!=='observer');
 const [active,setActive]=useState<string|null>(null),[selectedItem,setSelectedItem]=useState<string|null>(null);
 const [search,setSearch]=useState(''),[filter,setFilter]=useState<'all'|'idle'|'open'|'finished'>('all');
 const [results,setResults]=useState<{answered:number;joined:number;counts:{choice:string;count:number}[]}|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [branding,setBranding]=useState<Partial<ClassThemeBranding>|null>(null);
 const [themeOpen,setThemeOpen]=useState(false),[themeHydrated,setThemeHydrated]=useState(false);
 const [themeClient,setThemeClient]=useState(''),[themeTitle,setThemeTitle]=useState('');
 const [themeSubtitle,setThemeSubtitle]=useState(DEFAULT_TRAINING_SUBTITLE);
 const [themePreset,setThemePreset]=useState<ThemePresetId>('teal');
 const [themeBusy,setThemeBusy]=useState(false),[themeNotice,setThemeNotice]=useState('');
 const [loginMode,setLoginMode]=useState<LoginMode>('checking');
 const [authRetry,setAuthRetry]=useState(0);
 const [ssoCheck,setSsoCheck]=useState<'idle'|'checking'|'provider_reachable'|'configuration_required'|'provider_unreachable'|'origin_mismatch'|'invalid_class'|'error'>('idle');
 const [menuOpen,setMenuOpen]=useState(false);

 const access=loginMode==='sso_ready'||(loginMode==='manual'&&Boolean(token));
 const authHeaders=():Record<string,string>=>loginMode==='manual'&&token?{Authorization:'Bearer '+token}:{};

 useEffect(()=>{
  if(!access){setCanCreateClass(false);return}
  let mounted=true;
  fetch('/api/class/'+id+'/admin',{headers:authHeaders(),cache:'no-store'})
   .then(async r=>r.ok?await r.json():{canCreate:false})
   .then(s=>{if(mounted)setCanCreateClass(s.canCreate===true)})
   .catch(()=>{if(mounted)setCanCreateClass(false)});
  return()=>{mounted=false};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[access,token,id,loginMode]);

 useEffect(()=>{
  let mounted=true;
  setLoginMode('checking');
  if(!isFullClassId(id)){
   setLoginMode('invalid_class');
   return()=>{mounted=false};
  }
  fetch('/api/auth/staff/status?classId='+encodeURIComponent(id),{cache:'no-store'})
   .then(async r=>{
    if(r.status===400)return {invalidClass:true};
    if(!r.ok)throw Error('status unavailable');
    return r.json();
   })
   .then(s=>{if(mounted)setLoginMode(s.invalidClass?'invalid_class':
    s.authenticated?'sso_ready':s.configured?'sso_login':s.manualAllowed?'manual':'blocked')})
   .catch(()=>{if(mounted)setLoginMode('unavailable')});
  return()=>{mounted=false};
 },[id,authRetry]);

 async function checkSSO(){
  setSsoCheck('checking');
  try{
   const r=await fetch('/api/auth/staff/check?classId='+encodeURIComponent(id),{cache:'no-store'});
   const result=await r.json() as {status?:string};
   const status=result.status;
   if(status==='provider_reachable'||status==='configuration_required'||status==='provider_unreachable'||
      status==='origin_mismatch'||status==='invalid_class'){
    setSsoCheck(status);
    if(status==='provider_reachable')setAuthRetry(n=>n+1);
   }else setSsoCheck('error');
  }catch{setSsoCheck('error')}
 }

 async function logout(){
  await fetch('/api/auth/staff/logout',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({classId:id})}).catch(()=>{});
  window.location.assign('/host/'+id);
 }

 async function refresh(){
  if(!access)return;
  try{
   const headers=authHeaders();
   const [a,b,chat,capabilities,lifecycle]=await Promise.all([
    fetch('/api/class/'+id+'/items',{headers,cache:'no-store'}),
    fetch('/api/class/'+id+'/leaderboard',{headers,cache:'no-store'}),
    fetch('/api/class/'+id+'/chat',{headers,cache:'no-store'}),
    fetch('/api/class/'+id+'/capabilities',{headers,cache:'no-store'}),
    fetch('/api/class/'+id+'/lifecycle',{headers,cache:'no-store'})
   ]);
   if(lifecycle.ok)setClassStatus((await lifecycle.json()).status);
   else setClassStatus(null);
   if(capabilities.ok)setRole((await capabilities.json()).role);
   else setRole(null);
   if(!a.ok)throw Error('Token staf ditolak atau tidak ditugaskan pada kelas ini.');
   const ia=await a.json(),lb=b.ok?await b.json():{top:[]};
   setItems(ia.items);setScore(lb.top||[]);setError('');
   if(ia.branding){
    setBranding(ia.branding);
    if(!themeHydrated){
     setThemeClient(ia.branding.clientName||'');
     setThemeTitle(ia.branding.trainingTitle||'');
     setThemeSubtitle(ia.branding.trainingSubtitle||DEFAULT_TRAINING_SUBTITLE);
     setThemePreset(normalizeThemePreset(ia.branding.themePreset));
     setThemeHydrated(true);
    }
   }
   if(chat.ok)setMessages((await chat.json()).messages||[]);
   const all=ia.items as Item[];
   const inspected=all.find(x=>x.id===selectedItem) || all.find(x=>x.state==='open') ||
    [...all].reverse().find(x=>x.state==='closed'||x.state==='revealed');
   setActive(inspected?.id||null);
   if(inspected){
    const res=await fetch('/api/class/'+id+'/results?itemId='+inspected.id,{headers,cache:'no-store'});
    setResults(res.ok?await res.json():null);
   }else setResults(null);
  }catch(e){setError(e instanceof Error?e.message:'Gagal mengambil data');}
 }

 useEffect(()=>{
  if(!access)return;
  void refresh();
  const interval=setInterval(()=>void refresh(),3000);
  return()=>clearInterval(interval);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[token,id,access,selectedItem]);

 async function changeClass(action:'start'|'close'){
  if(!access||!canManage)return;
  if(action==='close'&&!window.confirm('Tutup kelas secara permanen? Setelah ditutup, aktivitas tidak bisa dibuka lagi.'))return;
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/class/'+id+'/lifecycle',{method:'POST',
    headers:{...authHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({action})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Gagal mengubah status kelas');
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'Gagal memperbarui kelas')}
  finally{setBusy(false)}
 }

 async function act(itemId:string,action:'open'|'close'|'reveal'){
  if(!access||!canManage)return;setBusy(true);
  try{
   const res=await fetch('/api/class/'+id+'/action',{method:'POST',
    headers:{...authHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({itemId,action})});
   const j=await res.json();if(!res.ok)throw Error(j.error||'Gagal mengubah status');
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan');}
  finally{setBusy(false)}
 }

 async function moderate(messageId:string,action:'read_aloud'|'hide'|'unhide'){
  if(!access||!canManage)return;setBusy(true);setError('');
  try{
   const r=await fetch('/api/class/'+id+'/chat',{method:'POST',
    headers:{...authHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({messageId,action})});
   const j=await r.json();if(!r.ok)throw Error(j.error||'Moderasi gagal');
   await refresh();
  }catch(e){setError(e instanceof Error?e.message:'Moderasi gagal')}
  finally{setBusy(false)}
 }

 async function saveTheme(event:FormEvent){
  event.preventDefault();
  if(!access||!canManage||themeBusy)return;
  setThemeBusy(true);setThemeNotice('');setError('');
  try{
   const r=await fetch('/api/class/'+id+'/theme',{method:'PUT',
    headers:{...authHeaders(),'Content-Type':'application/json'},
    body:JSON.stringify({clientName:themeClient,trainingTitle:themeTitle,trainingSubtitle:themeSubtitle,themePreset})});
   const j=await r.json();
   if(!r.ok)throw Error(j.error||'Gagal menyimpan tema training');
   setBranding({clientName:j.clientName,trainingTitle:j.trainingTitle,trainingSubtitle:j.trainingSubtitle,themePreset:normalizeThemePreset(j.themePreset)});
   setThemeNotice('Tema training diperbarui. Tampilan peserta menyesuaikan otomatis.');
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan tema training');}
  finally{setThemeBusy(false);}
 }

 const openCount=items.filter(i=>i.state==='open').length;
 const joinedCount=results?.joined??score.length;
 const participationPct=results?.joined?Math.min(100,Math.round(100*results.answered/results.joined)):0;
 const filteredItems=items.filter(i=>
  (filter==='all'||(filter==='finished'?['closed','revealed'].includes(i.state):i.state===filter))&&
  [i.item_key,i.payload.title||'',i.payload.prompt||'',String(i.module_no)].join(' ').toLowerCase().includes(search.toLowerCase().trim())
 );
 const monitoredItem=items.find(i=>i.id===active);
 const maxChoiceCount=Math.max(1,...(results?.counts||[]).map(c=>c.count));

 return (
  <main className="hc-page trainlive-console facilitator-console pb-16" data-tl-theme={themePreset}>
   {/* Dark Topbar */}
   <header className="hc-topbar">
    <div className="mx-auto flex max-w-[1140px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7">
     <div className="flex items-center gap-3">
      <a href="/" aria-label="TrainLive — Beranda" className="inline-flex items-center gap-2.5 text-white no-underline">
       <BrandLogoMark size="sm" />
       <span className="text-lg font-extrabold tracking-[-.04em]">Train<span className="text-[#5eead4]">Live</span></span>
      </a>
      <span className="hidden border-l border-white/20 pl-3 text-xs font-medium text-[#b9d0de] sm:inline">Workspace Fasilitator</span>
     </div>

     <div className="relative flex items-center gap-2">
      <span className="hidden rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold text-[#c7ece6] sm:inline">Kelas {id.slice(0,8)}</span>
      <button type="button" onClick={()=>setMenuOpen(v=>!v)} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1.5 pr-3 text-xs font-bold text-white hover:bg-white/15" aria-expanded={menuOpen}>
       <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15 text-[#79f0dc]" aria-hidden="true">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
       </span>
       <span>{role==='observer'?'Observer':role==='cohost'?'Co-host':'Fasilitator'}</span>
       <svg className="h-3.5 w-3.5 opacity-75" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      {menuOpen&&(
       <div className="lms-popover w-52 text-slate-800" role="menu">
        <a href={'/host/'+id+'/report'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Laporan &amp; Ekspor</a>
        {canCreateClass&&<a href={'/host/'+id+'/admin'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Manajemen Kelas (Admin)</a>}
        {access&&role&&<a href={'/host/'+id+'/live-monitor'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Live Session Monitor</a>}
        {access&&role&&<a href={'/host/'+id+'/assessment-overview'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Learning Effectiveness</a>}
        {access&&role&&<a href={'/host/'+id+'/gamification-overview'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Engagement &amp; Rewards</a>}
        {access&&role&&<a href={'/host/'+id+'/attendance-overview'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Attendance Overview</a>}
        {access&&canManage&&<a href={'/host/'+id+'/worksheet-review'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Worksheet Review</a>}
        {access&&canManage&&<a href={'/host/'+id+'/certificates'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Certificate Register</a>}
        {access&&role&&<a href={'/host/'+id+'/training-evaluation'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Training Evaluation</a>}
        <EnterpriseNavigation classId={id}/>
        {LMS_ENABLED&&<a href={'/host/'+id+'/lms'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">LMS Course Builder</a>}
        {loginMode==='sso_ready'&&<button type="button" onClick={()=>void logout()} className="mt-1 block w-full rounded-lg border-t border-slate-100 px-2.5 pt-2 pb-1.5 text-left text-xs font-bold text-rose-700 hover:bg-rose-50">Keluar Sesi</button>}
       </div>
      )}
     </div>
    </div>
   </header>

   <div className="mx-auto max-w-[1140px] px-4 py-6 sm:px-7" onClick={()=>{if(menuOpen)setMenuOpen(false);}}>
    {/* Hero Banner */}
    <section className="hc-hero">
     <div className="relative z-10 max-w-lg">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6cead4]/25 bg-[#1da897]/20 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[.15em] text-[#96f7e5]">
       <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4"/></svg>
       <span>LIVE CLASS CONTROL</span>
      </span>
      <h1 className="mt-3 text-[clamp(26px,3.6vw,35px)] font-extrabold leading-[1.14] tracking-[-.035em] text-white">
       Konsol <span className="text-[#6cead4]">Fasilitator.</span>
      </h1>
      <p className="mt-2 text-xs leading-relaxed text-[#c9e5e5] sm:text-[13px]">
       Kelola sesi training, pantau partisipasi, dan respons peserta secara real-time dalam satu dashboard.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
       <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/20 px-3 py-1.5 text-[11.5px] font-bold text-[#e7fcf6]">
        <span aria-hidden="true" className={'facilitator-dot '+(classStatus==='live'?'is-live':'')}/>
        {classStatus==='live'?'Kelas sedang berlangsung':classStatus==='scheduled'?'Kelas siap dimulai':classStatus==='closed'?'Kelas telah selesai':classStatus==='archived'?'Kelas diarsipkan':'Menunggu koneksi kelas'}
       </span>
       <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11.5px] font-bold text-[#c7f4e8]">
        {role==='observer'?'Observer':role==='cohost'?'Co-host':role==='facilitator'?'Fasilitator':'Akses staf'}
       </span>
       {branding?.trainingTitle&&<span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11.5px] font-semibold text-[#d4f3ee]">{branding.trainingTitle}</span>}
      </div>
     </div>
     <div className="hidden md:block">
      <HostConsoleIllustration/>
     </div>
    </section>

    {/* Navigation Tabs + Optional Theme Toggle */}
    <div className="mt-4 mb-4 flex flex-wrap items-center justify-between gap-3">
     <nav aria-label="Menu fasilitator" className="flex flex-wrap items-center gap-2.5">
      <a aria-current="page" href={'/host/'+id} className="facilitator-navigation-link is-current">
       <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
       <span>Konsol Kelas</span>
      </a>
      <a href={'/host/'+id+'/report'} className="facilitator-navigation-link">
       <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 4v16h16M8 15l4-4 3 2 4-6"/></svg>
       <span>Laporan &amp; Ekspor</span>
      </a>
     </nav>

     {access&&canManage&&(
      <button type="button" className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d0e2e5] bg-white px-3.5 text-xs font-bold text-[#143a4d] hover:bg-[#eff9f6]" aria-expanded={themeOpen} onClick={()=>setThemeOpen(v=>!v)}>
       <svg className="h-4 w-4 text-[#0b7c6d]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z"/></svg>
       <span>{themeOpen?'Tutup Tema Training':'Tema Training'}</span>
      </button>
     )}
    </div>

    {/* Auth / Diagnostic States */}
    {loginMode==='checking'&&<p role="status" className="mb-4 rounded-xl border border-[#e0ecef] bg-white p-4 text-sm font-semibold">Memeriksa akses fasilitator…</p>}
    {loginMode==='invalid_class'&&<section role="alert" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
     <h2 className="text-lg font-extrabold">Tautan kelas tidak lengkap</h2>
     <p className="mt-2 text-sm leading-relaxed">Gunakan tautan fasilitator dengan ID kelas lengkap (36 karakter). Kode 8 karakter yang ditampilkan pada header hanya ringkasan, bukan alamat kelas.</p>
     <a href="/" className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-amber-300 bg-white px-4 text-sm font-bold text-amber-950">Kembali ke beranda TrainLive</a>
    </section>}
    {loginMode==='unavailable'&&<section role="alert" className="mb-4 rounded-2xl border border-slate-200 bg-white p-5 text-[#12384d]">
     <h2 className="text-lg font-extrabold">Status login belum dapat diperiksa</h2>
     <p className="mt-2 text-sm leading-relaxed text-slate-600">Koneksi ke layanan autentikasi terganggu atau sementara tidak tersedia. Status ini tidak berarti SSO belum dikonfigurasi.</p>
     <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" className="rounded-xl bg-teal px-5 py-2.5 text-sm font-bold text-white" onClick={()=>setAuthRetry(n=>n+1)}>Coba periksa kembali</button>
      <button type="button" className="rounded-xl border border-teal bg-white px-5 py-2.5 text-sm font-bold text-teal" disabled={ssoCheck==='checking'} onClick={()=>void checkSSO()}>{ssoCheck==='checking'?'Memeriksa…':'Periksa koneksi SSO'}</button>
     </div>
    </section>}
    {loginMode==='blocked'&&<section role="alert" className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
     <h2 className="text-lg font-extrabold">SSO/MFA fasilitator belum aktif</h2>
     <p className="mt-2 text-sm leading-relaxed">Akses staf belum tersedia di lingkungan deployment ini. Administrator perlu memeriksa konfigurasi penyedia identitas, variabel lingkungan server yang digunakan, dan deployment terbaru.</p>
     <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" className="rounded-xl bg-teal px-4 py-2.5 text-sm font-bold text-white" disabled={ssoCheck==='checking'} onClick={()=>void checkSSO()}>{ssoCheck==='checking'?'Memeriksa…':'Periksa koneksi SSO'}</button>
      <a className="inline-flex items-center rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-bold text-amber-950" href="/admin/login">Login administrator</a>
     </div>
    </section>}
    {loginMode==='sso_login'&&<div className="mb-4 flex flex-wrap items-center gap-3">
     <a href={'/api/auth/staff/start?classId='+encodeURIComponent(id)} className="inline-flex h-11 items-center rounded-xl bg-teal px-5 text-sm font-bold text-white no-underline">Masuk sebagai fasilitator (SSO + MFA)</a>
     <button type="button" className="h-11 rounded-xl border border-teal bg-white px-4 text-sm font-bold text-teal" disabled={ssoCheck==='checking'} onClick={()=>void checkSSO()}>{ssoCheck==='checking'?'Memeriksa…':'Uji koneksi SSO'}</button>
    </div>}
    {ssoCheck!=='idle'&&ssoCheck!=='checking'&&<p role="status" className="mb-4 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
     {ssoCheck==='provider_reachable'?'Koneksi ke penyedia SSO berhasil. Silakan masuk menggunakan SSO + MFA.':
      ssoCheck==='configuration_required'?'Konfigurasi SSO untuk lingkungan ini belum lengkap.':
      ssoCheck==='provider_unreachable'?'Metadata penyedia identitas belum dapat diakses dari server.':
      ssoCheck==='origin_mismatch'?'Alamat aplikasi tidak sesuai dengan domain SSO yang dikonfigurasi.':
      ssoCheck==='invalid_class'?'ID kelas tidak valid.':'Pemeriksaan koneksi tidak dapat diselesaikan.'}
    </p>}

    {/* SSO Verified Strip */}
    {loginMode==='sso_ready'&&(
     <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d6e9e3] bg-gradient-to-r from-[#effaf5] to-white px-4 py-3 shadow-xs">
      <div className="flex items-center gap-3">
       <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#d7f5e8] text-[#098068]" aria-hidden="true">
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><polyline points="9 12 11 14 15 10"/></svg>
       </span>
       <div>
        <strong className="block text-[13px] font-extrabold text-[#0c2d3f]">SSO / MFA terverifikasi</strong>
        <small className="block text-xs text-[#5d7b85]">Sesi aktif Anda aman dan terlindungi.</small>
       </div>
      </div>
      <button type="button" className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#d3e2e6] bg-white px-3.5 text-xs font-bold text-[#355264] hover:bg-slate-50" onClick={()=>void logout()}>
       <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
       <span>Keluar Sesi</span>
      </button>
     </div>
    )}

    {loginMode==='manual'&&(
     <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <p className="mb-2 text-xs font-semibold text-amber-900">Token sementara hanya untuk pengujian non-produksi.</p>
      <label className="field-label text-xs" htmlFor="staff-token">Token staf kelas (staging)</label>
      <div className="flex flex-wrap gap-2">
       <input id="staff-token" type="password" autoComplete="off" className="field-input max-w-xl" value={token} onChange={e=>setToken(e.target.value)} placeholder="Token JWT khusus kelas"/>
       <button type="button" className="rounded-xl bg-[#0b7a6b] px-5 text-sm font-bold text-white" onClick={()=>void refresh()}>Hubungkan</button>
      </div>
     </div>
    )}

    {/* Admin Create Class + Role Strip */}
    {(canCreateClass||role)&&(
     <div className="mb-4 flex flex-wrap items-center gap-3">
      {canCreateClass&&(
       <a href={'/host/'+id+'/admin'} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0b7a6b] px-4 text-xs font-extrabold text-white no-underline shadow-sm hover:bg-[#096458]">
        <span className="text-base leading-none" aria-hidden="true">+</span>
        <span>Buat Kelas Baru</span>
       </a>
      )}
      {canCreateClass&&<span className="rounded-lg border border-[#cbe6de] bg-[#e6f7f1] px-2.5 py-1 text-[11px] font-bold text-[#0a7466]">Admin</span>}
      {canCreateClass&&role&&<span className="h-4 w-px bg-[#cddde2]" aria-hidden="true"/>}
      {role&&<p role="status" className="text-xs font-semibold text-[#556f80]">Peran kelas: <strong className="text-[#0c263b]">{role==='observer'?'Observer (hanya melihat dan mengunduh laporan)':role==='cohost'?'Co-host':'Fasilitator'}</strong></p>}
     </div>
    )}

    {error&&<p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</p>}

    {/* Collapsible Trainer Theme Customizer */}
    {access&&canManage&&themeOpen&&(
     <section className="trainer-theme-card" aria-labelledby="trainer-theme-title">
      <div className="trainer-theme-head">
       <div>
        <span className="facilitator-section-eyebrow">TEMA TRAINING · KONTROL TRAINER</span>
        <h2 id="trainer-theme-title">{themeTitle||branding?.trainingTitle||'Sesuaikan tema training'}</h2>
        <p>{themeClient||branding?.clientName||'Institusi belum diatur'} · Palet: <strong>{THEME_PRESETS.find(p=>p.id===themePreset)?.name||'Trust Teal'}</strong></p>
       </div>
      </div>
      <form className="trainer-theme-body" onSubmit={saveTheme}>
       <div>
        <span className="field-label text-xs">Template cepat tema training</span>
        <div className="trainer-template-chips" role="group" aria-label="Template cepat tema training">
         {TRAINING_THEME_TEMPLATES.map(tpl=>(
          <button key={tpl.id} type="button" className="trainer-template-chip" onClick={()=>{setThemeTitle(tpl.trainingTitle);setThemeSubtitle(tpl.trainingSubtitle);setThemePreset(tpl.themePreset);setThemeNotice('');}}>{tpl.label}</button>
         ))}
        </div>
       </div>
       <div>
        <span className="field-label text-xs">Palet warna tema visual</span>
        <div className="trainer-theme-swatches" role="radiogroup" aria-label="Pilihan palet warna tema">
         {THEME_PRESETS.map(p=>(
          <button key={p.id} type="button" role="radio" aria-checked={themePreset===p.id} className={'trainer-theme-swatch '+(themePreset===p.id?'is-selected':'')} onClick={()=>{setThemePreset(p.id);setThemeNotice('');}}>
           <span className="trainer-swatch-dots" aria-hidden="true"><span style={{background:p.swatchDark}}/><span style={{background:p.swatchPrimary}}/><span style={{background:p.swatchAccent}}/></span>
           <span className="trainer-swatch-copy"><strong>{p.name}</strong><small>{p.description}</small></span>
          </button>
         ))}
        </div>
       </div>
       <div className="trainer-theme-fields">
        <div><label htmlFor="trainer-theme-title-input" className="field-label text-xs">Judul tema training *</label><input id="trainer-theme-title-input" className="field-input" required minLength={3} maxLength={160} value={themeTitle} onChange={e=>{setThemeTitle(e.target.value);setThemeNotice('');}}/></div>
        <div><label htmlFor="trainer-theme-client-input" className="field-label text-xs">Nama klien / institusi *</label><input id="trainer-theme-client-input" className="field-input" required minLength={2} maxLength={160} value={themeClient} onChange={e=>{setThemeClient(e.target.value);setThemeNotice('');}}/></div>
        <div className="trainer-theme-wide"><label htmlFor="trainer-theme-subtitle-input" className="field-label text-xs">Subtema / tagline ruang peserta *</label><input id="trainer-theme-subtitle-input" className="field-input" required minLength={3} maxLength={240} value={themeSubtitle} onChange={e=>{setThemeSubtitle(e.target.value);setThemeNotice('');}}/></div>
       </div>
       <div className="trainer-theme-actions">
        <button type="submit" disabled={themeBusy} className="facilitator-primary-button">{themeBusy?'Menyimpan tema…':'Simpan Tema Training'}</button>
        {themeNotice&&<span role="status" className="text-xs font-bold text-[#0b7a6b]">{themeNotice}</span>}
       </div>
      </form>
     </section>
    )}

    {/* Status Sesi Card */}
    {classStatus&&(
     <section className="facilitator-status-card" aria-label="Status kelas saat ini">
      <div className="facilitator-status-content">
       <span className="facilitator-section-eyebrow">STATUS SESI</span>
       <div className="facilitator-status-title">
        <span>Kelas</span>
        <span className={'facilitator-status-pill status-'+classStatus}>
         {classStatus==='scheduled'?'Terjadwal':classStatus==='live'?'Sedang Berlangsung':classStatus==='closed'?'Selesai':'Diarsipkan'}
        </span>
       </div>
       <p>{classStatus==='scheduled'?'Kelas belum dimulai. Aktifkan sesi untuk membuka aktivitas.':classStatus==='live'?'Sesi aktif. Anda dapat menjalankan aktivitas dan memantau respons peserta.':'Kelas sudah selesai. Aktivitas tidak dapat dibuka kembali.'}</p>
      </div>
      {classStatus==='scheduled'&&(
       <button disabled={!canManage||busy} type="button" onClick={()=>void changeClass('start')} className="facilitator-primary-button">
        <span>Mulai kelas</span><span aria-hidden="true">→</span>
       </button>
      )}
      {classStatus==='live'&&(
       <button disabled={!canManage||busy} type="button" onClick={()=>void changeClass('close')} className="facilitator-danger-button gap-2">
        <span className="h-2.5 w-2.5 rounded-xs bg-current" aria-hidden="true"/>
        <span>Tutup Kelas</span>
       </button>
      )}
     </section>
    )}

    {/* 4-Column Summary Stats */}
    <div className="hc-stats-4" aria-label="Ringkasan kelas">
     <div className="hc-stat-card">
      <span className="hc-stat-icon" aria-hidden="true"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/></svg></span>
      <div><small className="block text-[11px] font-semibold text-[#667f8e]">Aktivitas</small><strong className="text-xl font-black text-[#0b2338]">{access?items.length:'—'}</strong></div>
     </div>
     <div className="hc-stat-card">
      <span className="hc-stat-icon" aria-hidden="true"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg></span>
      <div><small className="block text-[11px] font-semibold text-[#667f8e]">Sedang Dibuka</small><strong className="text-xl font-black text-[#0b2338]">{access?openCount:'—'}</strong></div>
     </div>
     <div className="hc-stat-card">
      <span className="hc-stat-icon" aria-hidden="true"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>
      <div><small className="block text-[11px] font-semibold text-[#667f8e]">Peserta</small><strong className="text-xl font-black text-[#0b2338]">{access?joinedCount:'—'}</strong></div>
     </div>
     <div className="hc-stat-card">
      <span className="hc-stat-icon" aria-hidden="true"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg></span>
      <div><small className="block text-[11px] font-semibold text-[#667f8e]">Partisipasi</small><strong className="text-xl font-black text-[#0b2338]">{access?participationPct+'%':'—'}</strong></div>
     </div>
    </div>

    {/* Main 2-Column Operations Grid */}
    <div className="facilitator-content-grid">
     {/* Left: Rundown Interaktif */}
     <section className="hc-card" aria-label="Rundown aktivitas">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
       <div>
        <span className="facilitator-section-eyebrow">KELOLA AKTIVITAS</span>
        <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-[#0b2338]">Rundown Interaktif</h2>
       </div>
       <span className="facilitator-count-tag">{items.length} aktivitas</span>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_168px]">
       <label className="block">
        <span className="mb-1 block text-xs font-bold text-[#3f5d6d]">Cari aktivitas</span>
        <div className="relative">
         <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
         </span>
         <input className="h-10 w-full rounded-xl border border-[#d1dfe4] bg-white pl-9 pr-3 text-xs text-slate-900 focus:border-[#0b7a6b] focus:outline-none" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Judul, kode, modul…"/>
        </div>
       </label>
       <label className="block">
        <span className="mb-1 block text-xs font-bold text-[#3f5d6d]">Status</span>
        <select className="h-10 w-full rounded-xl border border-[#d1dfe4] bg-white px-3 text-xs font-semibold text-slate-800 focus:border-[#0b7a6b] focus:outline-none" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}>
         <option value="all">Semua ({items.length})</option>
         <option value="idle">Belum dibuka</option>
         <option value="open">Sedang dibuka</option>
         <option value="finished">Selesai</option>
        </select>
       </label>
      </div>

      <div className="facilitator-items-list">
       {filteredItems.map(i=>(
        <article key={i.id} className={'facilitator-item '+(i.state==='open'?'is-open-card ':active===i.id?'is-selected':'')}>
         <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e5f6f0] text-[#0b7c6d]" aria-hidden="true">
           <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
          </span>
          <div className="min-w-0 flex-1">
           <div className="facilitator-item-meta">
            <span className="facilitator-item-module">MODUL {i.module_no} <span aria-hidden="true">·</span> SLIDE {i.slide_ref??'—'}</span>
            <span className={'facilitator-item-state state-'+i.state}>
             <span className="facilitator-state-dot" aria-hidden="true"/>
             {i.state==='idle'?'Belum dibuka':i.state==='open'?'Sedang dibuka':i.state==='closed'?'Ditutup':'Dibahas'}
            </span>
           </div>
           <h3 className="!mt-1 !text-[15.5px]">{i.payload.title||i.item_key}</h3>
           {i.payload.prompt&&<p className="facilitator-item-prompt !mt-1">{i.payload.prompt}</p>}
          </div>
         </div>

         <div className="facilitator-item-actions" role="group" aria-label={'Kontrol '+(i.payload.title||i.item_key)}>
          <button type="button" onClick={()=>setSelectedItem(i.id)} aria-pressed={active===i.id} className="facilitator-item-action results">
           <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
           <span>Lihat hasil</span>
          </button>
          <button type="button" disabled={busy||!canManage||classStatus!=='live'||i.state==='revealed'||i.state==='open'} onClick={()=>void act(i.id,'open')} className="facilitator-item-action open">
           <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
           <span>Buka</span>
          </button>
          <button type="button" disabled={busy||!canManage||classStatus!=='live'||i.state!=='open'} onClick={()=>void act(i.id,'close')} className="facilitator-item-action close">
           <span className="h-2.5 w-2.5 rounded-xs bg-current" aria-hidden="true"/>
           <span>Tutup</span>
          </button>
          <button type="button" disabled={busy||!canManage||classStatus!=='live'||!['closed','open'].includes(i.state)} onClick={()=>void act(i.id,'reveal')} className="facilitator-item-action reveal">
           <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>
           <span>Bahas</span>
          </button>
         </div>
        </article>
       ))}
      </div>

      {!items.length&&(
       <div className="tl-console-empty" role="status">
        <span className="tl-console-empty-icon" aria-hidden="true">▤</span>
        <strong>{access?'Aktivitas belum tersedia':'Hubungkan akun fasilitator'}</strong>
        <p>{access?'Belum ada materi terpublikasi di kelas ini.':'Masuk menggunakan SSO + MFA untuk melihat rundown, hasil kuis, dan jawaban peserta.'}</p>
       </div>
      )}
      {items.length>0&&!filteredItems.length&&(
       <p className="rounded-xl bg-slate-50 p-5 text-center text-xs font-semibold text-slate-600">Tidak ada aktivitas yang cocok dengan pencarian.</p>
      )}
     </section>

     {/* Right Sidebar: Monitor Jawaban + Chat & Moderasi + Top 10 Kelas */}
     <aside className="facilitator-insights">
      {/* 1. Monitor Jawaban */}
      <section className="facilitator-insight-card" aria-label="Monitor jawaban">
       <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
         <span className="facilitator-insight-icon h-9 w-9 rounded-xl" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.1"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
         </span>
         <div>
          <span className="facilitator-section-eyebrow">REAL-TIME</span>
          <h2 className="text-base font-extrabold text-[#0b2338]">Monitor Jawaban</h2>
         </div>
        </div>
        {monitoredItem&&<span className="max-w-[125px] truncate rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-[#2b495c]" title={monitoredItem.payload.title||monitoredItem.item_key}>{monitoredItem.payload.title||monitoredItem.item_key}</span>}
       </div>

       <div className="facilitator-response-count !mt-4">
        <strong>{results?.answered??0}</strong>
        <span>dari <b>{results?.joined??0}</b> peserta telah menjawab</span>
       </div>

       <div className="facilitator-progress" role="progressbar" aria-label="Persentase jawaban terkumpul" aria-valuemin={0} aria-valuemax={100} aria-valuenow={participationPct}>
        <div className="facilitator-progress-fill" style={{width:participationPct+'%'}}/>
       </div>
       <p className="facilitator-progress-caption">{participationPct}% respons terkumpul</p>

       <div className="mt-3 space-y-2.5">
        {results?.counts.map(c=>(
         <div key={c.choice}>
          <div className="flex items-center justify-between gap-2 text-xs">
           <span className="font-semibold text-[#3c5768]">{c.choice}</span>
           <strong className="font-extrabold text-[#0c273b]">{c.count}</strong>
          </div>
          <div className="hc-choice-bar" aria-hidden="true">
           <span style={{width:Math.round((c.count/maxChoiceCount)*100)+'%'}}/>
          </div>
         </div>
        ))}
       </div>
       {!active&&<p className="facilitator-insight-empty">Pilih <strong>Lihat hasil</strong> pada rundown untuk memantau jawaban.</p>}
      </section>

      {/* 2. Chat & Moderasi */}
      <section className="facilitator-insight-card" aria-label="Chat dan moderasi">
       <div className="facilitator-insight-heading !mb-3">
        <span className="facilitator-insight-icon h-9 w-9 rounded-xl" aria-hidden="true">
         <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 11.5c0 4.7-4 8.5-9 8.5a10 10 0 0 1-4.2-.9L3 21l1.4-4.5A8 8 0 0 1 3 11.5C3 6.8 7 3 12 3s9 3.8 9 8.5Z"/></svg>
        </span>
        <div>
         <span className="facilitator-section-eyebrow">INTERAKSI KELAS</span>
         <h2 className="text-base font-extrabold text-[#0b2338]">Chat &amp; Moderasi</h2>
        </div>
        <span className="facilitator-message-count">{messages.length}</span>
       </div>
       <p className="facilitator-insight-description !mt-0 !mb-3">Bacakan pesan relevan (+5 poin) atau sembunyikan pesan sensitif. Setiap aksi tercatat dalam audit.</p>

       <div className="facilitator-chat-list max-h-[540px] space-y-2.5 overflow-y-auto">
        {messages.map(m=>(
         <article key={m.id} className={'rounded-xl border p-3 '+(m.hidden?'border-rose-200 bg-rose-50/75':'border-[#e3edf0] bg-[#fafdfd]')}>
          <div className="flex items-start gap-2.5">
           <span className={'grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-extrabold '+(m.hidden?'bg-rose-100 text-rose-700':'bg-[#e2f5ee] text-[#0b7a6b]')} aria-hidden="true">
            {getInitials(m.display_name)}
           </span>
           <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs">
             <strong className="truncate font-extrabold text-[#0e2a3e]">{m.display_name}</strong>
             <span className={'shrink-0 text-[10.5px] font-bold '+(m.hidden?'text-rose-700':m.read_aloud?'text-[#0b7a6b]':'text-slate-400')}>
              {m.read_aloud?'Sudah dibacakan':m.hidden?'Tersembunyi':'Baru'}
             </span>
            </div>
            <p className="mt-1 break-words text-xs leading-relaxed text-[#385364]">{m.body}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
             <button type="button" disabled={busy||!canManage||m.hidden||m.read_aloud} onClick={()=>void moderate(m.id,'read_aloud')}
              className="rounded-lg border border-[#b9ddd4] bg-[#eef9f5] px-2.5 py-1 text-[11px] font-bold text-[#0b7568] hover:bg-[#ddf4ec]">Bacakan (+5)</button>
             <button type="button" disabled={busy||!canManage} onClick={()=>void moderate(m.id,m.hidden?'unhide':'hide')}
              className="rounded-lg border border-[#d6e2e7] bg-white px-2.5 py-1 text-[11px] font-bold text-[#3f596a] hover:bg-slate-50">{m.hidden?'Tampilkan':'Sembunyikan'}</button>
            </div>
           </div>
          </div>
         </article>
        ))}
        {!messages.length&&<div className="facilitator-insight-empty"><span aria-hidden="true" className="facilitator-empty-symbol">◇</span><strong>Belum ada pesan</strong><span>Pesan peserta akan muncul otomatis saat dikirim.</span></div>}
       </div>
      </section>

      {/* 3. Top 10 Kelas */}
      <section className="facilitator-insight-card" aria-label="Papan peringkat kelas">
       <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
         <span className="facilitator-insight-icon h-9 w-9 rounded-xl" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 21h8M12 17v4M7 4H5a2 2 0 0 0-2 2c0 4 3 6 6 6M17 4h2a2 2 0 0 1 2 2c0 4-3 6-6 6M7 3h10v6a5 5 0 0 1-10 0Z"/></svg>
         </span>
         <div>
          <span className="facilitator-section-eyebrow">LEADERBOARD</span>
          <h2 className="text-base font-extrabold text-[#0b2338]">Top 10 Kelas</h2>
         </div>
        </div>
        <a href={'/host/'+id+'/report'} className="text-[11px] font-extrabold text-[#0b7a6b] no-underline hover:underline">Lihat Semua →</a>
       </div>

       <ol className="facilitator-leaderboard">
        {score.map((p,idx)=>(
         <li key={p.participant_id}>
          <span className="facilitator-leader-rank">{p.rank_no}</span>
          <span className="facilitator-leader-name">{p.display_name}</span>
          <strong>{p.points}<small> poin</small>{idx===0&&p.points>0&&<span className="ml-1" aria-hidden="true">👑</span>}</strong>
         </li>
        ))}
       </ol>
       {!score.length&&<div className="facilitator-insight-empty"><span aria-hidden="true" className="facilitator-empty-symbol">☆</span><strong>Belum ada peringkat</strong><span>Skor peserta akan tampil setelah aktivitas dinilai.</span></div>}
      </section>
     </aside>
    </div>
   </div>
  </main>
 );
}
