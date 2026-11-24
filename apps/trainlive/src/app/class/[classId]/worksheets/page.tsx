'use client';

import {useParams} from 'next/navigation';
import {useEffect,useRef,useState} from 'react';
import {LMS_ENABLED} from '@/lib/lms-flags';
import {normalizeThemePreset,type ClassThemeBranding} from '@/lib/themes';

type Field={id:string;label:string;type:string;required?:boolean;options?:string[];hint?:string;validate?:string};
type WSPayload={
 fields?:Field[];completion_rule?:string;disclaimer?:string;note?:string;auto_generated_from?:string[];
 repeatable_group?:{min:number;max:number;label?:string;fields:Field[]}
};
type Worksheet={
 id:string;ws_key:string;title:string;module_no:number;slide_ref:number|null;
 payload:WSPayload;due_at:string;data_json:Record<string,unknown>|null;status:'draft'|'submitted'|null
};
type RedFlag={key:string;scenario:string;participant_choice:string;correct_option:string;
 is_correct:boolean;explanation?:string;legal_basis?:string};
type ParticipantInfo={displayName?:string;unit?:string};

const warning='Jangan menuliskan nama nasabah, nomor rekening, NIK, atau data rahasia bank.';
const LK1_FIELD_DESC:Record<string,string>={
 perilaku:'Uraikan perilaku atau kejadian yang menjadi trust breaker.',
 tahap:'Pilih tahap interaksi nasabah yang relevan.',
 dampak:'Jelaskan dampak yang dirasakan oleh nasabah.',
 risiko:'Pilih risiko utama yang muncul (dapat lebih dari satu).',
 pencegahan:'Usulan langkah konkret untuk mencegah kejadian serupa.',
 pic:'Penanggung jawab tindak lanjut atau area terkait.'
};
const initialGroup=()=>({masalah:'',tindakan:'',pic:'',indikator:'',target:'',bukti:''});
const initData=(w:Worksheet):Record<string,unknown>=>{
 if(w.data_json&&Object.keys(w.data_json).length)return w.data_json;
 if(w.payload.repeatable_group)return {initiatives:Array.from({length:w.payload.repeatable_group.min},initialGroup)};
 return {};
};

function HeroClipboardIllustration({showFlag=false}:{showFlag?:boolean}){
 return (
  <svg viewBox="0 0 250 170" className="h-full w-full" aria-hidden="true">
   <defs>
    <linearGradient id="wsBoardBg" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#1D6868"/>
     <stop offset="100%" stopColor="#0E444D"/>
    </linearGradient>
    <linearGradient id="wsPaper" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#F5FFFC"/>
     <stop offset="100%" stopColor="#D4F0EC"/>
    </linearGradient>
    <linearGradient id="wsLeaf" x1="0" y1="1" x2="1" y2="0">
     <stop offset="0%" stopColor="#26A68D"/>
     <stop offset="100%" stopColor="#B8F7C8"/>
    </linearGradient>
    <linearGradient id="wsPen" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#134C5C"/>
     <stop offset="50%" stopColor="#279A8F"/>
     <stop offset="100%" stopColor="#94F2DC"/>
    </linearGradient>
    <linearGradient id="wsRedFlag" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#F25449"/>
     <stop offset="100%" stopColor="#B92622"/>
    </linearGradient>
   </defs>
   {/* Soft glowing backdrop leaves */}
   <g opacity="0.88">
    <path d="M84 136 C56 128, 30 106, 24 84 C50 84, 74 102, 84 136 Z" fill="url(#wsLeaf)"/>
    <path d="M92 132 C68 108, 56 76, 62 52 C84 64, 98 96, 92 132 Z" fill="url(#wsLeaf)" opacity="0.82"/>
    <path d="M94 140 C70 142, 44 134, 30 118 C54 112, 78 122, 94 140 Z" fill="#64D6B8" opacity="0.72"/>
   </g>
   {/* Tilted Clipboard */}
   <g transform={showFlag?'translate(68 16) rotate(4)':'translate(92 14) rotate(7)'}>
    <rect x="0" y="10" width="112" height="134" rx="14" fill="url(#wsBoardBg)" stroke="#7EEAD4" strokeOpacity="0.45" strokeWidth="1.4"/>
    <rect x="8" y="18" width="96" height="118" rx="9" fill="url(#wsPaper)"/>
    {/* Clip */}
    <rect x="33" y="2" width="46" height="22" rx="7" fill="#D5F4EC" stroke="#7ED8C8" strokeWidth="1.2"/>
    <circle cx="56" cy="11" r="3.5" fill="#136F68"/>
    {/* Checklist rows */}
    {[38,66,94].map((y,idx)=>(
     <g key={y}>
      <rect x="19" y={y} width="18" height="18" rx="4.5" fill={idx<2?'#149483':'#8ED8CB'}/>
      <polyline points={`23,${y+9} 27,${y+13} 33,${y+5}`} fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
      <rect x="44" y={y+3} width={idx===1?46:50} height="4.5" rx="2.2" fill="#8FB5BF" fillOpacity="0.65"/>
      <rect x="44" y={y+11} width={idx===2?30:38} height="3.8" rx="1.9" fill="#A9C8D0" fillOpacity="0.55"/>
     </g>
    ))}
   </g>
   {showFlag?(
    /* Red Flag accent for LK2 Red Flag Sheet */
    <g transform="translate(178 18) rotate(14)">
     <path d="M8 10 C28 2, 42 22, 62 12 L56 48 C38 58, 22 38, 8 46 Z" fill="url(#wsRedFlag)"/>
     <rect x="3" y="4" width="5.5" height="130" rx="2.7" fill="#E6F7F4"/>
     <circle cx="5.7" cy="4" r="4.5" fill="#FFFFFF"/>
    </g>
   ):(
    /* Sleek Pen */
    <g transform="translate(148 118) rotate(-42)">
     <rect x="0" y="0" width="84" height="11" rx="5.5" fill="url(#wsPen)"/>
     <polygon points="0,1.5 -13,5.5 0,9.5" fill="#E8FFF8"/>
     <polygon points="-9,4.2 -13,5.5 -9,6.8" fill="#0B3B48"/>
     <rect x="66" y="1.5" width="6" height="8" rx="1" fill="#E8FFF8" fillOpacity="0.75"/>
    </g>
   )}
  </svg>
 );
}

