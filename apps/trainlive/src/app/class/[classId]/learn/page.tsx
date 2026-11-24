'use client';

import {notFound,useParams} from 'next/navigation';
import {LMS_ENABLED} from '@/lib/lms-flags';
import {useEffect,useMemo,useState} from 'react';

type Lesson={id:string;title:string;contentType:'text'|'link'|'video'|'pdf';body:string;externalUrl:string|null;position:number;completed:boolean};
type Module={id:string;title:string;position:number;lessons:Lesson[]};
type Course={id:string;code:string;title:string;description:string;deliveryMode:string;sequentialModules:boolean;
 enrolled:boolean;totalLessons:number;completedLessons:number;modules:Module[]};
type Catalog={
 courses:Course[];
 branding?:{clientName?:string;trainingTitle?:string;themePreset?:string};
 participant?:{displayName?:string;unit?:string};
};

const LESSON_THUMBS=['/images/lms/lesson-trust.jpg','/images/lms/lesson-compliance.jpg','/images/lms/lesson-notes.jpg'];
const UNENROLLED_COVERS=['/images/lms/course-cover-security.jpg','/images/lms/course-cover-learning.jpg'];

function formatModeShort(mode:string){
 if(mode==='blended')return 'Blended';
 if(mode==='self_paced')return 'Self Paced';
 if(mode==='live')return 'Live Training';
 return mode.replace(/_/g,' ');
}

function formatModeFull(mode:string){
 if(mode==='blended')return 'Blended Learning';
 if(mode==='self_paced')return 'Self-Paced';
 if(mode==='live')return 'Live Training';
 return mode.replace(/_/g,' ');
}

function SidebarLearnIllustration(){
 return (
  <svg viewBox="0 0 132 82" className="mx-auto h-16 w-28" aria-hidden="true">
   <defs>
    <linearGradient id="lrnScreen" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#6EF0D6"/>
     <stop offset="100%" stopColor="#0E8878"/>
    </linearGradient>
    <radialGradient id="lrnGlow" cx="54%" cy="62%" r="48%">
     <stop offset="0%" stopColor="#5BE3C8" stopOpacity="0.42"/>
     <stop offset="100%" stopColor="#5BE3C8" stopOpacity="0"/>
    </radialGradient>
   </defs>
   <ellipse cx="68" cy="56" rx="48" ry="18" fill="url(#lrnGlow)"/>
   {/* Laptop */}
   <g transform="translate(46 14) skewY(-3)">
    <rect x="0" y="0" width="66" height="42" rx="5" fill="#17314A" stroke="#76A7C9" strokeWidth="1.4"/>
    <rect x="4" y="4" width="58" height="34" rx="2.5" fill="url(#lrnScreen)"/>
    <circle cx="33" cy="21" r="9" fill="#FFFFFF" fillOpacity="0.22"/>
    <polygon points="30,16 30,26 39,21" fill="#FFFFFF"/>
   </g>
   <path d="M36 55h76l-5 8H41l-5-8Z" fill="#D9E8F2"/>
   <rect x="66" y="57.5" width="16" height="2.2" rx="1.1" fill="#8BA8BD"/>
   {/* Books stack on left */}
   <rect x="18" y="44" width="38" height="9" rx="2.5" fill="#F2B94B"/>
   <rect x="20" y="46.5" width="32" height="3.5" rx="1.5" fill="#FFF7DF"/>
   <rect x="20" y="36" width="34" height="8.5" rx="2.5" fill="#2B5278"/>
   <rect x="22" y="38.2" width="28" height="3.2" rx="1.5" fill="#E3EFF8"/>
   <rect x="22" y="28" width="31" height="8.5" rx="2.5" fill="#17A28E"/>
   <rect x="24" y="30.2" width="25" height="3.2" rx="1.5" fill="#E5FFF9"/>
  </svg>
 );
}

