'use client';

import {notFound,useParams} from 'next/navigation';
import {LMS_ENABLED} from '@/lib/lms-flags';
import {BrandLogoMark} from '@/components/BrandLogo';
import {useEffect,useMemo,useState,type FormEvent} from 'react';

type Mode='checking'|'sso_login'|'sso_ready'|'manual'|'blocked'|'unavailable';
type Lesson={id:string;lessonKey:string;title:string;contentType:'text'|'link'|'video'|'pdf';body:string;externalUrl:string|null;position:number};
type Module={id:string;moduleKey:string;title:string;kind:'lesson'|'assessment'|'live_session';estimatedMinutes:number;position:number;lessons:Lesson[]};
type Course={id:string;code:string;title:string;description:string;deliveryMode:'live'|'self_paced'|'blended';passingGrade:number;sequentialModules:boolean;status:'draft'|'published'|'archived';modules:Module[]};
type Catalog={organization:{id:string;name:string};program:{id:string;code:string;title:string};courses:Course[]};
type CourseForm={code:string;title:string;description:string;deliveryMode:Course['deliveryMode'];passingGrade:number;sequentialModules:boolean};
type ModuleForm={courseId:string;moduleKey:string;title:string;kind:Module['kind'];estimatedMinutes:number};
type LessonForm={courseId:string;moduleId:string;lessonKey:string;title:string;contentType:Lesson['contentType'];body:string;externalUrl:string};
type StepId=1|2|3|4;
type NavSection='kursus'|'katalog'|'kurikulum'|'materi';