function SidebarHelpIllustration(){
 return (
  <svg viewBox="0 0 132 80" className="mx-auto h-16 w-28" aria-hidden="true">
   <defs>
    <linearGradient id="wsHelpScr" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#6EF0D6"/>
     <stop offset="100%" stopColor="#0E8878"/>
    </linearGradient>
    <radialGradient id="wsHelpGlow" cx="54%" cy="60%" r="48%">
     <stop offset="0%" stopColor="#5BE3C8" stopOpacity="0.4"/>
     <stop offset="100%" stopColor="#5BE3C8" stopOpacity="0"/>
    </radialGradient>
   </defs>
   <ellipse cx="66" cy="54" rx="46" ry="18" fill="url(#wsHelpGlow)"/>
   <g transform="translate(46 14) skewY(-3)">
    <rect x="0" y="0" width="64" height="40" rx="5" fill="#17314A" stroke="#76A7C9" strokeWidth="1.4"/>
    <rect x="4" y="4" width="56" height="32" rx="2.5" fill="url(#wsHelpScr)"/>
    <circle cx="32" cy="20" r="8.5" fill="#FFFFFF" fillOpacity="0.22"/>
    <polygon points="29,15 29,25 38,20" fill="#FFFFFF"/>
   </g>
   <path d="M36 53h74l-5 8H41l-5-8Z" fill="#D9E8F2"/>
   <rect x="18" y="43" width="36" height="8.5" rx="2.2" fill="#F2B94B"/>
   <rect x="20" y="35" width="32" height="8" rx="2.2" fill="#2B5278"/>
   <rect x="22" y="27.5" width="29" height="8" rx="2.2" fill="#17A28E"/>
  </svg>
 );
}

function ChecklistIcon({fieldId}:{fieldId:string}){
 const id=fieldId.toLowerCase();
 if(id==='c1'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><ellipse cx="10" cy="7" rx="6" ry="2.5"/><path d="M4 7v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V7"/><path d="M4 12v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5"/><path d="M16 11.5c2.3.3 4 1.2 4 2.2v4c0 1.1-1.7 2-4 2.2"/></svg>;
 }
 if(id==='c2'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v18M5 21h14M6 7h12"/><path d="M6 7 3 13a3 3 0 0 0 6 0L6 7Z"/><path d="M18 7l-3 6a3 3 0 0 0 6 0l-3-6Z"/></svg>;
 }
 if(id==='c3'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H5l-2 2 1.2-4.2A8 8 0 1 1 21 12Z"/><circle cx="9.5" cy="12" r="1" fill="currentColor"/><circle cx="13" cy="12" r="1" fill="currentColor"/><circle cx="16.5" cy="12" r="1" fill="currentColor"/></svg>;
 }
 if(id==='c4'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.5a3.5 3.5 0 0 1 0 7"/></svg>;
 }
 if(id==='c5'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><polyline points="9 14 11 16 15 12"/></svg>;
 }
 if(id==='c6'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z"/><path d="M3 7l9 5 9-5M12 12v10"/></svg>;
 }
 if(id==='c7'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><polyline points="9 12 11 14 15 10"/></svg>;
 }
 if(id==='c8'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>;
 }
 if(id==='c9'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h2M14 14h2M8 18h2M14 18h2"/></svg>;
 }
 if(id==='c10'){
  return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><ellipse cx="12" cy="5" rx="7" ry="2.8"/><path d="M5 5v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V5"/><path d="M5 11v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6"/></svg>;
 }
 return <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/></svg>;
}

