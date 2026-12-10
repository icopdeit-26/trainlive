'use client';

import {useParams} from 'next/navigation';
import {useEffect,useRef,useState} from 'react';
import {LMS_ENABLED} from '@/lib/lms-flags';
import {BrandLogoMark} from '@/components/BrandLogo';
import {DEFAULT_TRAINING_SUBTITLE,normalizeThemePreset,type ClassThemeBranding} from '@/lib/themes';

type Payload={title?:string;prompt?:string;scenario?:string;tag?:string;options?:string[];multi_max?:number;
 questions?:Array<{q:string;options?:string[];scale?:number;type?:string}>;
 correct?:string;explanation?:string;legal_basis?:string;timer_sec?:number};
type Item={id:string;item_key:string;type:string;module_no:number;slide_ref:number|null;order_no:number;
 payload:Payload;state:'idle'|'open'|'closed'|'revealed';timer_sec:number;opened_at:string|null};
type Leader={participant_id:string;display_name:string;unit:string;points:number;rank_no:number};
type ParticipantInfo={displayName?:string;unit?:string};

const letters=['A','B','C','D','E','F','G','H','I','J'];
const kindLabel=(i:Item)=>i.payload.tag==='focus'?'FOKUS PENUH':i.payload.tag==='poll'?'POLLING':
 i.payload.tag==='chat'?'KETIK DI CHAT':i.type==='test'?'PRE / POST TEST':i.type==='survey'?'EVALUASI':'KUIS';