export default function LearningPage(){
 const {classId}=useParams<{classId:string}>();
 const [catalog,setCatalog]=useState<Catalog|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [selectedCourseId,setSelectedCourseId]=useState<string>('');
 const [sidebarOpen,setSidebarOpen]=useState(false);
 const [guideOpen,setGuideOpen]=useState(false);
 const [topbarMenu,setTopbarMenu]=useState<'none'|'tenant'|'notif'|'user'>('none');

 const api='/api/class/'+classId+'/learn';

 async function refresh(){
  const r=await fetch(api,{cache:'no-store'});
  const data=await r.json();
  if(!r.ok)throw Error(r.status===403?'Sesi peserta tidak aktif. Bergabung kembali melalui kode kelas.':data.error||'Gagal memuat kursus');
  setCatalog(data as Catalog);
 }

 useEffect(()=>{
  let active=true;
  fetch(api,{cache:'no-store'}).then(async r=>{
   const data=await r.json();
   if(!r.ok)throw Error(r.status===403?'Sesi peserta tidak aktif. Bergabung kembali melalui kode kelas.':data.error||'Gagal memuat kursus');
   return data as Catalog;
  }).then(data=>{
   if(active){
    setCatalog(data);
    const firstEnrolled=data.courses?.find(c=>c.enrolled);
    if(firstEnrolled)setSelectedCourseId(firstEnrolled.id);
    setLoading(false);
   }
  }).catch(e=>{
   if(active){setError(e instanceof Error?e.message:'LMS belum tersedia');setLoading(false);}
  });
  return()=>{active=false};
 },[api]);

 useEffect(()=>{
  function onKey(e:KeyboardEvent){
   if(e.key==='Escape'){setGuideOpen(false);setTopbarMenu('none');setSidebarOpen(false);}
  }
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[]);

 async function act(body:{action:'enroll'|'complete_lesson';courseId:string;lessonId?:string}){
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const data=await r.json();
   if(!r.ok)throw Error(data.error||'Permintaan tidak dapat diselesaikan');
   await refresh();
   if(body.action==='enroll')setSelectedCourseId(body.courseId);
   setNotice(body.action==='enroll'?'Berhasil terdaftar di kursus.':'Progres materi berhasil disimpan.');
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan progres');}
  finally{setBusy(false);}
 }

 const courses=useMemo(()=>catalog?.courses||[],[catalog]);
 const enrolledCourses=useMemo(()=>courses.filter(c=>c.enrolled),[courses]);
 const unenrolledCourses=useMemo(()=>courses.filter(c=>!c.enrolled),[courses]);
 const activeCourse=useMemo(()=>{
  if(!enrolledCourses.length)return null;
  return enrolledCourses.find(c=>c.id===selectedCourseId)||enrolledCourses[0];
 },[enrolledCourses,selectedCourseId]);
 const infoCourse=activeCourse||courses[0]||null;

 const activeLessonsFlat=useMemo(()=>{
  if(!activeCourse)return [];
  return activeCourse.modules.flatMap(m=>m.lessons.map(l=>({...l,moduleTitle:m.title,modulePosition:m.position})));
 },[activeCourse]);

 const pendingCount=useMemo(()=>enrolledCourses.reduce((acc,c)=>acc+Math.max(0,c.totalLessons-c.completedLessons),0),[enrolledCourses]);

 function scrollToId(id:string){
  setSidebarOpen(false);
  document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});
 }

 if(!LMS_ENABLED)notFound();

 const clientName=catalog?.branding?.clientName||'TrainLive Learning Portal';
 const trainingTitle=catalog?.branding?.trainingTitle||'Program Pembelajaran';
 const participantName=catalog?.participant?.displayName||'Peserta';

 return (
  <div className="lrn-shell">
   {sidebarOpen&&<div className="lms-backdrop lg:hidden" onClick={()=>setSidebarOpen(false)} aria-hidden="true"/>}

   {/* Left Dark Navigation Sidebar */}
   <aside className={'lrn-sidebar'+(sidebarOpen?' is-open':'')} aria-label="Navigasi Learning Portal">
    <div className="flex items-start justify-between gap-2">
     <a href={'/class/'+classId} className="lrn-brand">
      <span className="lrn-brand-mark" aria-hidden="true">
       <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.3"><path d="m8 5 11 7-11 7V5Z" strokeLinejoin="round"/></svg>
      </span>
      <span>
       <span className="lrn-brand-title">Train<span className="lrn-brand-accent">Live</span></span>
       <span className="lrn-brand-sub">LMS Enterprise</span>
      </span>
     </a>
     <button type="button" onClick={()=>setSidebarOpen(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Tutup menu navigasi">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
     </button>
    </div>

    <nav className="lrn-nav" aria-label="Menu peserta">
     <a href={'/class/'+classId} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>
      <span>Beranda</span>
     </a>

     <button type="button" onClick={()=>scrollToId('belajar-mandiri')} className="lrn-nav-item is-active">
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
      <span>Belajar Mandiri</span>
     </button>

     <a href={'/class/'+classId} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/></svg>
      <span>Kelas Saya</span>
     </a>

     <button type="button" onClick={()=>scrollToId('katalog-kursus-peserta')} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>
      <span>Katalog Kursus</span>
     </button>

     <button type="button" onClick={()=>scrollToId('info-kursus')} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="8" r="5"/><path d="M9 13 7 22l5-3 5 3-2-9"/></svg>
      <span>Sertifikasi</span>
     </button>

     <button type="button" onClick={()=>scrollToId('progres-kursus')} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
      <span>Progress &amp; Hasil</span>
     </button>

     <button type="button" onClick={()=>{setGuideOpen(true);setSidebarOpen(false);}} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
      <span>Pusat Bantuan</span>
     </button>
    </nav>

    {/* Sidebar Guide Card */}
    <div className="lrn-guide-card">
     <SidebarLearnIllustration/>
     <h3>Panduan<br/>Belajar di TrainLive</h3>
     <p>Pelajari cara mengakses materi, menyelesaikan modul, dan memantau progres belajar.</p>
     <button type="button" onClick={()=>{setGuideOpen(true);setSidebarOpen(false);}} className="lrn-guide-btn">
      <span>Lihat Panduan</span>
      <span aria-hidden="true">→</span>
     </button>
    </div>
   </aside>

   {/* Right Main Workspace */}
   <div className="lrn-main-col">
    {/* Sticky Topbar */}
    <header className="lrn-topbar">
     <div className="relative flex min-w-0 items-center gap-2.5">
      <button type="button" onClick={()=>setSidebarOpen(true)} className="lms-icon-btn lg:hidden" aria-label="Buka menu navigasi">
       <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>

      <div className="relative">
       <button type="button" onClick={()=>setTopbarMenu(m=>m==='tenant'?'none':'tenant')} className="lms-tenant-btn" aria-expanded={topbarMenu==='tenant'}>
        <span className="lms-tenant-icon" aria-hidden="true">
         <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/></svg>
        </span>
        <span className="lms-tenant-name">{clientName}</span>
        <svg className="ml-1 h-4 w-4 shrink-0 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
       </button>

       {topbarMenu==='tenant'&&(
        <div className="lms-popover left-0 right-auto" role="dialog" aria-label="Informasi Program">
         <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">Program Kelas</p>
         <p className="mt-1 text-sm font-extrabold text-slate-900">{trainingTitle}</p>
         <p className="mt-0.5 text-xs text-slate-600">{clientName}</p>
         <div className="mt-3 flex gap-2 border-t border-slate-100 pt-2.5">
          <a href={'/class/'+classId} className="flex-1 rounded-lg bg-teal-50 px-3 py-1.5 text-center text-xs font-bold text-teal-800 no-underline hover:bg-teal-100">← Ruang Kelas</a>
          <a href={'/class/'+classId+'/worksheets'} className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-center text-xs font-bold text-slate-700 no-underline hover:bg-slate-50">Lembar Kerja</a>
         </div>
        </div>
       )}
      </div>
     </div>

     <div className="lms-topbar-actions">
      <div className="relative">
       <button type="button" onClick={()=>setTopbarMenu(m=>m==='notif'?'none':'notif')} className="lms-icon-btn" aria-label="Notifikasi belajar" aria-expanded={topbarMenu==='notif'}>
        <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        {pendingCount>0&&<span className="lms-badge-count">{pendingCount}</span>}
       </button>
       {topbarMenu==='notif'&&(
        <div className="lms-popover" role="dialog" aria-label="Ringkasan progres">
         <p className="text-xs font-extrabold text-slate-900">Ringkasan Progres Belajar</p>
         {pendingCount>0?(
          <p className="mt-1.5 text-xs text-slate-600">Masih ada <strong className="text-teal-800">{pendingCount} materi</strong> yang belum ditandai selesai pada kursus terdaftar Anda.</p>
         ):(
          <p className="mt-1.5 text-xs text-slate-600">Semua materi pada kursus terdaftar telah diselesaikan.</p>
         )}
        </div>
       )}
      </div>

      <button type="button" onClick={()=>{setTopbarMenu('none');setGuideOpen(true);}} className="lms-icon-btn" aria-label="Bantuan belajar">
       <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
      </button>

      <div className="relative">
       <button type="button" onClick={()=>setTopbarMenu(m=>m==='user'?'none':'user')} className="lms-admin-btn" aria-expanded={topbarMenu==='user'}>
        <span className="lms-admin-avatar" aria-hidden="true">
         <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </span>
        <span className="hidden max-w-[130px] truncate sm:inline">{participantName}</span>
        <svg className="h-3.5 w-3.5 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
       </button>
       {topbarMenu==='user'&&(
        <div className="lms-popover w-56" role="menu">
         <div className="border-b border-slate-100 px-2 pb-2">
          <p className="truncate text-xs font-extrabold text-slate-900">{participantName}</p>
          {catalog?.participant?.unit&&<p className="truncate text-[11px] text-slate-500">{catalog.participant.unit}</p>}
         </div>
         <a href={'/class/'+classId} className="mt-1 block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">← Kembali ke Ruang Kelas</a>
         <a href={'/class/'+classId+'/worksheets'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Lembar Kerja Peserta</a>
         <button type="button" onClick={()=>{setTopbarMenu('none');setGuideOpen(true);}} className="block w-full rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-teal-700">Panduan Belajar</button>
        </div>
       )}
      </div>
     </div>
    </header>

    {/* Hero Banner + 4-Feature Strip */}
    <section id="belajar-mandiri" className="lrn-hero-wrap scroll-mt-16" aria-labelledby="learn-portal-title">
     <div className="lrn-hero-inner">
      <span className="lrn-hero-pill">LEARNING PORTAL</span>
      <h1 id="learn-portal-title">Belajar <span>Mandiri</span></h1>
      <p className="lrn-hero-sub">Akses kursus yang dipublikasikan untuk program kelas Anda. Pelajari materi, kerjakan tugas, dan selesaikan setiap modul sesuai kecepatan Anda.</p>

      <div className="lrn-features-bar" aria-label="Keunggulan portal belajar">
       <div className="lrn-feature-item">
        <span className="lrn-feature-icon" aria-hidden="true">
         <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
        </span>
        <div><strong>Materi Lengkap</strong><small>Video, PDF, dan bahan bacaan</small></div>
       </div>
       <div className="lrn-feature-item">
        <span className="lrn-feature-icon" aria-hidden="true">
         <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>
        </span>
        <div><strong>Belajar Fleksibel</strong><small>Kapan saja, di mana saja</small></div>
       </div>
       <div className="lrn-feature-item">
        <span className="lrn-feature-icon" aria-hidden="true">
         <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 3v18h18"/><path d="M7 16v-5M12 16V7M17 16v-8"/></svg>
        </span>
        <div><strong>Terukur</strong><small>Pantau progres belajar</small></div>
       </div>
       <div className="lrn-feature-item">
        <span className="lrn-feature-icon" aria-hidden="true">
         <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="14" rx="2"/><circle cx="12" cy="11" r="2.5"/><path d="M10.5 13.5 9 20l3-1.8L15 20l-1.5-6.5"/></svg>
        </span>
        <div><strong>Sertifikat</strong><small>Setelah menyelesaikan kursus</small></div>
       </div>
      </div>
     </div>
    </section>

    {/* Main Content */}
    <main className="lrn-content" onClick={()=>{if(topbarMenu!=='none')setTopbarMenu('none');}}>
     {/* Loading / Error / Notice Banners */}
     <div className="space-y-3">
      {loading&&<div role="status" className="lrn-card text-sm font-semibold text-slate-600">Memuat katalog pembelajaran…</div>}
      {error&&(
       <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        {error}{error.includes('Sesi')&&<a href="/" className="ml-2 font-bold underline">Gabung kelas</a>}
       </div>
      )}
      {notice&&(
       <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">
        <span>{notice}</span>
        <button type="button" onClick={()=>setNotice('')} className="text-xs font-bold text-teal-700 hover:text-teal-950" aria-label="Tutup notifikasi">✕</button>
       </div>
      )}
      {!loading&&!error&&courses.length===0&&(
       <div className="lrn-card py-10 text-center text-sm text-slate-600">
        Belum ada kursus yang dipublikasikan untuk program ini.
       </div>
      )}
     </div>

     {!loading&&courses.length>0&&(
      <>
       {/* Enrolled Course Switcher (only shown if participant enrolled in multiple courses) */}
       {enrolledCourses.length>1&&(
        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Kursus terdaftar Anda">
         {enrolledCourses.map(c=>(
          <button key={c.id} type="button" role="tab" aria-selected={activeCourse?.id===c.id}
           onClick={()=>setSelectedCourseId(c.id)}
           className={'rounded-full px-4 py-1.5 text-xs font-bold transition '+(activeCourse?.id===c.id?'bg-[#0b7a6b] text-white shadow-sm':'border border-[#d6e4e8] bg-white text-slate-700 hover:bg-teal-50')}>
           {c.code} — {c.title}
          </button>
         ))}
        </div>
       )}

       {/* Main 2-Column Area: Active Enrolled Course + Right Sidebar Info & Tips */}
       <div className="lrn-grid mt-3">
        <div className="min-w-0 space-y-5">
         {activeCourse?(
          <>
           {/* Active Enrolled Course Progress Card */}
           <section id="progres-kursus" className="lrn-card scroll-mt-20" aria-labelledby="active-course-title">
            {(()=>{
             const pct=activeCourse.totalLessons?Math.round(100*activeCourse.completedLessons/activeCourse.totalLessons):0;
             const estMinutes=Math.max(30,activeCourse.totalLessons*20);
             return (
              <>
               <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/images/lms/course-cover-building.jpg" alt="" className="lrn-course-cover"/>
                <div className="min-w-0 flex-1">
                 <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="lrn-code-pill">{activeCourse.code} · {formatModeShort(activeCourse.deliveryMode)}</span>
                  <span className="lrn-enrolled-pill">
                   <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                   <span>Terdaftar</span>
                  </span>
                 </div>

                 <h2 id="active-course-title" className="mt-2 text-lg font-extrabold leading-snug text-[#0b2338] sm:text-xl">{activeCourse.title}</h2>
                 {activeCourse.description&&<p className="mt-1.5 text-xs leading-relaxed text-[#587182] sm:text-[13px]">{activeCourse.description}</p>}

                 <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-semibold text-[#4f6879]">
                  <span className="inline-flex items-center gap-1.5">
                   <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/></svg>
                   <span>{activeCourse.modules.length} Modul</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                   <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                   <span>± {estMinutes} menit</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                   <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
                   <span>{formatModeFull(activeCourse.deliveryMode)}</span>
                  </span>
                 </div>
                </div>
               </div>

               <div className="mt-4 border-t border-slate-100 pt-3.5">
                <p className="text-xs font-bold text-[#143449]">Progres Materi</p>
                <div className="mt-2 flex items-center gap-4">
                 <div className="lrn-progress-track flex-1" role="progressbar" aria-label={'Progres '+activeCourse.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <div className="lrn-progress-fill" style={{width:pct+'%'}}/>
                 </div>
                 <span className="shrink-0 text-xs font-extrabold text-[#113146]">
                  {activeCourse.completedLessons} / {activeCourse.totalLessons} Materi ({pct}%)
                 </span>
                </div>
                {activeCourse.completedLessons===activeCourse.totalLessons&&activeCourse.totalLessons>0&&(
                 <p role="status" className="mt-2.5 rounded-lg bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900">
                  Seluruh materi telah diselesaikan. Ini belum berarti lulus ujian atau memperoleh sertifikat.
                 </p>
                )}
               </div>
              </>
             );
            })()}
           </section>

           {/* Modul Pembelajaran Timeline Card */}
           <section className="lrn-card" aria-labelledby="modules-list-title">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
             <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#e4f5f0] text-[#0b7a6b]" aria-hidden="true">
               <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
              </span>
              <h2 id="modules-list-title" className="text-base font-extrabold text-[#0b2338]">Modul Pembelajaran</h2>
             </div>
             <span className="rounded-lg bg-[#e6eff4] px-3 py-1 text-[11px] font-bold text-[#2b4d63]">{trainingTitle}</span>
            </div>

            {activeLessonsFlat.length===0?(
             <p className="py-6 text-center text-xs text-slate-500">Belum ada materi pada kursus ini.</p>
            ):(
             <div className="lrn-timeline">
              {activeLessonsFlat.map((l,idx)=>{
               const thumb=LESSON_THUMBS[idx%LESSON_THUMBS.length];
               const typeLabel=l.contentType==='video'?'Video':l.contentType==='pdf'?'Materi (PDF)':l.contentType==='link'?'Tautan Bacaan':'Materi Teks';
               return (
                <article key={l.id} className="lrn-timeline-row">
                 <div className="lrn-timeline-rail" aria-hidden="true">
                  <span className={'lrn-timeline-node'+(l.completed?' is-done':'')}>
                   {l.completed&&(
                    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
                   )}
                  </span>
                 </div>

                 <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumb} alt="" className="lrn-lesson-thumb"/>

                  <div className="min-w-0 flex-1">
                   <div className="flex items-start justify-between gap-3">
                    <h3 className="min-w-0 flex-1 text-[14.5px] font-extrabold leading-snug text-[#0b2338]">
                     {idx+1}. {l.title}
                    </h3>
                    <span className={'shrink-0 '+(l.completed?'lrn-status-done':'lrn-status-pending')}>
                     {l.completed&&<svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>}
                     <span>{l.completed?'Selesai':'Belum Selesai'}</span>
                    </span>
                   </div>

                   {l.body&&<p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-[#577080]">{l.body}</p>}

                   {l.externalUrl&&/^https:\/\//.test(l.externalUrl)&&(
                    <a href={l.externalUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-[#0b7a6b] underline hover:text-[#085c51]">
                     <span>Buka materi {l.contentType==='pdf'?'PDF':l.contentType==='video'?'video':'bacaan'} di situs eksternal</span>
                     <span aria-hidden="true">↗</span>
                    </a>
                   )}

                   <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#607888]">
                     <span className="inline-flex items-center gap-1">
                      <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                      <span>{typeLabel}</span>
                     </span>
                     <span className="inline-flex items-center gap-1">
                      <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="14" y2="12"/></svg>
                      <span>Modul {l.modulePosition}: {l.moduleTitle}</span>
                     </span>
                    </div>

                    {!l.completed&&(
                     <button type="button" disabled={busy} onClick={()=>void act({action:'complete_lesson',courseId:activeCourse.id,lessonId:l.id})} className="lrn-complete-btn">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                      <span>Tandai Selesai</span>
                     </button>
                    )}
                   </div>
                  </div>
                 </div>
                </article>
               );
              })}
             </div>
            )}

            {activeCourse.sequentialModules&&(
             <p className="mt-4 rounded-xl bg-[#f4f9fa] px-3.5 py-2.5 text-[11.5px] font-medium text-[#5c7585]">
              Mode berurutan aktif: selesaikan materi sebelumnya untuk membuka penyelesaian materi berikutnya.
             </p>
            )}
           </section>
          </>
         ):(
          <section id="progres-kursus" className="lrn-card py-8 text-center">
           <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#e4f5f0] text-[#0b7a6b]">
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
           </span>
           <h2 className="mt-3 text-base font-extrabold text-[#0b2338]">Belum ada kursus yang diikuti</h2>
           <p className="mx-auto mt-1 max-w-md text-xs text-[#5d7585]">Pilih salah satu kursus di bagian katalog di bawah lalu klik <strong>Daftar Kursus</strong> untuk mulai belajar mandiri.</p>
          </section>
         )}
        </div>

        {/* Right Sidebar: Informasi Kursus + Tips Sukses Belajar */}
        <aside id="info-kursus" className="space-y-5 scroll-mt-20" aria-label="Informasi kursus dan tips belajar">
         {infoCourse&&(
          <div className="lrn-card">
           <div className="mb-3 flex items-center gap-2.5">
            <span className="grid h-7 w-7 place-items-center rounded-full border border-[#c5dce0] text-[#0f384d]" aria-hidden="true">
             <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            </span>
            <h2 className="text-[15px] font-extrabold text-[#0b2338]">Informasi Kursus</h2>
           </div>

           <div>
            <div className="lrn-spec-row">
             <span className="lrn-spec-icon" aria-hidden="true">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
             </span>
             <div>
              <p className="text-xs font-bold text-[#143347]">Durasi</p>
              <p className="text-xs text-[#5e7787]">± {Math.max(30,infoCourse.totalLessons*20)} menit</p>
             </div>
            </div>

            <div className="lrn-spec-row">
             <span className="lrn-spec-icon" aria-hidden="true">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
             </span>
             <div>
              <p className="text-xs font-bold text-[#143347]">Mode</p>
              <p className="text-xs text-[#5e7787]">{formatModeFull(infoCourse.deliveryMode)}</p>
             </div>
            </div>

            <div className="lrn-spec-row">
             <span className="lrn-spec-icon" aria-hidden="true">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
             </span>
             <div>
              <p className="text-xs font-bold text-[#143347]">Jumlah Modul</p>
              <p className="text-xs text-[#5e7787]">{infoCourse.enrolled?`${infoCourse.modules.length} Modul (${infoCourse.totalLessons} Materi)`:`${infoCourse.totalLessons} Materi`}</p>
             </div>
            </div>

            <div className="lrn-spec-row">
             <span className="lrn-spec-icon" aria-hidden="true">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="8" r="5"/><path d="M9 13 7 22l5-3 5 3-2-9"/></svg>
             </span>
             <div>
              <p className="text-xs font-bold text-[#143347]">Sertifikat</p>
              <p className="text-xs text-[#5e7787]">Tersedia setelah selesai</p>
             </div>
            </div>
           </div>
          </div>
         )}

         {/* Tips Sukses Belajar */}
         <div className="lrn-card">
          <div className="mb-3.5 flex items-center gap-2.5">
           <span className="lms-card-icon is-amber h-8 w-8 rounded-lg" aria-hidden="true">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z"/></svg>
           </span>
           <h2 className="text-[15px] font-extrabold text-[#0b2338]">Tips Sukses Belajar</h2>
          </div>

          <ul className="space-y-2.5 text-xs leading-relaxed text-[#385364]">
           {[
            'Selesaikan materi secara berurutan.',
            'Tonton video hingga selesai.',
            'Kerjakan kuis untuk mengukur pemahaman.',
            'Unduh materi untuk referensi.'
           ].map(tip=>(
            <li key={tip} className="flex items-start gap-2">
             <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-teal-50 text-[#0b7a6b]" aria-hidden="true">
              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
             </span>
             <span>{tip}</span>
            </li>
           ))}
          </ul>

          <div className="mt-4 overflow-hidden rounded-xl bg-white pt-1 text-center">
           {/* eslint-disable-next-line @next/next/no-img-element */}
           <img src="/images/lms/tips-illustration.jpg" alt="Ilustrasi belajar mandiri dengan laptop dan buku" className="mx-auto max-h-40 w-auto object-contain"/>
          </div>
         </div>
        </aside>
       </div>

       {/* Bottom Full-Width Unenrolled Courses Catalog */}
       {unenrolledCourses.length>0&&(
        <section id="katalog-kursus-peserta" className="mt-5 space-y-4 scroll-mt-20" aria-label="Kursus tersedia untuk didaftar">
         {unenrolledCourses.map((c,idx)=>(
          <article key={c.id} className="lrn-card flex flex-col gap-4 sm:flex-row sm:items-center">
           {/* eslint-disable-next-line @next/next/no-img-element */}
           <img src={UNENROLLED_COVERS[idx%UNENROLLED_COVERS.length]} alt="" className="lrn-course-cover"/>
           <div className="min-w-0 flex-1">
            <span className="lrn-code-pill">{c.code} · {formatModeShort(c.deliveryMode)}</span>
            <h2 className="mt-1.5 text-lg font-extrabold leading-snug text-[#0b2338]">{c.title}</h2>
            {c.description&&<p className="mt-1 text-xs leading-relaxed text-[#597283] sm:text-[13px]">{c.description}</p>}
           </div>
           <button type="button" disabled={busy} onClick={()=>void act({action:'enroll',courseId:c.id})} className="lms-btn-primary shrink-0 px-5">
            <span>{busy?'Mendaftar…':'Daftar Kursus'}</span>
            <span aria-hidden="true">→</span>
           </button>
          </article>
         ))}
        </section>
       )}
      </>
     )}
    </main>
   </div>

   {/* Learning Guide Modal */}
   {guideOpen&&(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]" onClick={()=>setGuideOpen(false)}>
     <div role="dialog" aria-modal="true" aria-labelledby="learn-guide-title" className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl" onClick={e=>e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3">
       <div>
        <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#0b7a6b]">Panduan Peserta</p>
        <h2 id="learn-guide-title" className="mt-1 text-xl font-extrabold text-slate-900">Cara Belajar Mandiri di TrainLive</h2>
       </div>
       <button type="button" onClick={()=>setGuideOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup panduan">✕</button>
      </div>
      <ol className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600">
       <li className="flex gap-3 rounded-xl bg-slate-50 p-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b7a6b] font-extrabold text-white">1</span>
        <div><strong className="block text-sm text-slate-900">Daftar ke Kursus</strong>Klik tombol <strong>Daftar Kursus →</strong> pada kursus yang tersedia untuk membuka seluruh modul pembelajaran.</div>
       </li>
       <li className="flex gap-3 rounded-xl bg-slate-50 p-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b7a6b] font-extrabold text-white">2</span>
        <div><strong className="block text-sm text-slate-900">Pelajari Setiap Materi</strong>Baca materi langsung di halaman atau buka tautan video/PDF eksternal yang disediakan pada tiap topik.</div>
       </li>
       <li className="flex gap-3 rounded-xl bg-slate-50 p-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b7a6b] font-extrabold text-white">3</span>
        <div><strong className="block text-sm text-slate-900">Tandai Selesai</strong>Klik <strong>Tandai Selesai</strong> setelah mempelajari tiap materi agar bilah progres belajar Anda diperbarui secara otomatis.</div>
       </li>
      </ol>
      <div className="mt-5 flex justify-end">
       <button type="button" onClick={()=>setGuideOpen(false)} className="lms-btn-primary">Mengerti</button>
      </div>
     </div>
    </div>
   )}
  </div>
 );
}