function FieldIcon({fieldId,fieldType}:{fieldId:string;fieldType:string}){
 const id=fieldId.toLowerCase();
 if(id.includes('perilaku')){
  return <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/></svg>;
 }
 if(id.includes('tahap')||id.includes('journey')){
  return <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H13a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h4.5"/></svg>;
 }
 if(id.includes('dampak')||id.includes('kelompok')||id.includes('unit')||id.includes('group')){
  return <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
 }
 if(id.includes('risiko')||id.includes('pencegahan')||id.includes('kekuatan')||id.includes('shield')||id.includes('valid')){
  return <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><polyline points="9 12 11 14 15 10"/></svg>;
 }
 if(id.includes('jawaban')||id.includes('status')||id.includes('penilaian')){
  return <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/></svg>;
 }
 if(id.includes('kondisi')||id.includes('gap')||id.includes('akar')){
  return <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/><path d="M11 8v3M11 14h.01"/></svg>;
 }
 if(id.includes('rencana')||id.includes('perbaikan')||id.includes('langkah')){
  return <svg className="h-[17px] w-[17px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>;
 }
 if(id.includes('masalah')||id.includes('problem')||id.includes('issue')){
  return <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/><path d="M12 7v4M12 14h.01"/></svg>;
 }
 if(id.includes('tindakan')||id.includes('action')||id.includes('aksi')){
  return <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>;
 }
 if(id.includes('pic')||id.includes('penanggung')||id.includes('owner')){
  return <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
 }
 if(id.includes('indikator')||id.includes('metric')||id.includes('kpi')){
  return <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>;
 }
 if(id.includes('target')||fieldType==='date'){
  return <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
 }
 if(id.includes('bukti')||id.includes('evidence')||id.includes('dokumen')){
  return <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>;
 }
 return <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>;
}