const initialLesson:LessonForm={courseId:'',moduleId:'',lessonKey:'',title:'',contentType:'text',body:'',externalUrl:''};
const initialCourse:CourseForm={code:'',title:'',description:'',deliveryMode:'blended',passingGrade:75,sequentialModules:true};
const initialModule:ModuleForm={courseId:'',moduleKey:'',title:'',kind:'lesson',estimatedMinutes:30};
const validClass=(value:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const modes:Record<Course['deliveryMode'],string>={live:'Live Training',self_paced:'Self-Paced',blended:'Blended Learning'};
const kinds:Record<Module['kind'],string>={lesson:'Materi / Lesson',assessment:'Assessment',live_session:'Sesi Live'};
const COURSE_COVERS=['/images/lms/course-cover-building.jpg','/images/lms/course-cover-learning.jpg'];

const STEPS:{id:StepId;title:string;desc:string;target:string;nav:NavSection}[]=[
 {id:1,title:'Konfigurasi Kursus',desc:'Atur identitas dan metode',target:'konfigurasi-kursus',nav:'kursus'},
 {id:2,title:'Struktur Kurikulum',desc:'Susun modul & urutan',target:'struktur-kurikulum',nav:'kurikulum'},
 {id:3,title:'Materi Pembelajaran',desc:'Unggah & kelola materi',target:'content-builder',nav:'materi'},
 {id:4,title:'Simpan & Publikasikan',desc:'Draft atau terbitkan kursus',target:'katalog-kursus',nav:'katalog'}
];

function QuickGuideIllustration(){
 return (
  <svg viewBox="0 0 120 76" className="mx-auto h-16 w-28" aria-hidden="true">
   <defs>
    <linearGradient id="lmsCapGrad" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#3B5C78"/>
     <stop offset="100%" stopColor="#162D42"/>
    </linearGradient>
    <linearGradient id="lmsScreenGrad" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#65E4CC"/>
     <stop offset="100%" stopColor="#148B7B"/>
    </linearGradient>
    <radialGradient id="lmsGlow" cx="50%" cy="62%" r="48%">
     <stop offset="0%" stopColor="#5BE3C8" stopOpacity="0.45"/>
     <stop offset="100%" stopColor="#5BE3C8" stopOpacity="0"/>
    </radialGradient>
   </defs>
   <ellipse cx="60" cy="54" rx="44" ry="18" fill="url(#lmsGlow)"/>
   <rect x="33" y="34" width="54" height="30" rx="4" fill="#1C354D" stroke="#6290B2" strokeWidth="1.4"/>
   <rect x="37" y="38" width="46" height="22" rx="2" fill="url(#lmsScreenGrad)"/>
   <rect x="42" y="42" width="18" height="3" rx="1.5" fill="#E8FFF9" opacity="0.9"/>
   <rect x="42" y="48" width="28" height="2.4" rx="1.2" fill="#D5F8F0" opacity="0.7"/>
   <rect x="42" y="53" width="22" height="2.4" rx="1.2" fill="#D5F8F0" opacity="0.6"/>
   <path d="M24 64h72l-5 6H29l-5-6Z" fill="#D9E8F2"/>
   <rect x="52" y="65.5" width="16" height="2" rx="1" fill="#89A9BE"/>
   <path d="M60 8 92 20 60 32 28 20 60 8Z" fill="url(#lmsCapGrad)" stroke="#7BA6C5" strokeWidth="1.2"/>
   <path d="M43 25v9c0 3.5 7.6 6.5 17 6.5s17-3 17-6.5v-9l-17 6.5L43 25Z" fill="#1C364E" stroke="#6C97B7" strokeWidth="1"/>
   <path d="M84 22v12" stroke="#F6C85F" strokeWidth="2" strokeLinecap="round"/>
   <circle cx="84" cy="35" r="2.6" fill="#F6C85F"/>
  </svg>
 );
}

export default function LmsCatalogPage(){
 const {classId}=useParams<{classId:string}>();
 const [mode,setMode]=useState<Mode>('checking');
 const [retry,setRetry]=useState(0),[token,setToken]=useState('');
 const [catalog,setCatalog]=useState<Catalog|null>(null);
 const [busy,setBusy]=useState(false),[reloading,setReloading]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [course,setCourse]=useState<CourseForm>(initialCourse);
 const [editingId,setEditingId]=useState<string|null>(null);
 const [moduleForm,setModuleForm]=useState<ModuleForm>(initialModule);
 const [lesson,setLesson]=useState<LessonForm>(initialLesson);
 const [activeStep,setActiveStep]=useState<StepId>(1);
 const [activeNav,setActiveNav]=useState<NavSection>('kursus');
 const [sidebarOpen,setSidebarOpen]=useState(false);
 const [openGroups,setOpenGroups]=useState<Record<string,boolean>>({program:true,kelas:false,peserta:false,penilaian:false,pengaturan:false});
 const [searchQuery,setSearchQuery]=useState('');
 const [expandedCourseIds,setExpandedCourseIds]=useState<Record<string,boolean>>({});
 const [guideOpen,setGuideOpen]=useState(false);
 const [topbarMenu,setTopbarMenu]=useState<'none'|'tenant'|'notif'|'admin'>('none');

 const access=mode==='sso_ready'||(mode==='manual'&&Boolean(token));
 const headers=():Record<string,string>=>mode==='manual'&&token?{Authorization:'Bearer '+token}:{};

 function syncDefaultSelections(data:Catalog){
  const firstDraft=data.courses.find(c=>c.status==='draft');
  const defaultDraftId=firstDraft?.id||'';
  setModuleForm(v=>{
   const stillDraft=data.courses.some(c=>c.id===v.courseId&&c.status==='draft');
   return {...v,courseId:stillDraft?v.courseId:defaultDraftId};
  });
  setLesson(v=>{
   const draftCourse=data.courses.find(c=>c.id===v.courseId&&c.status==='draft')||firstDraft;
   const nextCourseId=draftCourse?.id||'';
   const lessonModules=draftCourse?.modules.filter(m=>m.kind==='lesson')||[];
   const stillValidMod=lessonModules.some(m=>m.id===v.moduleId);
   return {...v,courseId:nextCourseId,moduleId:stillValidMod?v.moduleId:(lessonModules[0]?.id||'')};
  });
 }

 useEffect(()=>{
  let active=true;
  setMode('checking');
  if(!validClass(classId)){setMode('blocked');return()=>{active=false};}
  fetch('/api/auth/staff/status?classId='+encodeURIComponent(classId),{cache:'no-store'})
   .then(async r=>{if(!r.ok)throw Error('SSO tidak tersedia');return r.json();})
   .then(s=>{if(active)setMode(s.authenticated?'sso_ready':s.configured?'sso_login':s.manualAllowed?'manual':'blocked');})
   .catch(()=>{if(active)setMode('unavailable');});
  return()=>{active=false};
 },[classId,retry]);

 useEffect(()=>{
  if(!access){setCatalog(null);return;}
  let active=true;
  fetch('/api/class/'+classId+'/lms',{headers:headers(),cache:'no-store'})
   .then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Akses LMS ditolak');return data as Catalog;})
   .then(data=>{if(active){setCatalog(data);setError('');syncDefaultSelections(data);}})
   .catch(e=>{if(active){setCatalog(null);setError(e instanceof Error?e.message:'LMS tidak tersedia');}});
  return()=>{active=false};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[classId,mode,token,access]);

 useEffect(()=>{
  function onKeyDown(e:KeyboardEvent){
   if(e.key==='Escape'){setGuideOpen(false);setTopbarMenu('none');setSidebarOpen(false);}
  }
  window.addEventListener('keydown',onKeyDown);
  return()=>window.removeEventListener('keydown',onKeyDown);
 },[]);

 async function reload(){
  setReloading(true);
  try{
   const r=await fetch('/api/class/'+classId+'/lms',{headers:headers(),cache:'no-store'});
   const data=await r.json() as Catalog;
   if(!r.ok)throw Error('Gagal memuat katalog');
   setCatalog(data);
   syncDefaultSelections(data);
  }finally{setReloading(false);}
 }

 async function logout(){
  await fetch('/api/auth/staff/logout',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({classId})}).catch(()=>{});
  window.location.assign('/host/'+classId+'/lms');
 }

 async function submitCourse(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!catalog||busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   const action=editingId?'update_course':'create_course';
   const body=editingId?{action,courseId:editingId,...course}:{action,...course};
   const r=await fetch('/api/class/'+classId+'/lms',{
    method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(body)
   });
   const data=await r.json();
   if(!r.ok)throw Error(data.error||(r.status===409?'Kode kursus sudah digunakan':'Gagal menyimpan kursus'));
   await reload();
   setNotice(editingId?'Parameter kursus berhasil diperbarui.':'Kursus baru berhasil dibuat sebagai draft.');
   setCourse(initialCourse);setEditingId(null);
   setActiveStep(2);
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan kursus');}
  finally{setBusy(false);}
 }

 async function submitModule(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!catalog||busy||!moduleForm.courseId)return;
  setBusy(true);setError('');setNotice('');
  try{
   const r=await fetch('/api/class/'+classId+'/lms',{
    method:'POST',headers:{...headers(),'Content-Type':'application/json'},
    body:JSON.stringify({action:'create_module',...moduleForm})
   });
   const data=await r.json();
   if(!r.ok)throw Error(data.error||'Gagal menambah modul');
   await reload();
   setNotice('Modul berhasil ditambahkan ke kursus draft.');
   setModuleForm(v=>({...initialModule,courseId:v.courseId}));
   setActiveStep(3);
  }catch(e){setError(e instanceof Error?e.message:'Gagal menambah modul');}
  finally{setBusy(false);}
 }

 async function submitLesson(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!catalog||busy||!lesson.moduleId)return;
  setBusy(true);setError('');setNotice('');
  try{
   const payload={action:'create_lesson',courseId:lesson.courseId,moduleId:lesson.moduleId,
    lessonKey:lesson.lessonKey,title:lesson.title,contentType:lesson.contentType,
    body:lesson.body,externalUrl:lesson.contentType==='text'?null:lesson.externalUrl};
   const r=await fetch('/api/class/'+classId+'/lms',{
    method:'POST',headers:{...headers(),'Content-Type':'application/json'},body:JSON.stringify(payload)
   });
   const data=await r.json();
   if(!r.ok)throw Error(data.error||'Gagal menyimpan materi');
   await reload();
   setNotice('Materi berhasil ditambahkan ke modul draft.');
   setLesson(v=>({...initialLesson,courseId:v.courseId,moduleId:v.moduleId}));
   setActiveStep(4);
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan materi');}
  finally{setBusy(false);}
 }

 async function publishCourse(item:Course){
  if(busy||item.status!=='draft')return;
  if(!window.confirm('Publikasikan kursus "'+item.title+'"? Setelah dipublikasikan, materi terkunci dan tidak dapat diubah.'))return;
  setBusy(true);setError('');setNotice('');
  try{
   const r=await fetch('/api/class/'+classId+'/lms',{
    method:'POST',headers:{...headers(),'Content-Type':'application/json'},
    body:JSON.stringify({action:'publish_course',courseId:item.id})
   });
   const data=await r.json();
   if(!r.ok)throw Error(data.error||'Publikasi ditolak. Pastikan semua modul berjenis Materi dan berisi pelajaran.');
   await reload();
   setNotice('Kursus terpublikasi dan tersedia untuk enrolment peserta dalam program ini.');
   if(editingId===item.id){setEditingId(null);setCourse(initialCourse);}
  }catch(e){setError(e instanceof Error?e.message:'Gagal mempublikasikan kursus');}
  finally{setBusy(false);}
 }

 function editCourse(item:Course){
  setEditingId(item.id);
  setCourse({code:item.code,title:item.title,description:item.description,
   deliveryMode:item.deliveryMode,passingGrade:item.passingGrade,sequentialModules:item.sequentialModules});
  setActiveStep(1);
  setActiveNav('kursus');
  document.getElementById('konfigurasi-kursus')?.scrollIntoView({behavior:'smooth',block:'start'});
 }

 function scrollToSection(id:string,step:StepId,nav:NavSection){
  setActiveStep(step);
  setActiveNav(nav);
  setSidebarOpen(false);
  document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'});
 }

 function toggleGroup(key:string){
  setOpenGroups(prev=>({...prev,[key]:!prev[key]}));
 }

 function toggleCourseExpand(courseId:string){
  setExpandedCourseIds(prev=>({...prev,[courseId]:!prev[courseId]}));
 }

 const draftCourses=useMemo(()=>catalog?catalog.courses.filter(c=>c.status==='draft'):[],[catalog]);
 const filteredCourses=useMemo(()=>{
  if(!catalog)return [];
  const q=searchQuery.trim().toLowerCase();
  if(!q)return catalog.courses;
  return catalog.courses.filter(c=>
   c.code.toLowerCase().includes(q)||
   c.title.toLowerCase().includes(q)||
   c.description.toLowerCase().includes(q)||
   c.status.toLowerCase().includes(q)||
   modes[c.deliveryMode].toLowerCase().includes(q)
  );
 },[catalog,searchQuery]);

 const selectedLessonModules=useMemo(()=>{
  if(!catalog||!lesson.courseId)return [];
  return catalog.courses.find(c=>c.id===lesson.courseId)?.modules.filter(m=>m.kind==='lesson')||[];
 },[catalog,lesson.courseId]);

 if(!LMS_ENABLED)notFound();

 return (
  <div className="lms-shell">
   {sidebarOpen&&<div className="lms-backdrop lg:hidden" onClick={()=>setSidebarOpen(false)} aria-hidden="true"/>}

   {/* Left Dark Enterprise Sidebar */}
   <aside className={'lms-sidebar'+(sidebarOpen?' is-open':'')} aria-label="Menu utama LMS">
    <div className="flex items-start justify-between gap-2">
     <a className="lms-sidebar-brand !flex-row items-center gap-2.5" href="/">
      <BrandLogoMark size="md" />
      <span className="flex flex-col">
       <span className="lms-sidebar-brand-title">Train<span className="lms-sidebar-brand-accent">Live</span></span>
       <span className="lms-sidebar-brand-sub">LMS Enterprise</span>
      </span>
     </a>
     <button type="button" onClick={()=>setSidebarOpen(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Tutup menu navigasi">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
     </button>
    </div>

    <nav className="lms-nav" aria-label="Navigasi LMS Enterprise">
     <a href={'/host/'+classId} className="lms-nav-item">
      <span className="lms-nav-item-left">
       <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>
       <span className="truncate">Beranda</span>
      </span>
     </a>

     <div>
      <button type="button" onClick={()=>toggleGroup('program')} className={'lms-nav-item'+(openGroups.program?' is-parent-open':'')} aria-expanded={openGroups.program}>
       <span className="lms-nav-item-left">
        <svg className="h-4 w-4 shrink-0 text-teal-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>
        <span className="truncate">Program &amp; Kursus</span>
       </span>
       <svg className={'h-3.5 w-3.5 shrink-0 transition-transform '+(openGroups.program?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      {openGroups.program&&(
       <div className="lms-nav-sublist">
        <button type="button" onClick={()=>scrollToSection('konfigurasi-kursus',1,'kursus')} className={'lms-nav-subitem'+(activeNav==='kursus'?' is-active':'')}>
         <span className="lms-nav-dot"/>
         <span className="truncate">Kursus &amp; Modul</span>
        </button>
        <button type="button" onClick={()=>scrollToSection('katalog-kursus',4,'katalog')} className={'lms-nav-subitem'+(activeNav==='katalog'?' is-active':'')}>
         <span className="lms-nav-dot"/>
         <span className="truncate">Katalog Kursus</span>
        </button>
        <button type="button" onClick={()=>scrollToSection('struktur-kurikulum',2,'kurikulum')} className={'lms-nav-subitem'+(activeNav==='kurikulum'?' is-active':'')}>
         <span className="lms-nav-dot"/>
         <span className="truncate">Kurikulum</span>
        </button>
        <button type="button" onClick={()=>scrollToSection('content-builder',3,'materi')} className={'lms-nav-subitem'+(activeNav==='materi'?' is-active':'')}>
         <span className="lms-nav-dot"/>
         <span className="truncate">Materi Pembelajaran</span>
        </button>
       </div>
      )}
     </div>

     <div>
      <button type="button" onClick={()=>toggleGroup('kelas')} className="lms-nav-item" aria-expanded={openGroups.kelas}>
       <span className="lms-nav-item-left">
        <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
        <span className="truncate">Pelaksanaan Kelas</span>
       </span>
       <svg className={'h-3.5 w-3.5 shrink-0 opacity-70 transition-transform '+(openGroups.kelas?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      {openGroups.kelas&&(
       <div className="lms-nav-sublist">
        <a href={'/host/'+classId} className="lms-nav-subitem"><span className="lms-nav-dot"/><span>Konsol Live</span></a>
        <a href={'/host/'+classId+'/admin'} className="lms-nav-subitem"><span className="lms-nav-dot"/><span>Manajemen Kelas</span></a>
       </div>
      )}
     </div>

     <div>
      <button type="button" onClick={()=>toggleGroup('peserta')} className="lms-nav-item" aria-expanded={openGroups.peserta}>
       <span className="lms-nav-item-left">
        <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <span className="truncate">Peserta &amp; Tenant</span>
       </span>
       <svg className={'h-3.5 w-3.5 shrink-0 opacity-70 transition-transform '+(openGroups.peserta?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      {openGroups.peserta&&(
       <div className="lms-nav-sublist">
        <a href={'/host/'+classId+'/admin'} className="lms-nav-subitem"><span className="lms-nav-dot"/><span>Profil Tenant &amp; Batch</span></a>
        <a href={'/host/'+classId+'/report'} className="lms-nav-subitem"><span className="lms-nav-dot"/><span>Daftar Partisipasi</span></a>
       </div>
      )}
     </div>

     <div>
      <button type="button" onClick={()=>toggleGroup('penilaian')} className="lms-nav-item" aria-expanded={openGroups.penilaian}>
       <span className="lms-nav-item-left">
        <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
        <span className="truncate">Penilaian &amp; Sertifikasi</span>
       </span>
       <svg className={'h-3.5 w-3.5 shrink-0 opacity-70 transition-transform '+(openGroups.penilaian?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      {openGroups.penilaian&&(
       <div className="lms-nav-sublist">
        <a href={'/host/'+classId+'/report'} className="lms-nav-subitem"><span className="lms-nav-dot"/><span>Rekap Skor &amp; Lembar Kerja</span></a>
       </div>
      )}
     </div>

     <a href={'/host/'+classId+'/report'} className="lms-nav-item">
      <span className="lms-nav-item-left">
       <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
       <span className="truncate">Laporan &amp; Analitik</span>
      </span>
     </a>

     <div>
      <button type="button" onClick={()=>toggleGroup('pengaturan')} className="lms-nav-item" aria-expanded={openGroups.pengaturan}>
       <span className="lms-nav-item-left">
        <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
        <span className="truncate">Pengaturan</span>
       </span>
       <svg className={'h-3.5 w-3.5 shrink-0 opacity-70 transition-transform '+(openGroups.pengaturan?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      {openGroups.pengaturan&&(
       <div className="lms-nav-sublist">
        <a href={'/host/'+classId+'/admin'} className="lms-nav-subitem"><span className="lms-nav-dot"/><span>Tema &amp; Identitas Kelas</span></a>
       </div>
      )}
     </div>
    </nav>

    {/* Quick Guide Sidebar Card */}
    <div className="lms-guide-card mt-6">
     <QuickGuideIllustration/>
     <h3>Panduan Cepat<br/>Membuat Kursus</h3>
     <button type="button" onClick={()=>{setGuideOpen(true);setSidebarOpen(false);}} className="lms-guide-btn">
      <span>Lihat Panduan</span>
      <span aria-hidden="true">→</span>
     </button>
    </div>
   </aside>

   {/* Right Main Workspace Column */}
   <div className="lms-main-col">
    {/* Sticky Top Utility Bar */}
    <header className="lms-topbar">
     <div className="relative flex min-w-0 items-center gap-2.5">
      <button type="button" onClick={()=>setSidebarOpen(true)} className="lms-icon-btn lg:hidden" aria-label="Buka menu navigasi">
       <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>

      <div className="relative">
       <button type="button" onClick={()=>setTopbarMenu(m=>m==='tenant'?'none':'tenant')} className="lms-tenant-btn" aria-expanded={topbarMenu==='tenant'}>
        <span className="lms-tenant-icon" aria-hidden="true">
         <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/></svg>
        </span>
        <span className="lms-tenant-name">{catalog?.organization.name||'TrainLive LMS Enterprise'}</span>
        <svg className="ml-1 h-4 w-4 shrink-0 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
       </button>

       {topbarMenu==='tenant'&&(
        <div className="lms-popover left-0 right-auto" role="dialog" aria-label="Informasi Tenant">
         <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">Tenant Aktif</p>
         <p className="mt-1 text-sm font-extrabold text-slate-900">{catalog?.organization.name||'Menunggu autentikasi'}</p>
         {catalog&&<p className="mt-1 text-xs text-slate-600">Program: <strong className="text-slate-800">{catalog.program.title}</strong> ({catalog.program.code})</p>}
         <div className="mt-3 flex gap-2 border-t border-slate-100 pt-2.5">
          <a href={'/host/'+classId+'/admin'} className="flex-1 rounded-lg bg-teal-50 px-3 py-1.5 text-center text-xs font-bold text-teal-800 no-underline hover:bg-teal-100">Manajemen Kelas</a>
          <a href={'/host/'+classId} className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-center text-xs font-bold text-slate-700 no-underline hover:bg-slate-50">Konsol Live</a>
         </div>
        </div>
       )}
      </div>
     </div>

     <div className="lms-topbar-actions">
      <div className="relative">
       <button type="button" onClick={()=>setTopbarMenu(m=>m==='notif'?'none':'notif')} className="lms-icon-btn" aria-label="Notifikasi LMS" aria-expanded={topbarMenu==='notif'}>
        <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        {(draftCourses.length>0||Boolean(notice))&&<span className="lms-badge-count">{draftCourses.length||1}</span>}
       </button>
       {topbarMenu==='notif'&&(
        <div className="lms-popover" role="dialog" aria-label="Ringkasan status kursus">
         <p className="text-xs font-extrabold text-slate-900">Status Katalog LMS</p>
         {notice&&<p className="mt-2 rounded-lg bg-teal-50 p-2.5 text-xs font-semibold text-teal-800">{notice}</p>}
         {draftCourses.length>0?(
          <div className="mt-2 space-y-1.5">
           <p className="text-[11px] font-semibold text-slate-500">{draftCourses.length} kursus berstatus Draft:</p>
           {draftCourses.slice(0,3).map(d=>(
            <button key={d.id} type="button" onClick={()=>{setTopbarMenu('none');scrollToSection('katalog-kursus',4,'katalog');}} className="block w-full rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-left text-xs hover:border-teal-200 hover:bg-teal-50/50">
             <span className="font-bold text-teal-700">{d.code}</span>
             <span className="block truncate font-semibold text-slate-800">{d.title}</span>
            </button>
           ))}
          </div>
         ):(
          <p className="mt-2 text-xs text-slate-500">Semua kursus yang terdaftar sudah terpublikasi atau belum ada draft aktif.</p>
         )}
        </div>
       )}
      </div>

      <button type="button" onClick={()=>{setTopbarMenu('none');setGuideOpen(true);}} className="lms-icon-btn" aria-label="Buka panduan cepat">
       <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
      </button>

      <div className="relative">
       <button type="button" onClick={()=>setTopbarMenu(m=>m==='admin'?'none':'admin')} className="lms-admin-btn" aria-expanded={topbarMenu==='admin'}>
        <span className="lms-admin-avatar" aria-hidden="true">
         <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </span>
        <span className="hidden sm:inline">Admin</span>
        <svg className="h-3.5 w-3.5 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
       </button>
       {topbarMenu==='admin'&&(
        <div className="lms-popover w-56" role="menu">
         <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">Navigasi Host</p>
         <a href={'/host/'+classId} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Konsol Live</a>
         <a href={'/host/'+classId+'/admin'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Manajemen Kelas</a>
         <a href={'/host/'+classId+'/report'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Laporan &amp; Analitik</a>
         {mode==='sso_ready'&&(
          <button type="button" onClick={()=>void logout()} className="mt-1.5 block w-full rounded-lg border-t border-slate-100 px-2.5 pt-2.5 pb-1.5 text-left text-xs font-bold text-rose-700 hover:bg-rose-50">Keluar Sesi Staf</button>
         )}
        </div>
       )}
      </div>
     </div>
    </header>

    {/* Hero Banner + Summary KPI Cards */}
    <section className="lms-hero-wrap" aria-labelledby="lms-page-title">
     <div className="lms-hero-inner">
      <div className="lms-hero-copy">
       <p className="lms-hero-eyebrow">LEARNING MANAGEMENT SYSTEM</p>
       <h1 id="lms-page-title">Course &amp; Module Builder</h1>
       <p>Rancang kursus, susun kurikulum, dan kelola materi pembelajaran secara terstruktur dan mudah.</p>
      </div>

      {catalog&&(
       <div className="lms-kpi-grid" aria-label="Ringkasan katalog">
        <div className="lms-kpi-card">
         <span className="lms-kpi-icon" aria-hidden="true">
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/></svg>
         </span>
         <div className="min-w-0 flex-1">
          <p className="lms-kpi-label">Klien / Tenant</p>
          <p className="lms-kpi-value line-clamp-2 break-words">{catalog.organization.name}</p>
         </div>
        </div>

        <div className="lms-kpi-card">
         <span className="lms-kpi-icon" aria-hidden="true">
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>
         </span>
         <div className="min-w-0 flex-1">
          <p className="lms-kpi-label">Program</p>
          <p className="lms-kpi-value line-clamp-2 break-words">{catalog.program.title}</p>
          <p className="lms-kpi-sub">{catalog.program.code}</p>
         </div>
        </div>

        <button type="button" onClick={()=>scrollToSection('katalog-kursus',4,'katalog')} className="lms-kpi-card justify-between">
         <span className="flex min-w-0 items-center gap-3.5">
          <span className="lms-kpi-icon" aria-hidden="true">
           <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </span>
          <span className="min-w-0">
           <span className="lms-kpi-label block">Kursus Terdaftar</span>
           <span className="mt-0.5 flex items-baseline gap-1.5">
            <span className="lms-kpi-count">{catalog.courses.length}</span>
            <span className="text-sm font-extrabold text-slate-900">Kursus</span>
           </span>
          </span>
         </span>
         <svg className="h-4 w-4 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m9 18 6-6-6-6"/></svg>
        </button>
       </div>
      )}
     </div>
    </section>

    <main className="lms-content" onClick={()=>{if(topbarMenu!=='none')setTopbarMenu('none');}}>
     {/* 4-Step Progress Stepper */}
     {catalog&&(
      <div className="lms-stepper-wrap">
       <nav className="lms-stepper" aria-label="Langkah pembuatan kursus">
        {STEPS.map((step,index)=>(
         <div key={step.id} className="flex items-center gap-2 sm:gap-4">
          <button type="button" onClick={()=>scrollToSection(step.target,step.id,step.nav)} className={'lms-step'+(activeStep===step.id?' is-active':'')}>
           <span className="lms-step-num">{step.id}</span>
           <span>
            <span className="lms-step-title">{step.title}</span>
            <span className="lms-step-desc">{step.desc}</span>
           </span>
          </button>
          {index<STEPS.length-1&&(
           <svg className="lms-step-sep h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          )}
         </div>
        ))}
       </nav>
      </div>
     )}

     {/* Auth / Loading / Feedback States */}
     <div className={catalog?'space-y-4':'mt-6 space-y-4'}>
      {mode==='checking'&&<div role="status" className="lms-card text-sm font-semibold text-slate-700">Memeriksa akses administrator…</div>}
      {mode==='unavailable'&&<div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Status autentikasi tidak tersedia. <button type="button" className="ml-1 font-bold underline" onClick={()=>setRetry(n=>n+1)}>Coba lagi</button></div>}
      {mode==='blocked'&&<div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">ID kelas tidak valid atau SSO/MFA belum diaktifkan. Pengelolaan LMS dikunci.</div>}
      {mode==='sso_login'&&(
       <div className="lms-card flex flex-wrap items-center justify-between gap-4">
        <div>
         <h2 className="text-base font-extrabold text-slate-900">Autentikasi Administrator Diperlukan</h2>
         <p className="mt-1 text-xs text-slate-600">Masuk melalui SSO + MFA untuk membuka Course &amp; Module Builder pada kelas ini.</p>
        </div>
        <a href={'/api/auth/staff/start?classId='+encodeURIComponent(classId)} className="lms-btn-primary no-underline">Masuk melalui SSO + MFA</a>
       </div>
      )}
      {mode==='manual'&&(
       <div className="lms-card max-w-md border-amber-200 bg-amber-50/70">
        <label className="lms-label" htmlFor="lms-staff-token">Token staf (hanya untuk staging)</label>
        <input id="lms-staff-token" className="lms-input" type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} placeholder="Masukkan token staf staging"/>
       </div>
      )}
      {error&&(
       <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        <span>{error}</span>
        <button type="button" onClick={()=>setError('')} className="text-xs font-bold text-rose-600 hover:text-rose-900" aria-label="Tutup pesan kesalahan">✕</button>
       </div>
      )}
      {notice&&(
       <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">
        <span>{notice}</span>
        <button type="button" onClick={()=>setNotice('')} className="text-xs font-bold text-teal-700 hover:text-teal-950" aria-label="Tutup notifikasi">✕</button>
       </div>
      )}
      {access&&!catalog&&!error&&<div role="status" className="lms-card text-sm text-slate-600">Memuat katalog LMS…</div>}
     </div>

     {catalog&&(
      <>
       {/* Row 1: 01. Konfigurasi Kursus & 02. Struktur Kurikulum */}
       <div className="mt-4 grid items-start gap-5 lg:grid-cols-2">
        {/* 01. Konfigurasi Kursus */}
        <form id="konfigurasi-kursus" onSubmit={submitCourse} onFocus={()=>setActiveStep(1)} className="lms-card scroll-mt-20 space-y-4" aria-labelledby="course-form-title">
         <div className="lms-card-head">
          <span className="lms-card-icon" aria-hidden="true">
           <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
          </span>
          <div className="min-w-0 flex-1">
           <div className="flex flex-wrap items-center gap-2">
            <h2 id="course-form-title" className="lms-card-title">{editingId?'01. Ubah Parameter Kursus':'01. Konfigurasi Kursus'}</h2>
            {editingId&&<span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">Mode Edit</span>}
           </div>
           <p className="lms-card-sub">Tentukan identitas, metode, dan deskripsi kursus.</p>
          </div>
         </div>

         <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
           <label className="lms-label" htmlFor="lms-course-code">Kode Kursus<span className="lms-label-req">*</span></label>
           <input className="lms-input" id="lms-course-code" required pattern="[A-Z][A-Z0-9_-]{2,31}" maxLength={32} disabled={Boolean(editingId)} value={course.code} onChange={e=>setCourse(v=>({...v,code:e.target.value.toUpperCase()}))} placeholder="CTC-MOD-03"/>
          </div>
          <div>
           <label className="lms-label" htmlFor="lms-mode">Mode Pembelajaran</label>
           <select className="lms-select" id="lms-mode" value={course.deliveryMode} onChange={e=>setCourse(v=>({...v,deliveryMode:e.target.value as Course['deliveryMode']}))}>
            <option value="live">Live Training</option>
            <option value="self_paced">Self-Paced</option>
            <option value="blended">Blended Learning</option>
           </select>
          </div>

          <div className="sm:col-span-2">
           <label className="lms-label" htmlFor="lms-course-title">Judul Kursus<span className="lms-label-req">*</span></label>
           <input className="lms-input" id="lms-course-title" required minLength={3} maxLength={160} value={course.title} onChange={e=>setCourse(v=>({...v,title:e.target.value}))} placeholder="Contoh: Penanganan Pengaduan & Layanan Inklusif"/>
          </div>

          <div className="sm:col-span-2">
           <label className="lms-label" htmlFor="lms-course-desc">Deskripsi Kursus</label>
           <textarea className="lms-textarea" id="lms-course-desc" maxLength={2000} value={course.description} onChange={e=>setCourse(v=>({...v,description:e.target.value}))} placeholder="Tujuan dan ruang lingkup pembelajaran"/>
          </div>

          <div>
           <label className="lms-label" htmlFor="lms-grade">Passing Grade</label>
           <div className="lms-input-group">
            <input className="lms-input has-suffix" id="lms-grade" type="number" min={0} max={100} required value={course.passingGrade} onChange={e=>setCourse(v=>({...v,passingGrade:Number(e.target.value)}))}/>
            <span className="lms-input-suffix" aria-hidden="true">%</span>
           </div>
          </div>

          <div className="flex items-end pb-1.5">
           <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-slate-700">
            <input type="checkbox" className="h-4 w-4 rounded accent-[#0b7a6b]" checked={course.sequentialModules} onChange={e=>setCourse(v=>({...v,sequentialModules:e.target.checked}))}/>
            <span>Modul Berurutan</span>
           </label>
          </div>
         </div>

         <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button className="lms-btn-primary" disabled={busy} type="submit">
           <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><path d="m9 15 2 2 4-4"/></svg>
           <span>{busy?'Menyimpan…':editingId?'Simpan Perubahan':'Buat Kursus Draft'}</span>
          </button>
          <button className="lms-btn-secondary" type="button" disabled={busy} onClick={()=>{setEditingId(null);setCourse(initialCourse);}}>
           <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
           <span>{editingId?'Batal Edit':'Reset'}</span>
          </button>
         </div>
        </form>

        {/* 02. Struktur Kurikulum */}
        <form id="struktur-kurikulum" onSubmit={submitModule} onFocus={()=>setActiveStep(2)} className="lms-card scroll-mt-20 space-y-4" aria-labelledby="module-form-title">
         <div className="lms-card-head">
          <span className="lms-card-icon" aria-hidden="true">
           <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>
          </span>
          <div className="min-w-0 flex-1">
           <h2 id="module-form-title" className="lms-card-title">02. Struktur Kurikulum</h2>
           <p className="lms-card-sub">Tambahkan modul, atur jenis, dan durasi pembelajaran.</p>
          </div>
         </div>

         <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
           <label className="lms-label" htmlFor="lms-module-course">Pilih Kursus<span className="lms-label-req">*</span></label>
           <select id="lms-module-course" className="lms-select" required value={moduleForm.courseId} onChange={e=>setModuleForm(v=>({...v,courseId:e.target.value}))}>
            <option value="">Pilih kursus draft</option>
            {draftCourses.map(c=><option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}
           </select>
          </div>

          <div>
           <label className="lms-label" htmlFor="lms-module-key">Kode Modul<span className="lms-label-req">*</span></label>
           <input id="lms-module-key" className="lms-input" required pattern="[A-Z][A-Z0-9_-]{1,31}" maxLength={32} value={moduleForm.moduleKey} onChange={e=>setModuleForm(v=>({...v,moduleKey:e.target.value.toUpperCase()}))} placeholder="MOD02"/>
          </div>

          <div>
           <label className="lms-label" htmlFor="lms-module-kind">Jenis Modul</label>
           <select id="lms-module-kind" className="lms-select" value={moduleForm.kind} onChange={e=>setModuleForm(v=>({...v,kind:e.target.value as Module['kind']}))}>
            <option value="lesson">Materi / Lesson</option>
            <option value="assessment">Assessment</option>
            <option value="live_session">Live Session</option>
           </select>
          </div>

          <div className="sm:col-span-2">
           <label className="lms-label" htmlFor="lms-module-title">Judul Modul<span className="lms-label-req">*</span></label>
           <input id="lms-module-title" className="lms-input" required minLength={3} maxLength={160} value={moduleForm.title} onChange={e=>setModuleForm(v=>({...v,title:e.target.value}))} placeholder="Contoh: Analisis Akar Masalah & Bukti Audit"/>
          </div>

          <div>
           <label className="lms-label" htmlFor="lms-module-duration">Estimasi Durasi (menit)</label>
           <div className="lms-input-group">
            <span className="lms-input-prefix" aria-hidden="true">
             <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
            </span>
            <input id="lms-module-duration" className="lms-input has-prefix" type="number" min={1} max={10080} value={moduleForm.estimatedMinutes} onChange={e=>setModuleForm(v=>({...v,estimatedMinutes:Number(e.target.value)}))}/>
           </div>
          </div>
         </div>

         <div className="pt-1">
          <button className="lms-btn-primary" type="submit" disabled={busy||!moduleForm.courseId}>
           <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>
           <span>{busy?'Menyimpan…':'Tambah Modul'}</span>
          </button>
         </div>

         <div className="lms-info-box">
          <svg className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
          <span>Modul berisi struktur materi, aktivitas, dan asesmen yang akan dinilai. Modul assessment dan live session menunggu engine penilaian dirilis sebelum publikasi.</span>
         </div>
        </form>
       </div>

       {/* Row 2: 03. Content Builder (Wide) + Tips Praktis (Right Sidebar Card) */}
       <div className="mt-5 grid items-stretch gap-5 lg:grid-cols-12">
        {/* 03. Content Builder */}
        <form id="content-builder" onSubmit={submitLesson} onFocus={()=>setActiveStep(3)} className="lms-card scroll-mt-20 space-y-4 lg:col-span-8" aria-labelledby="lesson-form-title">
         <div className="lms-card-head">
          <span className="lms-card-icon" aria-hidden="true">
           <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>
          </span>
          <div className="min-w-0 flex-1">
           <h2 id="lesson-form-title" className="lms-card-title">03. Content Builder</h2>
           <p className="mt-0.5 text-[13px] font-bold text-slate-800">Tambah materi pembelajaran</p>
           <p className="lms-card-sub">Kelola berbagai jenis materi seperti teks, tautan video, PDF, dan bahan bacaan HTTPS.</p>
          </div>
         </div>

         <div className="grid gap-3.5 md:grid-cols-2">
          <div>
           <label className="lms-label" htmlFor="lesson-course">Kursus Draft<span className="lms-label-req">*</span></label>
           <select id="lesson-course" className="lms-select" required value={lesson.courseId} onChange={e=>{
            const nextCourseId=e.target.value;
            const nextMods=catalog.courses.find(c=>c.id===nextCourseId)?.modules.filter(m=>m.kind==='lesson')||[];
            setLesson(v=>({...v,courseId:nextCourseId,moduleId:nextMods[0]?.id||''}));
           }}>
            <option value="">Pilih kursus draft</option>
            {draftCourses.map(c=><option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}
           </select>
          </div>

          <div>
           <label className="lms-label" htmlFor="lesson-module">Modul Materi<span className="lms-label-req">*</span></label>
           <select id="lesson-module" className="lms-select" required value={lesson.moduleId} onChange={e=>setLesson(v=>({...v,moduleId:e.target.value}))}>
            <option value="">Pilih modul</option>
            {selectedLessonModules.map(m=><option key={m.id} value={m.id}>{m.moduleKey} — {m.title}</option>)}
           </select>
          </div>

          <div>
           <label className="lms-label" htmlFor="lesson-key">Kode Materi<span className="lms-label-req">*</span></label>
           <input id="lesson-key" className="lms-input" required pattern="[A-Z][A-Z0-9_-]{1,31}" maxLength={32} placeholder="LESSON02" value={lesson.lessonKey} onChange={e=>setLesson(v=>({...v,lessonKey:e.target.value.toUpperCase()}))}/>
          </div>

          <div>
           <label className="lms-label" htmlFor="lesson-type">Format Materi</label>
           <select id="lesson-type" className="lms-select" value={lesson.contentType} onChange={e=>setLesson(v=>({...v,contentType:e.target.value as Lesson['contentType']}))}>
            <option value="text">Teks</option>
            <option value="link">Tautan bacaan</option>
            <option value="video">Tautan video</option>
            <option value="pdf">Tautan PDF</option>
           </select>
          </div>

          <div className="md:col-span-2">
           <label className="lms-label" htmlFor="lesson-title">Judul Materi<span className="lms-label-req">*</span></label>
           <input id="lesson-title" className="lms-input" minLength={3} maxLength={160} required value={lesson.title} onChange={e=>setLesson(v=>({...v,title:e.target.value}))} placeholder="Contoh: Menyusun Tindakan Korektif dan Preventif 30 Hari"/>
          </div>

          {lesson.contentType!=='text'&&(
           <div className="md:col-span-2">
            <label className="lms-label" htmlFor="lesson-url">URL HTTPS<span className="lms-label-req">*</span></label>
            <input id="lesson-url" className="lms-input" type="url" pattern="https://.*" maxLength={2048} required value={lesson.externalUrl} onChange={e=>setLesson(v=>({...v,externalUrl:e.target.value}))} placeholder="https://example.org/materi.pdf"/>
           </div>
          )}

          <div className="md:col-span-2">
           <label className="lms-label" htmlFor="lesson-body">{lesson.contentType==='text'?<>Isi Materi<span className="lms-label-req">*</span></>:'Deskripsi Materi (opsional)'}</label>
           <textarea id="lesson-body" className="lms-textarea min-h-[104px]" maxLength={10000} required={lesson.contentType==='text'} value={lesson.body} onChange={e=>setLesson(v=>({...v,body:e.target.value}))} placeholder="Tuliskan materi pembelajaran tanpa data sensitif pelanggan"/>
          </div>
         </div>

         <div className="pt-1">
          <button className="lms-btn-primary" type="submit" disabled={busy||!lesson.courseId||!lesson.moduleId}>
           <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
           <span>{busy?'Menyimpan…':'Simpan Materi'}</span>
          </button>
         </div>
        </form>

        {/* Tips Praktis Side Card */}
        <aside className="lms-card flex flex-col justify-between lg:col-span-4" aria-labelledby="tips-title">
         <div>
          <div className="lms-card-head mb-4">
           <span className="lms-card-icon is-amber" aria-hidden="true">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z"/></svg>
           </span>
           <div className="flex items-center pt-1.5">
            <h2 id="tips-title" className="lms-card-title">Tips Praktis</h2>
           </div>
          </div>

          <ul className="space-y-3 text-[13px] leading-relaxed text-slate-700">
           {[
            'Gunakan kode yang konsisten (CTC-MOD, MOD, LESSON).',
            'Susun modul secara berurutan dan logis.',
            'Siapkan materi berformat beragam (teks, video, PDF).',
            'Tetapkan passing grade sesuai tujuan pembelajaran.'
           ].map(tip=>(
            <li key={tip} className="flex items-start gap-2.5">
             <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-teal-50 text-[#0b7a6b]" aria-hidden="true">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8"><polyline points="20 6 9 17 4 12"/></svg>
             </span>
             <span>{tip}</span>
            </li>
           ))}
          </ul>
         </div>

         <div className="mt-5 overflow-hidden rounded-xl bg-white pt-2 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/lms/tips-illustration.jpg" alt="Ilustrasi penyusunan materi pembelajaran digital" className="mx-auto max-h-52 w-auto object-contain"/>
         </div>
        </aside>
       </div>

       {/* Row 3: 04. Katalog Kursus Klien */}
       <section id="katalog-kursus" className="mt-8 scroll-mt-20" aria-labelledby="course-list-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
         <div className="flex items-center gap-3">
          <span className="lms-card-icon" aria-hidden="true">
           <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
          </span>
          <div>
           <h2 id="course-list-title" className="lms-card-title">04. Katalog Kursus Klien</h2>
           <p className="lms-card-sub">Daftar kursus yang telah dibuat untuk tenant/klien.</p>
          </div>
         </div>

         <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <div className="lms-input-group flex-1 sm:w-64 sm:flex-none">
           <span className="lms-input-prefix" aria-hidden="true">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
           </span>
           <input type="search" value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} className="lms-input has-prefix" placeholder="Cari kursus…" aria-label="Cari kursus dalam katalog"/>
          </div>

          <button type="button" disabled={reloading} onClick={()=>void reload().catch(e=>setError(e instanceof Error?e.message:'Gagal memuat katalog'))} className="lms-btn-secondary">
           <svg className={'h-3.5 w-3.5'+(reloading?' animate-spin':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
           <span>{reloading?'Memuat…':'Muat Ulang'}</span>
          </button>
         </div>
        </div>

        {!catalog.courses.length?(
         <div className="lms-card py-10 text-center text-sm text-slate-600">
          Belum ada kursus. Gunakan formulir <strong>01. Konfigurasi Kursus</strong> di atas untuk membuat kursus pertama.
         </div>
        ):!filteredCourses.length?(
         <div className="lms-card py-8 text-center text-sm text-slate-600">
          Tidak ditemukan kursus yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
          <button type="button" onClick={()=>setSearchQuery('')} className="ml-2 font-bold text-teal-700 underline">Hapus filter</button>
         </div>
        ):(
         <div className="grid gap-4 xl:grid-cols-2">
          {filteredCourses.map((item,idx)=>{
           const totalLessons=item.modules.reduce((sum,m)=>sum+(m.lessons?.length||0),0);
           const totalMinutes=item.modules.reduce((sum,m)=>sum+(m.estimatedMinutes||0),0);
           const canPublish=item.status==='draft'&&item.modules.length>0&&!item.modules.some(m=>m.kind!=='lesson'||!m.lessons?.length);
           const isExpanded=Boolean(expandedCourseIds[item.id]);
           const coverSrc=COURSE_COVERS[idx%COURSE_COVERS.length];
           const statusClass=item.status==='published'?'is-published':item.status==='draft'?'is-draft':'is-archived';

           return (
            <article key={item.id} className="lms-course-card flex flex-col justify-between">
             <div className="flex items-start gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={coverSrc} alt="" className="lms-course-thumb"/>
              <div className="min-w-0 flex-1">
               <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold tracking-wider text-[#0b7a6b]">{item.code}</span>
                <div className="flex items-center gap-1.5">
                 <span className={'lms-status-pill '+statusClass}>{item.status}</span>
                 <button type="button" onClick={()=>toggleCourseExpand(item.id)} className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-expanded={isExpanded} aria-label={'Lihat detail modul '+item.title}>
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>
                 </button>
                </div>
               </div>

               <h3 className="mt-1 text-[15px] font-extrabold leading-snug text-slate-900">{item.title}</h3>
               {item.description&&<p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">{item.description}</p>}

               <div className="lms-course-meta">
                <span className="lms-course-meta-item">
                 <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
                 <span>{modes[item.deliveryMode]}</span>
                </span>
                <span className="lms-course-meta-item">
                 <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h7"/></svg>
                 <span>{totalLessons>0?totalLessons+' Topik':item.modules.length+' Modul'}</span>
                </span>
                <span className="lms-course-meta-item">
                 <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
                 <span>± {totalMinutes} menit</span>
                </span>
               </div>
              </div>
             </div>

             {/* Compact Actions & Module Toggle Footer */}
             <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
               <button type="button" onClick={()=>toggleCourseExpand(item.id)} className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2.5 py-1.5 font-bold text-slate-700 hover:bg-teal-50 hover:text-teal-800">
                <span>Modul ({item.modules.length})</span>
                <svg className={'h-3.5 w-3.5 transition-transform '+(isExpanded?'rotate-180':'')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6"/></svg>
               </button>
               <span className="rounded-lg bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600">Lulus ≥ {item.passingGrade}%</span>
               <span className="rounded-lg bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600">{item.sequentialModules?'Berurutan':'Bebas urutan'}</span>
              </div>

              {item.status==='draft'?(
               <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={()=>editCourse(item)} className="rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50">Ubah Parameter</button>
                <button type="button" disabled={busy||!canPublish} title={canPublish?'Publikasikan kursus untuk peserta':'Tambahkan minimal 1 modul berjenis Materi beserta pelajarannya terlebih dahulu'} onClick={()=>void publishCourse(item)} className="rounded-lg bg-[#0b7a6b] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#096457] disabled:bg-slate-300">Publikasikan</button>
               </div>
              ):item.status==='published'?(
               <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0b7a6b]">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                <span>Terkunci · Tersedia untuk peserta</span>
               </span>
              ):null}
             </div>

             {/* Collapsible Module List */}
             {isExpanded&&(
              <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
               <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Daftar Modul ({item.modules.length})</p>
               {item.modules.length?(
                <ol className="space-y-2">
                 {item.modules.map(m=>(
                  <li key={m.id} className="rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-xs">
                   <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                     <strong className="text-slate-900">{m.position}. {m.title}</strong>
                     <span className="ml-2 rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">{kinds[m.kind]}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-slate-500">{m.lessons?.length||0} materi · {m.estimatedMinutes} mnt</span>
                   </div>
                   {m.lessons&&m.lessons.length>0&&(
                    <ul className="mt-1.5 space-y-1 border-t border-slate-100 pt-1.5 text-[11px] text-slate-600">
                     {m.lessons.map(l=>(
                      <li key={l.id} className="flex items-center justify-between gap-2">
                       <span className="truncate">• <span className="font-semibold text-slate-700">{l.lessonKey}</span> — {l.title}</span>
                       <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase text-slate-500">{l.contentType}</span>
                      </li>
                     ))}
                    </ul>
                   )}
                  </li>
                 ))}
                </ol>
               ):(
                <p className="text-xs text-slate-500">Belum ada modul pada kursus ini.</p>
               )}
              </div>
             )}
            </article>
           );
          })}
         </div>
        )}
       </section>
      </>
     )}
    </main>
   </div>

   {/* Quick Guide Modal */}
   {guideOpen&&(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]" onClick={()=>setGuideOpen(false)}>
     <div role="dialog" aria-modal="true" aria-labelledby="guide-modal-title" className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl" onClick={e=>e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3">
       <div>
        <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#0b7a6b]">Panduan Cepat LMS</p>
        <h2 id="guide-modal-title" className="mt-1 text-xl font-extrabold text-slate-900">4 Langkah Membuat &amp; Menerbitkan Kursus</h2>
       </div>
       <button type="button" onClick={()=>setGuideOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup panduan">✕</button>
      </div>

      <ol className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600">
       <li className="flex gap-3 rounded-xl bg-slate-50 p-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b7a6b] font-extrabold text-white">1</span>
        <div><strong className="block text-sm text-slate-900">Konfigurasi Kursus</strong>Tentukan kode unik (mis. <code className="font-mono text-teal-800">CTC-MOD-03</code>), judul, mode belajar, dan nilai batas lulus (Passing Grade). Kursus baru tersimpan sebagai <strong>Draft</strong>.</div>
       </li>
       <li className="flex gap-3 rounded-xl bg-slate-50 p-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b7a6b] font-extrabold text-white">2</span>
        <div><strong className="block text-sm text-slate-900">Susun Struktur Kurikulum</strong>Pilih kursus draft lalu tambahkan modul-modul dengan kode konsisten (<code className="font-mono text-teal-800">MOD01</code>, <code className="font-mono text-teal-800">MOD02</code>) dan estimasi durasi belajar.</div>
       </li>
       <li className="flex gap-3 rounded-xl bg-slate-50 p-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b7a6b] font-extrabold text-white">3</span>
        <div><strong className="block text-sm text-slate-900">Isi Materi di Content Builder</strong>Tambahkan pelajaran berupa teks langsung atau tautan HTTPS menuju video, PDF, dan bahan bacaan pada tiap modul bertipe Materi.</div>
       </li>
       <li className="flex gap-3 rounded-xl bg-slate-50 p-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b7a6b] font-extrabold text-white">4</span>
        <div><strong className="block text-sm text-slate-900">Tinjau &amp; Publikasikan</strong>Periksa daftar modul di <strong>Katalog Kursus Klien</strong>. Setelah lengkap, klik <strong>Publikasikan</strong> agar peserta program dapat mendaftar dan belajar.</div>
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