function ClassroomHeroArt({variant}:{variant:'default'|'poll'|'revealed'|'quiz'}){
 return (
  <svg viewBox="0 0 280 155" className="h-[144px] w-[262px] shrink-0" aria-hidden="true">
   <defs>
    <linearGradient id="pcScr" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#65ECD4"/>
     <stop offset="100%" stopColor="#0E8879"/>
    </linearGradient>
    <linearGradient id="pcLeaf" x1="0" y1="1" x2="1" y2="0">
     <stop offset="0%" stopColor="#189B81"/>
     <stop offset="100%" stopColor="#B8F7C6"/>
    </linearGradient>
   </defs>
   <ellipse cx="145" cy="138" rx="115" ry="12" fill="#042936" fillOpacity="0.48"/>
   <g stroke="#F5DC6B" strokeWidth="2.6" strokeLinecap="round" opacity="0.9">
    <line x1="60" y1="30" x2="71" y2="42"/>
    <line x1="76" y1="18" x2="80" y2="33"/>
    <line x1="50" y1="48" x2="64" y2="51"/>
   </g>
   {/* Leaves */}
   <path d="M214 126 C230 100, 248 78, 266 72 C258 98, 240 120, 214 126 Z" fill="url(#pcLeaf)"/>
   <path d="M84 114 C64 96, 52 72, 56 54 C74 66, 86 90, 84 114 Z" fill="url(#pcLeaf)" opacity="0.8"/>
   {/* Laptop */}
   <g transform="translate(90 26)">
    <rect x="0" y="0" width="134" height="86" rx="9" fill="#17324A" stroke="#7BA6C5" strokeWidth="1.5"/>
    <rect x="6" y="6" width="122" height="74" rx="4.5" fill="#EFFAF8"/>
    <rect x="6" y="6" width="122" height="10" rx="3.5" fill="#0F8B7A"/>
    <rect x="13" y="23" width="58" height="50" rx="5" fill="url(#pcScr)"/>
    <polygon points="37,40 37,56 51,48" fill="#FFFFFF"/>
    {[24,41,58].map(y=>(
     <g key={y}>
      <rect x="79" y={y+1} width="10" height="10" rx="2.5" fill="#118E7C"/>
      <polyline points={`81.5,${y+6} 83.2,${y+8} 86.5,${y+4}`} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round"/>
      <rect x="93" y={y+2.5} width="27" height="3.2" rx="1.6" fill="#8BB9B4"/>
      <rect x="93" y={y+8} width="19" height="2.6" rx="1.3" fill="#B5D3D0"/>
     </g>
    ))}
   </g>
   {/* Top-right floating accent badge */}
   {variant==='quiz'?(
    <g transform="translate(200 10)">
     <circle cx="24" cy="24" r="21" fill="#F2C144" stroke="#FFF4C2" strokeWidth="2"/>
     <circle cx="24" cy="24" r="14" fill="#0E8878"/>
     <polygon points="24,14 27,21 34,21.5 28.5,26 30,33 24,29.2 18,33 19.5,26 14,21.5 21,21" fill="#FFFFFF"/>
    </g>
   ):variant==='revealed'?(
    <g transform="translate(56 44)">
     <path d="M26 2 L50 11 V28 C50 43 38 53 26 58 C14 53 2 43 2 28 V11 Z" fill="#14A38B" stroke="#B7FBE9" strokeWidth="2"/>
     <polyline points="16,29 23,36 37,22" fill="none" stroke="#FFFFFF" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round"/>
    </g>
   ):variant==='poll'?(
    <g transform="translate(46 44)">
     <path d="M10 10 H44 V26 C44 37 36 44 27 44 C18 44 10 37 10 26 Z" fill="#F4C244" stroke="#FFF3C2" strokeWidth="1.8"/>
     <rect x="23" y="44" width="8" height="10" fill="#D9981C"/>
     <rect x="16" y="54" width="22" height="6" rx="3" fill="#F4C244"/>
     <polygon points="27,18 29.5,24 36,24.5 31,28.5 32.5,35 27,31.5 21.5,35 23,28.5 18,24.5 24.5,24" fill="#FFFFFF"/>
    </g>
   ):(
    <g transform="translate(178 8) rotate(8)">
     <path d="M36 0 L72 14 L36 28 L0 14 Z" fill="#3B6998" stroke="#9BD3F5" strokeWidth="1.3"/>
     <path d="M16 20 V30 C16 35 25 38 36 38 C47 38 56 35 56 30 V20 L36 28 Z" fill="#23486E"/>
     <line x1="62" y1="16" x2="62" y2="34" stroke="#F4C54C" strokeWidth="2.2" strokeLinecap="round"/>
     <circle cx="62" cy="36" r="3" fill="#F4C54C"/>
    </g>
   )}
   {/* Keyboard base */}
   <path d="M72 112 L226 112 L208 130 L54 130 Z" fill="#D5E7F0"/>
   <path d="M54 130 L208 130 L208 134 L54 134 Z" fill="#8EACC0"/>
   {/* Books left */}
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

function WaitingCalendarArt(){
 return (
  <svg viewBox="0 0 220 175" className="mx-auto w-full max-w-[210px]" aria-hidden="true">
   <defs>
    <linearGradient id="pcCalLeaf" x1="0" y1="1" x2="1" y2="0">
     <stop offset="0%" stopColor="#16987F"/>
     <stop offset="100%" stopColor="#BCEF9F"/>
    </linearGradient>
   </defs>
   <ellipse cx="110" cy="156" rx="88" ry="12" fill="#D4ECE7" fillOpacity="0.65"/>
   <path d="M48 144 C24 136, 12 118, 16 100 C34 106, 48 122, 48 144 Z" fill="url(#pcCalLeaf)"/>
   <path d="M168 126 C188 108, 198 84, 192 66 C174 78, 164 102, 168 126 Z" fill="url(#pcCalLeaf)"/>
   <g stroke="#F4C244" strokeWidth="3.2" strokeLinecap="round">
    <line x1="156" y1="26" x2="165" y2="14"/>
    <line x1="170" y1="36" x2="183" y2="28"/>
    <line x1="174" y1="50" x2="186" y2="48"/>
   </g>
   {/* Calendar body */}
   <g transform="translate(36 36)">
    <rect x="0" y="10" width="118" height="106" rx="14" fill="#0C7B6E"/>
    <rect x="8" y="10" width="114" height="104" rx="13" fill="#FFFFFF" stroke="#B6DFD7" strokeWidth="1.8"/>
    <rect x="8" y="10" width="114" height="28" rx="12" fill="#17A592"/>
    <rect x="28" y="2" width="10" height="18" rx="5" fill="#094A54"/>
    <rect x="60" y="2" width="10" height="18" rx="5" fill="#094A54"/>
    <rect x="92" y="2" width="10" height="18" rx="5" fill="#094A54"/>
    {[50,72,94].map(y=>(
     <g key={y}>
      {[22,46,70,94].map(x=><rect key={x} x={x} y={y} width="16" height="14" rx="3.5" fill="#E3F2F2"/>)}
     </g>
    ))}
   </g>
   {/* Stopwatch overlapping bottom-right */}
   <g transform="translate(114 82)">
    <rect x="26" y="-4" width="16" height="9" rx="3" fill="#0C7C6D"/>
    <circle cx="34" cy="36" r="34" fill="#119584" stroke="#E8FFF9" strokeWidth="2.5"/>
    <circle cx="34" cy="36" r="26" fill="#FFFFFF"/>
    <line x1="34" y1="36" x2="34" y2="19" stroke="#0C2E42" strokeWidth="3.2" strokeLinecap="round"/>
    <line x1="34" y1="36" x2="46" y2="41" stroke="#0D8C7A" strokeWidth="2.8" strokeLinecap="round"/>
    <circle cx="34" cy="36" r="3.5" fill="#0C2E42"/>
   </g>
  </svg>
 );
}

function TrophyIllustration(){
 return (
  <svg viewBox="0 0 180 110" className="h-[96px] w-[156px] shrink-0" aria-hidden="true">
   <defs>
    <linearGradient id="pcGold" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#FFE98A"/>
     <stop offset="55%" stopColor="#F2B834"/>
     <stop offset="100%" stopColor="#C98312"/>
    </linearGradient>
   </defs>
   <ellipse cx="90" cy="96" rx="58" ry="10" fill="#1ED0B6" fillOpacity="0.28"/>
   <ellipse cx="90" cy="92" rx="44" ry="8" fill="#128A7A" stroke="#78F0DA" strokeWidth="1.2"/>
   {/* Laurel branches */}
   <path d="M54 84 C32 72, 26 48, 38 26" fill="none" stroke="#F4C74C" strokeWidth="2.6" strokeLinecap="round"/>
   <path d="M126 84 C148 72, 154 48, 142 26" fill="none" stroke="#F4C74C" strokeWidth="2.6" strokeLinecap="round"/>
   {[34,48,62,74].map(y=>(
    <g key={y}>
     <ellipse cx={30+(y-34)*0.3} cy={y} rx="6" ry="3.2" transform={`rotate(-28 ${30+(y-34)*0.3} ${y})`} fill="#F4C74C"/>
     <ellipse cx={150-(y-34)*0.3} cy={y} rx="6" ry="3.2" transform={`rotate(28 ${150-(y-34)*0.3} ${y})`} fill="#F4C74C"/>
    </g>
   ))}
   {/* Cup */}
   <path d="M62 20 H118 V44 C118 62 106 72 90 72 C74 72 62 62 62 44 Z" fill="url(#pcGold)" stroke="#FFF5C2" strokeWidth="1.6"/>
   <path d="M62 27 H49 C49 42 54 50 64 52" fill="none" stroke="#F4C74C" strokeWidth="4.2" strokeLinecap="round"/>
   <path d="M118 27 H131 C131 42 126 50 116 52" fill="none" stroke="#F4C74C" strokeWidth="4.2" strokeLinecap="round"/>
   <rect x="83" y="72" width="14" height="13" fill="#D59117"/>
   <rect x="70" y="83" width="40" height="8" rx="4" fill="url(#pcGold)"/>
   <polygon points="90,31 93.5,40 103,40.5 95.5,46.5 98,55.5 90,50.5 82,55.5 84.5,46.5 77,40.5 86.5,40" fill="#FFFDF2"/>
  </svg>
 );
}

export default function ClassPage(){
 const id=useParams<{classId:string}>().classId;
 const [items,setItems]=useState<Item[]>([]),[leader,setLeader]=useState<Leader[]>([]);
 const [branding,setBranding]=useState<Partial<ClassThemeBranding>|null>(null);
 const [participant,setParticipant]=useState<ParticipantInfo|null>(null);
 const trainingTitle=branding?.trainingTitle||'Training interaktif';
 const trainingSubtitle=branding?.trainingSubtitle||DEFAULT_TRAINING_SUBTITLE;
 const themePreset=normalizeThemePreset(branding?.themePreset);
 const [answers,setAnswers]=useState<Record<string,unknown>>({}),[submitted,setSubmitted]=useState<Record<string,boolean>>({});
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [now,setNow]=useState(Date.now()),[tab,setTab]=useState<'active'|'agenda'|'score'>('active');
 const [reloadKey,setReloadKey]=useState(0);
 const [alerts,setAlerts]=useState(false);
 const [audioReady,setAudioReady]=useState(false);
 const [notificationState,setNotificationState]=useState<'unknown'|'granted'|'denied'|'default'|'unsupported'>('unknown');
 const audioContext=useRef<AudioContext|null>(null),previousAlertItem=useRef<string|null>(null);
 const alertSession=useRef(0),alertsEnabled=useRef(false);

 useEffect(()=>()=>{
  alertSession.current++;
  alertsEnabled.current=false;
  const context=audioContext.current;
  audioContext.current=null;
  if(context)void context.close().catch(()=>{});
 },[]);

 useEffect(()=>{
  const pulse=()=>{if(document.visibilityState==='visible')void fetch('/api/class/'+id+'/heartbeat',{method:'POST'}).catch(()=>{});};
  pulse();
  const interval=setInterval(pulse,60000);
  return()=>clearInterval(interval);
 },[id]);

 useEffect(()=>{
  let cancelled=false,running=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let leaderAt=0;
  const controller=new AbortController();
  const schedule=()=>{
   if(!cancelled)timer=setTimeout(refresh,document.visibilityState==='visible'?3000:15000);
  };
  const refresh=async()=>{
   if(cancelled||running)return;
   running=true;
   try{
    const now=Date.now();
    const getLeader=now-leaderAt>=12000;
    const a=await fetch('/api/class/'+id+'/items',{cache:'no-store',signal:controller.signal});
    if(a.status===403)throw new Error('Sesi kelas tidak berlaku. Silakan bergabung kembali dengan kode kelas.');
    if(!a.ok)throw new Error('Belum dapat mengambil aktivitas kelas.');
    const x=await a.json();
    if(!cancelled){
     setItems(x.items);
     if(x.branding)setBranding(x.branding);
     if(x.participant)setParticipant(x.participant);
     setLoading(false);setError('');
    }
    if(getLeader){
     try{
      const b=await fetch('/api/class/'+id+'/leaderboard',{cache:'no-store',signal:controller.signal});
      if(b.ok){const y=await b.json();if(!cancelled){setLeader(y.top||[]);leaderAt=Date.now();}}
     }catch{/* Leaderboard failure must not erase activity state. */}
    }
   }catch(e){if(!cancelled){setError(e instanceof Error?e.message:'Gagal memuat kelas');setLoading(false);}}
   finally{running=false;schedule();}
  };
  // SSE is a best-effort invalidation hint; authenticated polling remains fallback.
  const events=typeof EventSource==='function'?new EventSource('/api/class/'+id+'/events'):null;
  const onInvalidate=()=>{if(!running&&!cancelled){clearTimeout(timer);void refresh();}};
  events?.addEventListener('invalidate',onInvalidate);
  const onVisible=()=>{if(document.visibilityState==='visible'&&!running){clearTimeout(timer);leaderAt=0;void refresh();}};
  document.addEventListener('visibilitychange',onVisible);
  void refresh();
  const tick=setInterval(()=>setNow(Date.now()),1000);
  return()=>{cancelled=true;events?.close();controller.abort();clearTimeout(timer);clearInterval(tick);document.removeEventListener('visibilitychange',onVisible)};
 },[id,reloadKey]);

 const opened=items.filter(x=>x.state==='open').sort((a,b)=>b.order_no-a.order_no)[0];
 const alertworthy=opened?.payload.tag==='focus'||opened?.payload.tag==='quiz';

 useEffect(()=>{
  if(!alerts||!opened||!alertworthy||previousAlertItem.current===opened.id)return;
  previousAlertItem.current=opened.id;
  try{
   const context=audioContext.current;
   if(context&&context.state==='running'){
    const oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type='sine';oscillator.frequency.value=880;gain.gain.value=0.06;
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();oscillator.stop(context.currentTime+0.18);
   }
   if('Notification' in window&&Notification.permission==='granted')
    new Notification('Kuis dibuka',{body:'Silakan kembali ke layar TrainLive.',tag:'trainlive-focus'});
  }catch { /* Browser permissions may block audio/notifications; the visible activity remains available. */ }
 },[opened?.id,alerts,alertworthy]);

 useEffect(()=>{
  if(!alerts||!opened||!alertworthy){document.title='TrainLive | '+trainingTitle;return;}
  let flashing=false;
  const timer=setInterval(()=>{
   flashing=!flashing;
   document.title=flashing?'● KUIS DIBUKA | TrainLive':'TrainLive | '+trainingTitle;
  },800);
  return()=>{clearInterval(timer);document.title='TrainLive | '+trainingTitle;};
 },[opened?.id,alerts,alertworthy,trainingTitle]);

 function toggleAlerts(){
  const enabled=!alertsEnabled.current;
  alertsEnabled.current=enabled;
  const session=++alertSession.current;
  setAlerts(enabled);
  if(!enabled){
   const oldContext=audioContext.current;
   audioContext.current=null;
   setAudioReady(false);
   previousAlertItem.current=null;
   if(oldContext)void oldContext.close().catch(()=>{});
   return;
  }
  previousAlertItem.current=null;
  setAudioReady(false);
  setNotificationState('unknown');
  try{
   if(typeof window.AudioContext==='function'){
    const context=new window.AudioContext();
    audioContext.current=context;
    void context.resume().then(()=>{
     if(alertSession.current!==session)return;
     const ready=context.state==='running';
     setAudioReady(ready);
     if(ready){
      const oscillator=context.createOscillator(),gain=context.createGain();
      oscillator.type='sine';oscillator.frequency.value=740;
      gain.gain.setValueAtTime(0.0001,context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.045,context.currentTime+0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001,context.currentTime+0.16);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();oscillator.stop(context.currentTime+0.17);
     }
    }).catch(()=>{if(alertSession.current===session)setAudioReady(false);});
   }
  }catch{/* Unsupported Web Audio */}
  if(!('Notification' in window)){setNotificationState('unsupported');return;}
  try{
   const permission=Notification.permission;
   setNotificationState(permission);
   if(permission==='default'){
    void Notification.requestPermission().then(result=>{
     if(alertSession.current===session)setNotificationState(result);
    }).catch(()=>{if(alertSession.current===session)setNotificationState('unsupported');});
   }
  }catch{if(alertSession.current===session)setNotificationState('unsupported');}
 }

 const alertDetail=!alerts?'Ketuk untuk mengaktifkan suara & notifikasi':
  audioReady&&notificationState==='granted'?'Suara siap · Notifikasi diizinkan':
  audioReady&&notificationState==='denied'?'Suara siap · Notifikasi diblokir browser':
  audioReady&&notificationState==='unsupported'?'Suara siap · Notifikasi tak didukung':
  audioReady?'Suara siap · Izin notifikasi mengikuti browser':
  notificationState==='granted'?'Notifikasi diizinkan · Suara tidak tersedia':
  notificationState==='denied'?'Pengingat layar aktif · Notifikasi diblokir':
  notificationState==='unsupported'?'Pengingat layar aktif · Browser membatasi notifikasi':
  'Pengingat layar aktif · Memeriksa izin suara & notifikasi';

 const revealed=items.filter(x=>x.state==='revealed').sort((a,b)=>b.order_no-a.order_no)[0];
 const current=opened||revealed;
 const deadline=current?.opened_at?new Date(current.opened_at).getTime()+current.timer_sec*1000:0;
 const remaining=current?.timer_sec===0?Infinity:Math.max(0,Math.ceil((deadline-now)/1000));
 const canAnswer=Boolean(current&&current.state==='open'&&!submitted[current.id]&&remaining>0);
 const selected=current?answers[current.id]:undefined;

 function updateAnswer(value:unknown){if(current)setAnswers(s=>({...s,[current.id]:value}));}

 async function send(){
  if(!current||!canAnswer)return;
  setBusy(true);setError('');
  const text=typeof selected==='string'?selected:Array.isArray(selected)?selected.filter(x=>typeof x==='string').join(' '):'';
  const confirmNoSensitiveData=/\b\d{10,16}\b/.test(text)
   ?window.confirm('Terdeteksi deretan angka panjang. Pastikan ini bukan NIK, nomor rekening, atau data rahasia bank sebelum mengirim.'):false;
  if(/\b\d{10,16}\b/.test(text)&&!confirmNoSensitiveData){setBusy(false);return;}
  try{
   const res=await fetch('/api/class/'+id+'/respond',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({itemId:current.id,answer:selected,confirmNoSensitiveData})});
   const data=await res.json();
   if(!res.ok){
    if(res.status===409&&data.error==='already submitted'){
     setSubmitted(s=>({...s,[current.id]:true}));return;
    }
    throw Error(data.error||'Jawaban tidak dapat disimpan');
   }
   setSubmitted(s=>({...s,[current.id]:true}));
  }catch(e){setError(e instanceof Error?e.message:'Gagal mengirim');}
  finally{setBusy(false);}
 }

 const answerButtons=(opts:string[],value:unknown,multi=false,change:(x:unknown)=>void=updateAnswer)=>(
  <div className="mt-4 space-y-2.5" role="group" aria-label="Pilihan jawaban">
   {opts.map((option,i)=>{
    const letter=letters[i],checked=multi?Array.isArray(value)&&value.includes(letter):value===letter;
    const isCorrect=current?.state==='revealed'&&current.payload.correct===letter;
    return (
     <button type="button" key={letter} disabled={!canAnswer} aria-pressed={checked}
      className={'select-btn'+(isCorrect?' !border-[#0e8a77] !bg-[#ebf8f3] !opacity-100':'')} onClick={()=>{if(multi){
       const next=Array.isArray(value)?value as string[]:[];
       const max=current?.payload.multi_max??opts.length;
       change(checked?next.filter(x=>x!==letter):next.length<max?[...next,letter]:next);
      }else change(letter);}}>
      <span className={'option-letter'+(isCorrect?' !bg-[#0b7e6f] !text-white':'')}>{letter}</span>
      <span className="min-w-0 flex-1">{option}</span>
      <span className={'pc-opt-indicator '+(multi?'is-check':'is-radio')+(isCorrect?' !border-[#0b7e6f] !bg-[#0b7e6f] !text-white':'')} aria-hidden="true">
       {(multi&&checked||isCorrect)&&<svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4"><polyline points="20 6 9 17 4 12"/></svg>}
      </span>
     </button>
    );
   })}
  </div>
 );

 function renderAnswer(){
  if(!current)return null;
  const p=current.payload;
  if(current.type==='single_choice')return answerButtons(p.options||[],selected,false);
  if(current.type==='multi_choice')return (
   <>
    {answerButtons(p.options||[],selected,true)}
    <p className="mt-2.5 text-xs font-medium text-[#5e7787]">Pilih maksimal {p.multi_max??2} pilihan.</p>
   </>
  );
  if(current.type==='open_text')return (
   <div className="mt-4">
    <label htmlFor="open-answer" className="field-label text-xs">Jawaban Anda</label>
    <textarea id="open-answer" disabled={!canAnswer} maxLength={1500} value={typeof selected==='string'?selected:''}
     onChange={e=>updateAnswer(e.target.value)} className="field-input field-area" placeholder="Tulis satu kalimat tanpa data nasabah."/>
    <p className="mt-2 text-xs font-semibold text-brick">Jangan menuliskan nama nasabah, nomor rekening, atau data rahasia bank.</p>
   </div>
  );
  if(current.type==='test')return (
   <div className="mt-4 space-y-4">
    {(p.questions||[]).map((q,i)=>{
     const all=Array.isArray(selected)?selected as string[]:[];
     return (
      <fieldset key={i} className="rounded-xl border border-[#dce8ec] bg-[#f8fbfb] p-4">
       <legend className="text-sm font-bold text-[#0c253a]">{i+1}. {q.q}</legend>
       <div className="mt-2.5 grid gap-1.5">
        {(q.options||[]).map((opt,j)=>(
         <label key={j} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-xs font-medium text-[#1b3a4d] hover:bg-white">
          <input type="radio" name={'question-'+i} value={letters[j]} disabled={!canAnswer} className="accent-[#0b7a6b]"
           checked={all[i]===letters[j]} onChange={()=>{const next=[...all];next[i]=letters[j];updateAnswer(next);}}/>
          <span>{letters[j]}. {opt}</span>
         </label>
        ))}
       </div>
      </fieldset>
     );
    })}
   </div>
  );
  if(current.type==='survey')return (
   <div className="mt-4 space-y-4">
    {(p.questions||[]).map((q,i)=>{
     const all=Array.isArray(selected)?selected as (string|number)[]:[];
     return (
      <div key={i}>
       <label className="field-label text-xs">{i+1}. {q.q}</label>
       {q.scale?(
        <select className="field-input" disabled={!canAnswer} value={all[i]||''}
         onChange={e=>{const next=[...all];next[i]=Number(e.target.value);updateAnswer(next);}}>
         <option value="">Pilih nilai</option>
         {Array.from({length:q.scale},(_,k)=>k+1).map(v=><option key={v} value={v}>{v}</option>)}
        </select>
       ):q.options?(
        <select className="field-input" disabled={!canAnswer} value={String(all[i]||'')}
         onChange={e=>{const next=[...all];next[i]=e.target.value;updateAnswer(next);}}>
         <option value="">Pilih salah satu</option>
         {q.options.map((opt,j)=><option key={j} value={letters[j]}>{opt}</option>)}
        </select>
       ):(
        <textarea className="field-input field-area" disabled={!canAnswer} value={String(all[i]||'')}
         onChange={e=>{const next=[...all];next[i]=e.target.value;updateAnswer(next);}}/>
       )}
      </div>
     );
    })}
   </div>
  );
  return null;
 }

 const complete=()=>{
  if(!current)return false;
  if(current.type==='test'||current.type==='survey')
   return Array.isArray(selected)&&selected.length===(current.payload.questions?.length||0)&&selected.every(x=>x!==undefined&&x!==null&&String(x).trim()!=='');
  if(current.type==='multi_choice')return Array.isArray(selected)&&selected.length>0;
  return typeof selected==='string'&&selected.trim().length>0;
 };

 const highestScore=Math.max(0,...leader.map(r=>r.points));
 const avgScore=leader.length?Math.round(leader.reduce((a,b)=>a+b.points,0)/leader.length):0;
 const featured=leader.filter(r=>r.points>0).slice(0,3);
 // Olympic podium display order on desktop: #2 left, #1 center, #3 right
 const podiumOrdered=featured.length===3?[featured[1],featured[0],featured[2]]:featured;
 const otherLeaders=featured.length?leader.filter(r=>!featured.some(f=>f.participant_id===r.participant_id)):leader;
 const initials=(name:string)=>name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0].toLocaleUpperCase('id-ID')).join('')||'P';

 const completedClassCount=items.filter(x=>x.state==='revealed'||x.state==='closed').length;
 const classPct=items.length?Math.round((100*(completedClassCount+(opened?1:0)))/items.length):0;
 const moduleItems=current?items.filter(x=>x.module_no===current.module_no):[];
 const heroVariant:'default'|'poll'|'revealed'|'quiz'=
  tab==='active'&&current?.state==='revealed'?'revealed':
  tab==='active'&&current?.type==='multi_choice'?'poll':
  tab==='active'&&current?.state==='open'?'quiz':'default';

 return (
  <main className="pc-page pb-16" data-tl-theme={themePreset}>
   {/* Top Dark Bar */}
   <header className="pc-topbar">
    <div className="mx-auto flex max-w-[960px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
     <div className="flex min-w-0 items-center gap-3">
      <a href="/" className="inline-flex items-center gap-2.5 text-white no-underline" aria-label="TrainLive — beranda">
       <BrandLogoMark size="sm" />
       <span className="text-lg font-extrabold tracking-[-.04em]">Train<span className="text-[#5eead4]">Live</span></span>
      </a>
      <span className="hidden truncate border-l border-white/20 pl-3 text-xs font-medium text-[#b9d0de] sm:inline" title={trainingTitle}>{trainingTitle}</span>
     </div>

     <div className="flex items-center gap-2.5">
      <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1.5 pr-3 text-xs font-bold text-white">
       <span className="grid h-6 w-6 place-items-center rounded-full bg-white/15 text-[#79f0dc]" aria-hidden="true">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
       </span>
       <span className="max-w-[120px] truncate">{participant?.displayName||'Peserta'}</span>
      </span>
     </div>
    </div>
   </header>

   <div className="mx-auto max-w-[960px] px-4 pt-6 sm:px-6">
    {/* Hero Banner */}
    <section className="pc-hero" aria-label="Informasi kelas">
     <div className="relative z-10 max-w-lg">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6cead4]/25 bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[.15em] text-[#98f7e6]">
       <span aria-hidden="true">✦</span> YOUR INTERACTIVE CLASSROOM
      </span>
      <h1 className="mt-3 text-[clamp(24px,3.8vw,34px)] font-extrabold leading-[1.14] tracking-[-.035em] text-white">{trainingTitle}</h1>
      <p className="mt-2 text-xs leading-relaxed text-[#cde6e6] sm:text-[13px]">
       {branding?.clientName&&<strong className="mb-1 block text-sm font-extrabold text-white">{branding.clientName}</strong>}
       {trainingSubtitle}
      </p>
      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/20 px-3.5 py-1.5 text-xs font-bold text-[#e7fcf6]" role="status">
       <span className={'participant-live-dot '+(opened?'is-live':'')} aria-hidden="true"/>
       <span>{loading?'Menghubungkan ke kelas…':opened?'Aktivitas sedang berlangsung':revealed?'Pembahasan tersedia':'Siap belajar · Menunggu fasilitator'}</span>
      </div>
     </div>
     <div className="hidden md:block">
      <ClassroomHeroArt variant={heroVariant}/>
     </div>
    </section>

    {/* Shortcuts Row */}
    <div className={'pc-shortcuts'+(LMS_ENABLED?' has-lms':'')}>
     <a href={'/class/'+id+'/my-certificates'} className="participant-shortcut participant-worksheet !min-h-[72px] !rounded-2xl !px-4 !py-3.5">Sertifikat Saya</a>
     <button type="button" onClick={toggleAlerts}
      className={'participant-shortcut participant-alert !min-h-[72px] !rounded-2xl !px-4 !py-3.5 '+(alerts?'is-enabled':'')}
      aria-pressed={alerts} aria-label={alerts?'Matikan pengingat kuis':'Aktifkan pengingat kuis'}>
      <span className="participant-shortcut-icon !h-10 !w-10 !rounded-xl" aria-hidden="true">
       <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
      </span>
      <span className="participant-shortcut-copy">
       <strong className="!text-[13.5px]">Pengingat kuis {alerts&&<span className="participant-alert-enabled">AKTIF</span>}</strong>
       <small className="!text-[11px]" aria-live="polite">{alertDetail}</small>
      </span>
      <span className={'participant-shortcut-toggle '+(alerts?'is-on':'')} aria-hidden="true"><span/></span>
     </button>

     {LMS_ENABLED&&(
      <a href={'/class/'+id+'/learn'} className="participant-shortcut participant-worksheet !min-h-[72px] !rounded-2xl !px-4 !py-3.5">
       <span className="participant-shortcut-icon !h-10 !w-10 !rounded-xl" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
       </span>
       <span className="participant-shortcut-copy">
        <strong className="!text-[13.5px]">Belajar mandiri</strong>
        <small className="!text-[11px]">Kursus, materi &amp; progres LMS</small>
       </span>
       <span className="participant-shortcut-arrow !text-lg" aria-hidden="true">›</span>
      </a>
     )}

     <a href={'/class/'+id+'/worksheets'} className="participant-shortcut participant-worksheet !min-h-[72px] !rounded-2xl !px-4 !py-3.5">
      <span className="participant-shortcut-icon !h-10 !w-10 !rounded-xl" aria-hidden="true">
       <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3h8l4 4v14H4V3h4zM16 3v5h4M8 13h8M8 17h6"/></svg>
      </span>
      <span className="participant-shortcut-copy">
       <strong className="!text-[13.5px]">Lembar kerja</strong>
       <small className="!text-[11px]">Selesaikan lembar kerja kelas dan kumpulkan poin</small>
      </span>
      <span className="participant-shortcut-arrow !text-lg" aria-hidden="true">›</span>
     </a>
    </div>

    {/* 3-Tab Switcher */}
    <div className="pc-tabs" role="tablist" aria-label="Menu peserta">
     <button type="button" role="tab" aria-selected={tab==='active'} disabled={loading} onClick={()=>setTab('active')} className={'pc-tab '+(tab==='active'?'is-active':'')}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 17h7M17.5 14v7"/></svg>
      <span>Aktivitas</span>
     </button>
     <button type="button" role="tab" aria-selected={tab==='agenda'} disabled={loading} onClick={()=>setTab('agenda')} className={'pc-tab '+(tab==='agenda'?'is-active':'')}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 15h3M14 15h3"/></svg>
      <span>Rundown</span>
     </button>
     <button type="button" role="tab" aria-selected={tab==='score'} disabled={loading} onClick={()=>setTab('score')} className={'pc-tab '+(tab==='score'?'is-active':'')}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 21h8M12 17v4M7 4H5a2 2 0 0 0-2 2c0 4 3 6 6 6M17 4h2a2 2 0 0 1 2 2c0 4-3 6-6 6M7 3h10v6a5 5 0 0 1-10 0z"/></svg>
      <span>Skor</span>
     </button>
    </div>

    {error&&(
     <div role="alert" className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
      <p>{error}</p>
      <button type="button" className="mt-3 rounded-lg border border-rose-600 px-4 py-1.5 text-xs font-bold" onClick={()=>setReloadKey(n=>n+1)}>Coba muat ulang</button>
     </div>
    )}

    {loading?(
     <p aria-live="polite" className="rounded-2xl border border-[#dfebee] bg-white py-12 text-center text-sm font-semibold text-slate-600">Memuat kelas…</p>
    ):tab==='score'?(
     /* ===================== 03f LEADERBOARD ===================== */
     <section className="overflow-hidden rounded-[20px] border border-[#dfebee] bg-white shadow-[0_12px_30px_rgba(10,42,60,0.055)]" aria-labelledby="leaderboard-title">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-[radial-gradient(circle_at_88%_25%,rgba(86,224,196,0.24),transparent_44%),linear-gradient(115deg,#072338_0%,#0c4857_62%,#0d7b70_100%)] px-6 py-6 text-white sm:px-8">
       <div className="max-w-lg">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[.15em] text-[#98f7e4]">
         <span aria-hidden="true">🏆</span> SKOR &amp; PARTISIPASI
        </span>
        <h2 id="leaderboard-title" className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Papan Skor Kelas</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#cce6e6] sm:text-[13px]">Raih poin dari kuis, chat, dan lembar kerja. Semakin aktif berpartisipasi, semakin tinggi pencapaianmu.</p>
       </div>
       <TrophyIllustration/>
      </header>

      {/* 4-column metrics bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8eff1] bg-[#fcfefe] px-6 py-4">
       <div className="flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-2.5">
         <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#e5f6f1] text-[#0b7c6d]" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/></svg>
         </span>
         <div><small className="block text-[10.5px] font-semibold text-[#6b8290]">Peserta tampil</small><strong className="text-base font-black text-[#0b2338]">{leader.length} <span className="text-xs font-semibold text-[#647b8c]">orang</span></strong></div>
        </div>
        <div className="flex items-center gap-2.5">
         <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#e5f6f1] text-[#0b7c6d]" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>
         </span>
         <div><small className="block text-[10.5px] font-semibold text-[#6b8290]">Skor tertinggi</small><strong className="text-base font-black text-[#0b2338]">{highestScore} <span className="text-xs font-semibold text-[#647b8c]">poin</span></strong></div>
        </div>
        <div className="flex items-center gap-2.5">
         <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#e5f6f1] text-[#0b7c6d]" aria-hidden="true">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
         </span>
         <div><small className="block text-[10.5px] font-semibold text-[#6b8290]">Rata-rata kelas</small><strong className="text-base font-black text-[#0b2338]">{avgScore} <span className="text-xs font-semibold text-[#647b8c]">poin</span></strong></div>
        </div>
       </div>
       <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cbe8dd] bg-[#eefaf5] px-3 py-1.5 text-[11px] font-bold text-[#0b7968]">
        <span aria-hidden="true">↻</span> Update otomatis · 3 detik
       </span>
      </div>

      <div className="p-6">
       {!leader.length?(
        <div className="py-10 text-center" role="status">
         <p className="text-base font-extrabold text-[#0b2338]">Belum ada peserta di papan skor</p>
         <p className="mt-1 text-xs text-[#647b8c]">Nama dan poin akan tampil saat data peserta tersedia.</p>
        </div>
       ):(
        <>
         {highestScore===0&&(
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-[#cde8de] bg-[#effaf6] p-4" role="status">
           <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#d6f4e6] text-[#0b7c69]">✦</span>
           <div><strong className="block text-sm font-extrabold text-[#0d4d46]">Siap untuk tantangan pertama?</strong><p className="text-xs text-[#4f746f]">Semua peserta masih memiliki 0 poin. Papan skor akan berkembang setelah aktivitas dinilai.</p></div>
          </div>
         )}

         {featured.length>0&&(
          <div className="mb-7">
           <div className="mb-5 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0b2338]"><span aria-hidden="true">👑</span> Peserta unggulan</h3>
            <span className="text-xs font-bold text-[#0b7a6b]">Peringkat teratas</span>
           </div>
           <ol className={featured.length===3?'pc-podium-3':'grid gap-4 sm:grid-cols-2'}>
            {podiumOrdered.map(r=>{
             const isFirst=r.rank_no===1;
             const isThird=r.rank_no===3;
             const medalClass=isFirst?'m-1':isThird?'m-3':'m-2';
             return (
              <li key={r.participant_id} className={'pc-podium-card '+(isFirst?'is-first':isThird?'is-third':'')}>
               <span className={'pc-podium-medal '+medalClass}>
                {isFirst?'🏆 ':''}{r.rank_no}
               </span>
               <div className={'mb-2.5 grid place-items-center rounded-full font-black '+(isFirst?'h-16 w-16 bg-gradient-to-br from-[#ffe494] to-[#f1c047] text-xl text-[#7a4f0a] shadow-md':isThird?'h-14 w-14 bg-gradient-to-br from-[#f6d9c2] to-[#e7b48d] text-base text-[#874d27]':'h-14 w-14 bg-gradient-to-br from-[#d9eaf5] to-[#b5d2e4] text-base text-[#274d67]')}>
                {initials(r.display_name)}
               </div>
               <strong className="text-sm font-extrabold text-[#0b2338]">{r.display_name}</strong>
               <small className="mt-0.5 text-[11px] font-medium text-[#647b8c]">{r.unit||'Peserta'}</small>
               <div className="mt-3 flex items-baseline gap-1 text-[#0b2338]">
                <b className="text-2xl font-black">{r.points}</b>
                <span className="text-xs font-semibold text-[#647b8c]">poin</span>
               </div>
              </li>
             );
            })}
           </ol>
          </div>
         )}

         <div>
          <div className="mb-3 flex items-center justify-between gap-2">
           <h3 className="text-sm font-extrabold text-[#0b2338]">{featured.length?'Peringkat lainnya':'Daftar peserta'}</h3>
           <span className="text-xs font-semibold text-[#6d8492]">{otherLeaders.length} peserta lainnya</span>
          </div>
          {otherLeaders.length?(
           <ol className="space-y-2">
            {otherLeaders.map(r=>(
             <li key={r.participant_id} className="grid grid-cols-[28px_36px_minmax(110px,180px)_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-[#e3edf0] bg-white px-3.5 py-2.5">
              <span className="text-center text-xs font-extrabold text-[#476475]" aria-label={'Peringkat '+r.rank_no}>{r.rank_no}</span>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[#e4f6f0] text-xs font-extrabold text-[#0b7a6b]" aria-hidden="true">{initials(r.display_name)}</span>
              <div className="min-w-0">
               <strong className="block truncate text-xs font-extrabold text-[#0b2338]">{r.display_name}</strong>
               <small className="block truncate text-[11px] text-[#6b8290]">{r.unit||'Peserta'}</small>
              </div>
              <div className="hidden h-1.5 overflow-hidden rounded-full bg-[#eaf2f4] sm:block" aria-hidden="true">
               <div className="h-full rounded-full bg-gradient-to-r from-[#0b7d6e] to-[#2bc9aa]" style={{width:(highestScore?Math.min(100,Math.max(6,(r.points/highestScore)*100)):0)+'%'}}/>
              </div>
              <span className="whitespace-nowrap text-right text-sm font-black text-[#0b2338]">{r.points} <small className="text-[11px] font-semibold text-[#6b8290]">poin</small></span>
             </li>
            ))}
           </ol>
          ):(
           <p className="rounded-xl border border-dashed border-[#cde4e0] bg-[#f7fbfa] p-4 text-center text-xs text-[#647b8c]">Semua peserta yang sudah memperoleh poin ditampilkan di atas.</p>
          )}
         </div>
        </>
       )}

       <p className="mt-5 flex items-center gap-2 rounded-xl border border-[#e5eef0] bg-[#f7fafb] px-3.5 py-2.5 text-[11px] text-[#647b8c]">
        <span aria-hidden="true">ⓘ</span>
        <span>Peringkat dan poin mengikuti data resmi TrainLive. Daftar ini menampilkan peserta teratas yang tersedia.</span>
       </p>
      </div>
     </section>
    ):tab==='agenda'?(
     /* ===================== 03e RUNDOWN ===================== */
     <section className="rounded-[20px] border border-[#dfebee] bg-white p-6 shadow-[0_12px_30px_rgba(10,42,60,0.05)] sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#edf3f5] pb-5">
       <div>
        <span className="text-[10.5px] font-extrabold uppercase tracking-[.15em] text-[#0b7c6d]">AGENDA TRAINING</span>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0b2338]">Rundown aktivitas</h2>
        <p className="mt-1 text-xs text-[#607888]">Agenda ini diperbarui otomatis oleh fasilitator. Jawaban dan pembahasan hanya muncul saat diizinkan.</p>
       </div>
       <div className="hidden w-28 sm:block"><WaitingCalendarArt/></div>
      </div>

      {items.length?(
       <ol className="mt-5 space-y-1">
        {items.map(item=>{
         const isDone=item.state==='revealed'||item.state==='closed';
         const isOpen=item.state==='open';
         return (
          <li key={item.id} className="pc-rundown-row">
           <div className="pc-rundown-rail" aria-hidden="true">
            <span className={'pc-rundown-node '+(isDone?'is-done':isOpen?'is-open':'')}>
             {isDone&&<svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5"><polyline points="20 6 9 17 4 12"/></svg>}
             {isOpen&&<svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4"/></svg>}
            </span>
           </div>

           <div className={'pc-rundown-box '+(isOpen?'is-open':'')}>
            <div className="flex min-w-0 items-center gap-3">
             <span className={'grid h-9 w-9 shrink-0 place-items-center rounded-xl '+(isOpen?'bg-[#c9f2e6] text-[#097364]':isDone?'bg-[#eaf6f2] text-[#0c7a6b]':'bg-[#eff4f6] text-[#5e7787]')} aria-hidden="true">
              {item.type==='multi_choice'?(
               <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>
              ):isOpen?(
               <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1Z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
              ):(
               <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/></svg>
              )}
             </span>
             <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#5b7585]">Modul {item.module_no} · Slide {item.slide_ref??'—'}</p>
              <p className="truncate text-sm font-extrabold text-[#0b2338]">{item.payload.title||item.item_key}</p>
             </div>
            </div>

            <span className={'shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold '+(isOpen?'bg-[#cef3e7] text-[#087762]':isDone?'bg-[#e4f7ef] text-[#0a7a5f]':'bg-[#eef3f6] text-[#5d7585]')}>
             {isOpen?'● Dibuka':item.state==='revealed'?'✓ Dibahas':item.state==='closed'?'Ditutup':'Menunggu'}
            </span>
           </div>
          </li>
         );
        })}
       </ol>
      ):(
       <p className="mt-6 text-sm text-slate-500">Rundown belum tersedia.</p>
      )}
     </section>
    ):current?(
     /* ===================== 03a QUIZ / 03b REVEALED / 03c POLL ===================== */
     <section className="pc-activity-shell">
      {/* Left Module Progress Rail */}
      <aside className="pc-module-rail" aria-label="Progres modul saat ini">
       <div>
        <div className="flex items-center justify-between gap-2 border-b border-[#e2ecef] pb-4">
         <div className="min-w-0">
          <span className="block text-[11px] font-bold text-[#5e7787]">Modul {current.module_no}</span>
          <strong className="mt-0.5 block line-clamp-2 text-sm font-extrabold leading-snug text-[#0b2338]">{trainingTitle}</strong>
         </div>
         <div className="pc-ring" aria-label={`Progres sesi ${classPct}%`}>
          <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90" aria-hidden="true">
           <circle cx="22" cy="22" r="18" fill="none" stroke="#dce8ec" strokeWidth="4"/>
           <circle cx="22" cy="22" r="18" fill="none" stroke="#0d8c7a" strokeWidth="4" strokeLinecap="round"
            strokeDasharray={113.1} strokeDashoffset={113.1*(1-classPct/100)}/>
          </svg>
          <span className="pc-ring-label">{classPct}%</span>
         </div>
        </div>

        <ul className="mt-4 space-y-1.5">
         {moduleItems.slice(0,5).map(mi=>{
          const isCur=mi.id===current.id;
          const isDone=mi.state==='revealed'||mi.state==='closed';
          return (
           <li key={mi.id} className={'pc-rail-item '+(isCur?'is-active':isDone?'is-done':'')}>
            <span className="pc-rail-dot" aria-hidden="true">
             {isCur?(
              <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4"/></svg>
             ):isDone?(
              <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
             ):(
              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
             )}
            </span>
            <span className="truncate">{mi.payload.title||mi.item_key}</span>
           </li>
          );
         })}
        </ul>
       </div>
      </aside>

      {/* Right Main Question / Poll / Revealed Area */}
      <div className="p-5 sm:p-7">
       <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3f5ef] px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[.12em] text-[#0b7a6b]">
         {current.type==='multi_choice'?'📊 ':'🎯 '}{kindLabel(current)}
        </span>
        <span className="text-xs font-semibold text-[#5a7384]">Modul {current.module_no} · Slide {current.slide_ref??'—'}</span>
       </div>

       <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b7a6b]">
         <span aria-hidden="true">▶</span>
         <span>{current.state==='revealed'?'Pembahasan tersedia':'Pertanyaan dibuka'}</span>
        </span>
        <span aria-live="off" className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold tabular-nums '+(current.state==='revealed'?'border border-[#bce6d6] bg-[#e6f8f1] text-[#097a60]':remaining<=10?'bg-rose-50 text-rose-700':'border border-[#d8eae7] bg-[#eff8f6] text-[#173f50]')}>
         {current.state==='open'?(remaining===Infinity?'Tanpa batas waktu':'⏱ Sisa '+remaining+' detik'):'✓ Selesai'}
        </span>
       </div>

       <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0b2338]">{current.payload.title||'Aktivitas Peserta'}</h2>

       {current.payload.scenario&&(
        <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#f5e3b3] border-l-4 border-l-[#e0a21c] bg-[#fff9e8] p-3.5 text-xs leading-relaxed text-[#3d341c] sm:text-[13px]">
         <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#f5c74d] text-xs font-black text-[#5c3d05]" aria-hidden="true">!</span>
         <p>{current.payload.scenario}</p>
        </div>
       )}

       {current.payload.prompt&&(
        <p className={current.type==='multi_choice'?'mt-4 flex items-center gap-2 rounded-xl border border-[#f4e2b0] bg-[#fff9e8] px-3.5 py-2.5 text-xs font-semibold text-[#6d4f10]':'mt-4 text-sm font-extrabold text-[#0c273c]'}>
         {current.type==='multi_choice'&&<span aria-hidden="true">ⓘ</span>}
         <span>{current.payload.prompt}</span>
        </p>
       )}

       {renderAnswer()}

       {/* 03b Revealed Explanation Box */}
       {current.state==='revealed'&&(
        <div className="mt-5 rounded-2xl border border-[#c5e8dc] bg-[#edf9f4] p-4 sm:p-5">
         <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#096e5f]">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2Z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7Z"/></svg>
          <span>Pembahasan fasilitator</span>
         </h3>
         {current.payload.correct&&<p className="mt-2 inline-block rounded-lg bg-[#d4f2e6] px-2.5 py-1 text-xs font-extrabold text-[#085c4e]">Kunci: {current.payload.correct}</p>}
         {current.payload.explanation&&<p className="mt-2.5 text-xs leading-relaxed text-[#254555] sm:text-[13px]">{current.payload.explanation}</p>}
         {current.payload.legal_basis&&<p className="mt-2.5 text-xs font-extrabold text-[#0b7a6b] underline">Dasar: {current.payload.legal_basis}</p>}
        </div>
       )}

       {submitted[current.id]?(
        <div role="status" className="mt-5 flex items-center gap-2.5 rounded-xl border border-[#c3e6da] bg-[#ebf8f3] px-4 py-3 text-xs font-extrabold text-[#097362]">
         <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#0b816f] text-white" aria-hidden="true">✓</span>
         <span>Jawaban Anda telah tersimpan.</span>
        </div>
       ):current.state==='open'?(
        <button type="button" onClick={send} disabled={busy||!canAnswer||!complete()}
         className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#087264] to-[#0e8c7a] px-5 text-sm font-extrabold text-white shadow-[0_8px_18px_rgba(9,115,100,0.2)] transition hover:brightness-105 disabled:opacity-45">
         <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
         <span>{busy?'Menyimpan…':'Kirim Jawaban'}</span>
        </button>
       ):null}
      </div>
     </section>
    ):(
     /* ===================== 03d WAITING ===================== */
     <section className="pc-waiting-card" aria-live="polite">
      <WaitingCalendarArt/>
      <div>
       <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3f5ef] px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[.14em] text-[#0b7a6b]">
        <span aria-hidden="true">((●))</span> MENUNGGU AKTIVITAS
       </span>
       <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-[#0b2338]">Siap untuk tantangan berikutnya?</h2>
       <p className="mt-2 text-xs leading-relaxed text-[#5c7585] sm:text-[13.5px]">
        Pertanyaan akan muncul otomatis saat fasilitator membukanya. Tetap di halaman ini sambil mengikuti training di Zoom atau Microsoft Teams.
       </p>

       <div className="pc-waiting-guides">
        <div className="flex items-start gap-2.5">
         <span className="mt-0.5 text-[#0b7c6d]" aria-hidden="true"><svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg></span>
         <div><strong className="block text-xs font-extrabold text-[#0b2338]">Tetap di halaman ini</strong><small className="text-[11px] text-[#647b8c]">untuk menerima pertanyaan.</small></div>
        </div>
        <div className="flex items-start gap-2.5">
         <span className="mt-0.5 text-[#0b7c6d]" aria-hidden="true"><svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg></span>
         <div><strong className="block text-xs font-extrabold text-[#0b2338]">Ikuti instruksi fasilitator</strong><small className="text-[11px] text-[#647b8c]">di Zoom / Microsoft Teams.</small></div>
        </div>
        <div className="flex items-start gap-2.5">
         <span className="mt-0.5 text-[#0b7c6d]" aria-hidden="true"><svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 21h8M12 17v4M7 4H5a2 2 0 0 0-2 2c0 4 3 6 6 6M17 4h2a2 2 0 0 1 2 2c0 4-3 6-6 6M7 3h10v6a5 5 0 0 1-10 0Z"/></svg></span>
         <div><strong className="block text-xs font-extrabold text-[#0b2338]">Kumpulkan poin</strong><small className="text-[11px] text-[#647b8c]">untuk raih hasil terbaik.</small></div>
        </div>
       </div>
      </div>
     </section>
    )}
   </div>
  </main>
 );
}