export default function Worksheets(){
 const id=useParams<{classId:string}>().classId;
 const [list,setList]=useState<Worksheet[]>([]);
 const [branding,setBranding]=useState<Partial<ClassThemeBranding>|null>(null);
 const [participant,setParticipant]=useState<ParticipantInfo|null>(null);
 const [drafts,setDrafts]=useState<Record<string,Record<string,unknown>>>({});
 const [dirty,setDirty]=useState<Record<string,boolean>>({});
 const revisions=useRef<Record<string,number>>({});
 const submitInProgress=useRef<Record<string,boolean>>({});
 const [active,setActive]=useState('');
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [message,setMessage]=useState('');
 const [sidebarOpen,setSidebarOpen]=useState(false);
 const [helpOpen,setHelpOpen]=useState(false);
 const [topbarMenu,setTopbarMenu]=useState<'none'|'notif'|'user'>('none');

 const current=list.find(x=>x.id===active);

 async function load(){
  try{
   const res=await fetch('/api/class/'+id+'/worksheets',{cache:'no-store'});
   if(!res.ok)throw Error(res.status===403?'Sesi tidak berlaku untuk kelas ini.':'Lembar kerja tidak tersedia.');
   const x=await res.json() as {worksheets:Worksheet[];branding?:Partial<ClassThemeBranding>;participant?:ParticipantInfo};
   setList(x.worksheets);
   if(x.branding)setBranding(x.branding);
   if(x.participant)setParticipant(x.participant);
   setDrafts(prev=>{
    const next={...prev};
    for(const w of x.worksheets)if(!(w.id in next))next[w.id]=initData(w);
    return next;
   });
   setActive(prev=>prev||x.worksheets[0]?.id||'');
  }catch(e){setError(e instanceof Error?e.message:'Gagal memuat');}
  finally{setLoading(false);}
 }

 useEffect(()=>{void load();},[id]);

 useEffect(()=>{
  function onKey(e:KeyboardEvent){
   if(e.key==='Escape'){setHelpOpen(false);setTopbarMenu('none');setSidebarOpen(false);}
  }
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[]);

 function update(wsId:string,key:string,value:unknown){
  revisions.current[wsId]=(revisions.current[wsId]||0)+1;
  setDrafts(prev=>({...prev,[wsId]:{...(prev[wsId]||{}),[key]:value}}));
  setDirty(prev=>({...prev,[wsId]:true}));
 }

 async function write(ws:Worksheet,submit:boolean){
  const revision=revisions.current[ws.id]||0;
  if(submit)submitInProgress.current[ws.id]=true;
  if(submit)setBusy(true);
  setMessage('');setError('');
  try{
   const data=drafts[ws.id]||{};
   const serialized=JSON.stringify(data);
   const hasDigits=/\b\d{10,16}\b/.test(serialized);
   const confirmNoSensitiveData=hasDigits
    ?window.confirm('Ada rangkaian angka panjang pada lembar kerja. Pastikan bukan NIK, nomor rekening, atau data rahasia bank. Lanjutkan?'):false;
   if(hasDigits&&!confirmNoSensitiveData)return;
   const res=await fetch('/api/class/'+id+'/worksheets',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({worksheetId:ws.id,data,submit,confirmNoSensitiveData})
   });
   const x=await res.json();
   if(!res.ok)throw Error(x.error||'Gagal menyimpan lembar kerja.');
   if(revision===(revisions.current[ws.id]||0))setDirty(prev=>({...prev,[ws.id]:false}));
   if(submit){
    setList(prev=>prev.map(w=>w.id===ws.id?{...w,status:'submitted',data_json:data}:w));
    setMessage('Lembar kerja berhasil dikirim dan terkunci. +'+x.pointsAwarded+' poin.');
   }else setMessage('Draf tersimpan.');
  }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan');}
  finally{if(submit){submitInProgress.current[ws.id]=false;setBusy(false);}}
 }

 useEffect(()=>{
  if(!current||current.status==='submitted'||!dirty[current.id]||submitInProgress.current[current.id])return;
  const timer=setTimeout(()=>{void write(current,false);},1400);
  return()=>clearTimeout(timer);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[drafts,active]);

 function renderField(f:Field,value:unknown,onChange:(v:unknown)=>void,prefix:string,inline=false){
  const key=prefix+'-'+f.id;
  if(f.type==='checkbox'){
   const isChecked=value===true;
   const isLocked=current?.status==='submitted';
   return (
    <label key={key} className={'ws-check-row'+(isChecked?' is-checked':'')+(isLocked?' is-disabled':'')}>
     <input type="checkbox" className="ws-check-input" checked={isChecked}
      onChange={e=>onChange(e.target.checked)} disabled={isLocked}/>
     <span className="ws-check-pill">
      <span className="ws-check-icon"><ChecklistIcon fieldId={f.id}/></span>
      <span className="min-w-0 flex-1">{f.label}</span>
     </span>
    </label>
   );
  }
  const strVal=String(value??'');
  const maxDisplay=strVal.length>500?3000:500;
  const control=f.type==='textarea'?(
   <div className="relative">
    <textarea id={key} value={strVal} maxLength={3000}
     onChange={e=>onChange(e.target.value)} disabled={current?.status==='submitted'}
     placeholder={f.hint||''} className="field-input ws-input ws-textarea"/>
    <span className="ws-char-count" aria-hidden="true">{strVal.length}/{maxDisplay}</span>
   </div>
  ):f.type==='select'?(
   <select id={key} className="field-input ws-input" value={strVal}
    onChange={e=>onChange(e.target.value)} disabled={current?.status==='submitted'}>
    <option value="">Pilih jawaban</option>
    {(f.options||[]).map(o=><option value={o} key={o}>{o}</option>)}
   </select>
  ):f.type==='multiselect'?(
   <fieldset id={key} className="ws-multi-box">
    <legend className="sr-only">{f.label}</legend>
    {(f.options||[]).map(o=>{
     const checked=Array.isArray(value)&&value.includes(o);
     const locked=current?.status==='submitted';
     return (
      <label key={o} className={'ws-multi-opt'+(checked?' is-selected':'')+(locked?' is-disabled':'')}>
       <input type="checkbox" className="ws-check-input"
        checked={checked} disabled={locked}
        onChange={e=>{
         const previous=Array.isArray(value)?value as string[]:[];
         onChange(e.target.checked?[...previous,o]:previous.filter(x=>x!==o));
        }}/>
       <span>{o}</span>
      </label>
     );
    })}
   </fieldset>
  ):(
   <input id={key} className="field-input ws-input" type={f.type==='date'?'date':'text'}
    maxLength={3000} value={strVal} disabled={current?.status==='submitted'}
    onChange={e=>onChange(e.target.value)} placeholder={f.hint||''}/>
  );

  if(inline){
   const desc=current?.ws_key==='LK1'?LK1_FIELD_DESC[f.id]:undefined;
   return (
    <div key={key} className="ws-field-row-inline">
     <div className="ws-field-inline-left">
      <span className="ws-field-inline-icon">
       <FieldIcon fieldId={f.id} fieldType={f.type}/>
      </span>
      <div className="min-w-0">
       <label htmlFor={f.type==='multiselect'?undefined:key} className="ws-field-label mb-0">
        {f.label}{f.required?<span className="ml-1 text-[#d1492f]">*</span>:null}
       </label>
       {desc&&<span className="ws-field-inline-hint">{desc}</span>}
      </div>
     </div>
     <div className="ws-field-body">{control}</div>
    </div>
   );
  }

  return (
   <div key={key} className="ws-field-row">
    <span className="ws-field-icon">
     <FieldIcon fieldId={f.id} fieldType={f.type}/>
    </span>
    <div className="ws-field-body">
     <label htmlFor={key} className="ws-field-label">
      {f.label}{f.required?<span className="ml-1 text-[#d1492f]">*</span>:null}
     </label>
     {control}
    </div>
   </div>
  );
 }

 const data=current?drafts[current.id]||{}:{};
 const redflags=(data.red_flags||[]) as RedFlag[];
 const group=current?.payload.repeatable_group;
 const initiatives=Array.isArray(data.initiatives)?data.initiatives as Record<string,unknown>[]:[];
 const submittedCount=list.filter(w=>w.status==='submitted').length;
 const pendingCount=Math.max(0,list.length-submittedCount);
 const progressPct=list.length?Math.round((100*submittedCount)/list.length):0;
 const participantName=participant?.displayName||'Peserta';

 return (
  <div className="ws-shell" data-tl-theme={normalizeThemePreset(branding?.themePreset)}>
   {sidebarOpen&&<div className="lms-backdrop lg:hidden" onClick={()=>setSidebarOpen(false)} aria-hidden="true"/>}

   {/* Left Dark Navigation Sidebar */}
   <aside className={'ws-sidebar'+(sidebarOpen?' is-open':'')} aria-label="Menu Ruang Peserta">
    <div className="flex items-start justify-between gap-2">
     <a href={'/class/'+id} className="lrn-brand">
      <span className="lrn-brand-mark" aria-hidden="true">
       <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.3"><path d="m8 5 11 7-11 7V5Z" strokeLinejoin="round"/></svg>
      </span>
      <span>
       <span className="lrn-brand-title">Train<span className="lrn-brand-accent">Live</span></span>
       <span className="lrn-brand-sub">LMS</span>
      </span>
     </a>
     <button type="button" onClick={()=>setSidebarOpen(false)} className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Tutup menu navigasi">
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
     </button>
    </div>

    <nav className="lrn-nav" aria-label="Navigasi peserta">
     <a href={'/class/'+id} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>
      <span>Beranda</span>
     </a>

     <a href={'/class/'+id} className="lrn-nav-item justify-between">
      <span className="flex items-center gap-2.5">
       <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 9h8M8 13h6"/></svg>
       <span>Kelas Saya</span>
      </span>
     </a>

     <button type="button" onClick={()=>setSidebarOpen(false)} className="lrn-nav-item is-active">
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/></svg>
      <span>Lembar Kerja</span>
     </button>

     {LMS_ENABLED&&(
      <a href={'/class/'+id+'/learn'} className="lrn-nav-item">
       <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
       <span>Materi &amp; Modul</span>
      </a>
     )}

     <button type="button" onClick={()=>{setSidebarOpen(false);document.getElementById('progres-aktivitas')?.scrollIntoView({behavior:'smooth'});}} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
      <span>Progres Belajar</span>
     </button>

     <a href={LMS_ENABLED?'/class/'+id+'/learn':'/class/'+id} className="lrn-nav-item">
      <svg className="h-4 w-4 shrink-0 opacity-85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="8" r="5"/><path d="M9 13 7 22l5-3 5 3-2-9"/></svg>
      <span>Sertifikat</span>
     </a>
    </nav>

    {/* Sidebar Help Card */}
    <div className="lrn-guide-card">
     <SidebarHelpIllustration/>
     <h3>Butuh Bantuan?</h3>
     <p>Panduan pengisian lembar kerja, penyimpanan draf, dan pengumpulan TrainLive.</p>
     <button type="button" onClick={()=>{setHelpOpen(true);setSidebarOpen(false);}} className="lrn-guide-btn">
      <span>Lihat Bantuan</span>
      <span aria-hidden="true">→</span>
     </button>
    </div>
   </aside>

   {/* Right Main Workspace */}
   <div className="ws-main-col">
    {/* Sticky Top Utility Bar */}
    <header className="ws-topbar">
     <div className="flex min-w-0 items-center gap-2.5">
      <button type="button" onClick={()=>setSidebarOpen(true)} className="lms-icon-btn lg:hidden" aria-label="Buka menu navigasi">
       <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
       <a href={'/class/'+id} className="font-semibold text-[#5a7384] no-underline hover:text-[#0b7a6b]">Ruang Peserta</a>
       <span className="text-slate-300" aria-hidden="true">/</span>
       <span className="font-extrabold text-[#0b2338]">Lembar Kerja</span>
      </nav>
     </div>

     <div className="lms-topbar-actions">
      <div className="relative">
       <button type="button" onClick={()=>setTopbarMenu(m=>m==='notif'?'none':'notif')} className="lms-icon-btn" aria-label="Status lembar kerja" aria-expanded={topbarMenu==='notif'}>
        <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        {pendingCount>0&&<span className="lms-badge-count">{pendingCount}</span>}
       </button>
       {topbarMenu==='notif'&&(
        <div className="lms-popover" role="dialog" aria-label="Ringkasan lembar kerja">
         <p className="text-xs font-extrabold text-slate-900">Progres Lembar Kerja</p>
         <p className="mt-1.5 text-xs text-slate-600">
          {submittedCount} dari {list.length} lembar kerja telah dikirim.
          {pendingCount>0?` Masih ada ${pendingCount} lembar yang belum dikirim.`:' Semua lembar kerja selesai!'}
         </p>
        </div>
       )}
      </div>

      <button type="button" onClick={()=>{setTopbarMenu('none');setHelpOpen(true);}} className="lms-icon-btn" aria-label="Buka panduan lembar kerja">
       <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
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
        <div className="lms-popover w-52" role="menu">
         <div className="border-b border-slate-100 px-2 pb-2">
          <p className="truncate text-xs font-extrabold text-slate-900">{participantName}</p>
          {participant?.unit&&<p className="truncate text-[11px] text-slate-500">{participant.unit}</p>}
         </div>
         <a href={'/class/'+id} className="mt-1 block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">← Kembali ke Aktivitas</a>
         {LMS_ENABLED&&<a href={'/class/'+id+'/learn'} className="block rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50 hover:text-teal-700">Belajar Mandiri (LMS)</a>}
        </div>
       )}
      </div>
     </div>
    </header>

    {/* Main Worksheet Workspace (<main> preserved for Playwright tests & landmarks) */}
    <main className="ws-content" onClick={()=>{if(topbarMenu!=='none')setTopbarMenu('none');}}>
     <a href={'/class/'+id} className="ws-back-link">
      <span className="ws-back-circle" aria-hidden="true">
       <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
      </span>
      <span>Kembali ke Aktivitas</span>
     </a>

     {/* Dark Teal-Navy Hero Banner */}
     <section className="ws-hero" aria-label="Informasi lembar kerja">
      <div className="ws-hero-copy">
       <span className="ws-hero-pill">AKTIVITAS INDIVIDU</span>
       <h1>Lembar Kerja <span>Pribadi</span></h1>
       <p>Refleksikan praktik layanan terbaik Anda. Jawaban disimpan otomatis sebagai draf dan akan terkunci setelah dikirim.</p>
       <div className="ws-hero-stats">
        <span className="ws-hero-stat">
         <svg className="h-3.5 w-3.5 text-[#75edd8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>
         <span>+20 poin per lembar</span>
        </span>
        <span className="ws-hero-stat">
         <svg className="h-3.5 w-3.5 text-[#75edd8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/></svg>
         <span>{submittedCount}/{list.length} sudah dikirim</span>
        </span>
       </div>
      </div>

      <div className="ws-hero-art">
       <HeroClipboardIllustration showFlag={current?.ws_key==='LK2'}/>
      </div>
     </section>

     {error&&<div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900">{error}</div>}
     {message&&<div role="status" className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">{message}</div>}

     {loading?(
      <div className="ws-panel mt-5 py-8 text-center text-sm font-semibold text-slate-600" role="status">Memuat lembar kerja…</div>
     ):(
      <div className="ws-layout">
       {/* Left Column: Daftar Lembar Kerja + Progres Aktivitas */}
       <div className="space-y-4">
        <section className="ws-panel" aria-label="Daftar Lembar Kerja">
         <h2 className="text-[14px] font-extrabold text-[#0b2338]">Daftar Lembar Kerja (LK)</h2>
         <p className="mt-1 text-[11.5px] leading-relaxed text-[#647b8c]">Pilih modul untuk mengerjakan lembar kerja.</p>

         <nav aria-label="Pilihan lembar kerja" className="mt-3.5 space-y-1.5">
          {list.map(w=>{
           const isCurrent=active===w.id;
           const isSubmitted=w.status==='submitted';
           const subLabel=isSubmitted?'Sudah dikirim':isCurrent?'Sedang dikerjakan':'Belum dikirim';
           return (
            <button key={w.id} type="button" onClick={()=>{setActive(w.id);setError('');setMessage('');}}
             aria-current={isCurrent?'page':undefined}
             className={'ws-list-btn '+(isCurrent?'is-active':'')}>
             <span className="flex min-w-0 items-center gap-2.5">
              <span className={'ws-list-icon '+(isSubmitted?'is-submitted':'')} aria-hidden="true">
               {isSubmitted?(
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
               ):(
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
               )}
              </span>
              <span className="min-w-0">
               <strong className="block text-[13px] font-extrabold leading-tight">{w.ws_key}</strong>
               <small className={'block text-[11px] font-medium '+(isCurrent?'text-[#d2f9f0]':'text-[#647d8d]')}>{subLabel}</small>
              </span>
             </span>
             {!isSubmitted&&<span className="ws-list-radio" aria-hidden="true"/>}
            </button>
           );
          })}
         </nav>
        </section>

        {/* Progres Aktivitas Card */}
        <section id="progres-aktivitas" className="ws-panel scroll-mt-20" aria-label="Progres aktivitas lembar kerja">
         <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-[#e4f5f0] text-[#0b7a6b]" aria-hidden="true">
           <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>
          </span>
          <h2 className="text-[13.5px] font-extrabold text-[#0b2338]">Progres Aktivitas</h2>
         </div>

         <p className="mt-3 flex items-baseline gap-1.5">
          <strong className="text-xl font-black tracking-tight text-[#0b2338]">{submittedCount}/{list.length}</strong>
          <span className="text-xs font-semibold text-[#5e7787]">Lembar selesai</span>
         </p>

         <div className="mt-2.5 flex items-center gap-3">
          <div className="lrn-progress-track flex-1" role="progressbar" aria-label="Progres penyelesaian lembar kerja" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPct}>
           <div className="lrn-progress-fill" style={{width:progressPct+'%'}}/>
          </div>
          <span className="text-xs font-extrabold text-[#0b2338]">{progressPct}%</span>
         </div>
        </section>
       </div>

       {/* Right Column: Active Worksheet Form */}
       {current&&(
        <section className="ws-form-card" aria-labelledby="ws-active-title">
         <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-[#0c7d6e]">
           MODUL {current.module_no} · SLIDE {current.slide_ref??'—'}
          </span>
          {current.status==='submitted'?(
           <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff6ec] px-3 py-1 text-xs font-extrabold text-[#087a60]">
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            <span>Terkirim</span>
           </span>
          ):(
           <span className="ws-due-pill">
            <svg className="h-3.5 w-3.5 text-[#3e5c6e]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            <span>Batas: {new Date(current.due_at).toLocaleString('id-ID',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Makassar'})} WITA</span>
           </span>
          )}
         </div>

         <h2 id="ws-active-title" className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#0b2338]">{current.title}</h2>
         {current.payload.note&&(
          current.ws_key==='LK2'?(
           <p className="ws-warning-bar font-medium text-[#7e5b1a]">
            <svg className="h-4 w-4 shrink-0 text-[#b7790c]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            <span>{current.payload.note}</span>
           </p>
          ):(
           <p className="mt-3 rounded-xl border border-[#e3eef0] bg-[#f7fbfb] px-4 py-3 text-xs leading-relaxed text-[#547080]">{current.payload.note}</p>
          )
         )}

         {current.ws_key==='LK2'?(
          <div className="mt-4 space-y-3">
           {redflags.length?redflags.map(r=>(
            <article key={r.key} className="ws-rf-card">
             <div className={'ws-rf-badge '+(r.is_correct?'is-correct':'is-wrong')}>
              <span className="ws-rf-circle" aria-hidden="true">
               {r.is_correct?(
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
               ):(
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M18 6 6 18M6 6l12 12"/></svg>
               )}
              </span>
              <div className="min-w-0">
               <strong className="ws-rf-key">{r.key}</strong>
               <span className="ws-rf-state">{r.is_correct?'Benar':'Belum tepat'}</span>
              </div>
             </div>

             <div className="min-w-0 flex-1 py-0.5">
              <p className="text-[13px] font-bold leading-snug text-[#0b2338]">{r.scenario}</p>
              <div className={'ws-rf-answers '+(r.is_correct?'is-correct':'is-wrong')}>
               <span>Jawaban Anda: <strong className="text-[#0b2338]">{r.participant_choice}</strong></span>
               <span className="text-slate-300" aria-hidden="true">|</span>
               <span>Kunci: <strong className="text-[#0b2338]">{r.correct_option}</strong></span>
              </div>
              {r.explanation&&<p className="mt-2 text-xs leading-relaxed text-[#4b6475]">{r.explanation}</p>}
              {r.legal_basis&&(
               <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0b7a6b]">
                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
                <span>{r.legal_basis}</span>
               </p>
              )}
             </div>
            </article>
           )):(
            <p className="rounded-xl border border-dashed border-[#c5e2de] bg-[#f5fbf9] p-5 text-xs leading-relaxed text-[#587584]">
             Red Flag Sheet akan terbentuk otomatis setelah Anda menjawab RF1–RF4 dan seluruh jawabannya dibahas fasilitator.
            </p>
           )}
          </div>
         ):(
          <>
           <p className="ws-warning-bar">
            <svg className="h-4 w-4 shrink-0 text-[#b7790c]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
            <span>{warning}</span>
           </p>

           <div className="mt-5 space-y-6">
            {group?(
             <>
              {initiatives.map((initiative,i)=>(
               <fieldset key={i} className="ws-initiative-block">
                <legend className="sr-only">Inisiatif {i+1}</legend>
                <div className="ws-initiative-bar">
                 <span className="ws-initiative-badge">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>
                  <span>Inisiatif {i+1}</span>
                 </span>
                 {current.status!=='submitted'&&initiatives.length>group.min&&(
                  <button type="button" onClick={()=>update(current.id,'initiatives',initiatives.filter((_,j)=>j!==i))}
                   className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50">
                   Hapus inisiatif
                  </button>
                 )}
                </div>

                <div className="space-y-4">
                 {group.fields.map(f=>renderField(f,initiative[f.id],v=>{
                  const next=initiatives.map((row,j)=>i===j?{...row,[f.id]:v}:row);
                  update(current.id,'initiatives',next);
                 },current.ws_key+'-'+i))}
                </div>
               </fieldset>
              ))}

              {current.status!=='submitted'&&initiatives.length<group.max&&(
               <button type="button" className="ws-add-btn"
                onClick={()=>update(current.id,'initiatives',[...initiatives,initialGroup()])}>
                + Tambah Inisiatif
               </button>
              )}
             </>
            ):(
             <div className={current.ws_key==='LK1'||current.ws_key==='LK4'?'':current.ws_key==='LK3'?'space-y-2.5':'space-y-4'}>
              {(current.payload.fields||[]).map(f=>renderField(f,data[f.id],v=>update(current.id,f.id,v),current.ws_key,current.ws_key==='LK1'||current.ws_key==='LK4'))}
             </div>
            )}
           </div>

           {current.payload.disclaimer&&(
            <p className="ws-warning-bar mt-5 font-medium text-[#7e5b1a]">
             <svg className="h-4 w-4 shrink-0 text-[#b7790c]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
             <span>{current.payload.disclaimer}</span>
            </p>
           )}

           {current.status!=='submitted'&&(
            <div className="mt-6 border-t border-[#e8f0f2] pt-4">
             <p className="flex items-center gap-2 text-xs font-semibold text-[#476475]">
              <span className="grid h-4 w-4 shrink-0 place-items-center rounded bg-[#0a7a6b] text-white" aria-hidden="true">
               <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
              </span>
              <span>Perubahan tersimpan otomatis saat koneksi tersedia.</span>
             </p>

             <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
              <button type="button" className="ws-save-btn" onClick={()=>void write(current,false)} disabled={busy}>
               <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
               <span>Simpan Draf</span>
              </button>
              <button type="button" disabled={busy} className="ws-submit-btn"
               onClick={()=>{
                if(window.confirm('Kirim lembar kerja? Setelah terkirim, isian tidak dapat diubah.'))void write(current,true);
               }}>
               <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
               <span>{busy?'Mengirim…':'Kirim Lembar Kerja'}</span>
               <span aria-hidden="true">→</span>
              </button>
             </div>
            </div>
           )}
          </>
         )}
        </section>
       )}
      </div>
     )}
    </main>
   </div>

   {/* Worksheet Help Modal */}
   {helpOpen&&(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]" onClick={()=>setHelpOpen(false)}>
     <div role="dialog" aria-modal="true" aria-labelledby="ws-help-title" className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl" onClick={e=>e.stopPropagation()}>
      <div className="flex items-start justify-between gap-3">
       <div>
        <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#0b7a6b]">Bantuan Lembar Kerja</p>
        <h2 id="ws-help-title" className="mt-1 text-xl font-extrabold text-slate-900">Panduan Pengisian Lembar Kerja</h2>
       </div>
       <button type="button" onClick={()=>setHelpOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup bantuan">✕</button>
      </div>
      <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-600">
       <li className="rounded-xl bg-slate-50 p-3"><strong className="block text-sm text-slate-900">Penyimpanan Otomatis (Draf)</strong>Setiap perubahan pada kolom isian otomatis tersimpan sebagai draf saat perangkat terhubung ke internet.</li>
       <li className="rounded-xl bg-slate-50 p-3"><strong className="block text-sm text-slate-900">Privasi Data Nasabah</strong>Jangan menuliskan nama nasabah, nomor rekening, NIK, atau data rahasia bank pada kolom mana pun.</li>
       <li className="rounded-xl bg-slate-50 p-3"><strong className="block text-sm text-slate-900">Pengiriman &amp; Poin</strong>Setiap lembar kerja yang berhasil dikirim bernilai <strong>+20 poin</strong> dan otomatis terkunci agar terekam pada laporan fasilitator.</li>
      </ul>
      <div className="mt-5 flex justify-end">
       <button type="button" onClick={()=>setHelpOpen(false)} className="lms-btn-primary">Mengerti</button>
      </div>
     </div>
    </div>
   )}
  </div>
 );
}
