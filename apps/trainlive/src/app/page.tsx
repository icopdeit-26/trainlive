'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { normalizeThemePreset, type ThemePresetId } from '@/lib/themes';
import { BrandLogoFull, BrandLogoMark } from '@/components/BrandLogo';

const features = [
 { number: '01', title: 'Polling langsung', description: 'Bagikan pendapat Anda dan lihat hasil sesi secara interaktif.', icon: 'poll' as const, tone: 'tone-mint' },
 { number: '02', title: 'Kuis & studi kasus', description: 'Latih keputusan terbaik melalui tantangan yang relevan.', icon: 'quiz' as const, tone: 'tone-sky' },
 { number: '03', title: 'Skor & refleksi', description: 'Pantau progres, pahami pembahasan, dan catat pembelajaran.', icon: 'score' as const, tone: 'tone-amber' }
];

type PublicBranding = {
 clientName: string | null;
 trainingTitle: string | null;
 trainingSubtitle?: string | null;
 themePreset?: string | null;
};

function HeroLaptopScene() {
 return (
  <svg viewBox="0 0 280 230" className="mx-auto w-full max-w-[265px] drop-shadow-[0_18px_32px_rgba(2,22,38,0.45)]" aria-hidden="true">
   <defs>
    <linearGradient id="lndScr" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#65EBD3"/>
     <stop offset="100%" stopColor="#0E8879"/>
    </linearGradient>
    <linearGradient id="lndBase" x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#DCEAF2"/>
     <stop offset="100%" stopColor="#A9C4D4"/>
    </linearGradient>
    <linearGradient id="lndBookG" x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#1DB78E"/>
     <stop offset="100%" stopColor="#0E8269"/>
    </linearGradient>
    <linearGradient id="lndBookY" x1="0" y1="0" x2="1" y2="0">
     <stop offset="0%" stopColor="#F4C54C"/>
     <stop offset="100%" stopColor="#D7991E"/>
    </linearGradient>
    <radialGradient id="lndHalo" cx="54%" cy="56%" r="48%">
     <stop offset="0%" stopColor="#5BE8CF" stopOpacity="0.24"/>
     <stop offset="100%" stopColor="#5BE8CF" stopOpacity="0"/>
    </radialGradient>
   </defs>

   {/* Ambient Glow & Platform */}
   <circle cx="152" cy="118" r="96" fill="url(#lndHalo)"/>
   <ellipse cx="138" cy="196" rx="112" ry="18" fill="#06313E" fillOpacity="0.58"/>

   {/* Spark rays top-left */}
   <g stroke="#7CF2DA" strokeWidth="2.6" strokeLinecap="round" opacity="0.85">
    <line x1="78" y1="54" x2="88" y2="66"/>
    <line x1="94" y1="42" x2="99" y2="57"/>
    <line x1="64" y1="74" x2="78" y2="79"/>
   </g>

   {/* Floating chart speech bubble */}
   <g transform="translate(136 16)">
    <rect x="0" y="0" width="56" height="40" rx="10" fill="#F2FFFC" stroke="#A6EFE1" strokeWidth="1.4"/>
    <polygon points="22,40 30,40 24,49" fill="#F2FFFC"/>
    <rect x="13" y="21" width="7" height="12" rx="2" fill="#21A68C"/>
    <rect x="25" y="14" width="7" height="19" rx="2" fill="#0F7B6C"/>
    <rect x="37" y="9" width="7" height="24" rx="2" fill="#17917D"/>
   </g>

   {/* Sleek Laptop */}
   <g transform="translate(86 68) skewY(-2)">
    <rect x="0" y="0" width="144" height="96" rx="10" fill="#1A334A" stroke="#7AA4C2" strokeWidth="1.6"/>
    <rect x="6" y="6" width="132" height="84" rx="5" fill="#EFFAF8"/>
    {/* Top window bar */}
    <rect x="6" y="6" width="132" height="12" rx="4" fill="#12907F"/>
    <circle cx="14" cy="12" r="2" fill="#A6F7E8"/>
    <circle cx="21" cy="12" r="2" fill="#A6F7E8" fillOpacity="0.65"/>
    {/* Left video card */}
    <rect x="13" y="25" width="68" height="56" rx="6" fill="url(#lndScr)"/>
    <circle cx="47" cy="53" r="14" fill="#FFFFFF" fillOpacity="0.28"/>
    <polygon points="43,46 43,60 55,53" fill="#FFFFFF"/>
    {/* Right quiz cards */}
    <rect x="88" y="25" width="43" height="24" rx="5" fill="#DDF5EF"/>
    <rect x="93" y="31" width="9" height="9" rx="2.5" fill="#0E8473"/>
    <polyline points="95.5,35.5 97,37.2 100,33.5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round"/>
    <rect x="106" y="33" width="20" height="3.2" rx="1.5" fill="#77AFA7"/>
    <rect x="106" y="39" width="14" height="2.8" rx="1.4" fill="#9EC7C1"/>
    <rect x="88" y="55" width="43" height="26" rx="5" fill="#DDF5EF"/>
    <rect x="93" y="62" width="9" height="9" rx="2.5" fill="#0E8473"/>
    <polyline points="95.5,66.5 97,68.2 100,64.5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round"/>
    <rect x="106" y="64" width="20" height="3.2" rx="1.5" fill="#77AFA7"/>
    <rect x="106" y="70" width="15" height="2.8" rx="1.4" fill="#9EC7C1"/>
   </g>
   {/* Laptop keyboard base */}
   <path d="M62 166 L228 162 L248 184 L82 192 Z" fill="url(#lndBase)"/>
   <path d="M88 171 L212 168 L220 178 L96 182 Z" fill="#89A9BD" fillOpacity="0.45"/>
   <path d="M82 192 L248 184 L248 189 L82 197 Z" fill="#7E9EB3"/>

   {/* Stacked Books (front-left) */}
   <g transform="translate(22 150)">
    {/* Bottom yellow book */}
    <path d="M0 24 L56 14 L92 27 L36 39 Z" fill="url(#lndBookY)"/>
    <path d="M0 24 L36 39 L36 52 L0 36 Z" fill="#C78816"/>
    <path d="M36 39 L92 27 L92 39 L36 52 Z" fill="#FFF7E0"/>
    <line x1="38" y1="44" x2="89" y2="32" stroke="#E2CF9B" strokeWidth="1.3"/>
    {/* Top emerald book */}
    <path d="M6 10 L62 0 L94 12 L38 24 Z" fill="url(#lndBookG)"/>
    <path d="M6 10 L38 24 L38 36 L6 22 Z" fill="#0A6E59"/>
    <path d="M38 24 L94 12 L94 23 L38 36 Z" fill="#E8FFF8"/>
    <line x1="40" y1="29" x2="91" y2="17" stroke="#A6DBD0" strokeWidth="1.3"/>
   </g>
  </svg>
 );
}

function FeatureArtwork({ icon }: { icon: 'poll' | 'quiz' | 'score' }) {
 if (icon === 'poll') {
  return (
   <svg viewBox="0 0 110 82" className="h-[74px] w-[102px]" aria-hidden="true">
    <g transform="translate(8 10) rotate(-6)">
     <rect x="0" y="0" width="76" height="58" rx="10" fill="#FFFFFF" stroke="#B7E4D8" strokeWidth="1.8"/>
     <rect x="0" y="0" width="76" height="14" rx="8" fill="#16A08A"/>
     <circle cx="11" cy="7" r="2.2" fill="#C9FFF3"/>
     <circle cx="19" cy="7" r="2.2" fill="#C9FFF3" fillOpacity="0.65"/>
     <rect x="13" y="34" width="11" height="16" rx="3" fill="#46D6B7"/>
     <rect x="31" y="25" width="11" height="25" rx="3" fill="#16A389"/>
     <rect x="49" y="19" width="11" height="31" rx="3" fill="#0B7768"/>
    </g>
    <polygon points="75,40 98,53 86,58 81,70" fill="#0D7E70" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round"/>
   </svg>
  );
 }
 if (icon === 'quiz') {
  return (
   <svg viewBox="0 0 110 82" className="h-[74px] w-[102px]" aria-hidden="true">
    <rect x="14" y="8" width="60" height="66" rx="10" fill="#FFFFFF" stroke="#BEDEE6" strokeWidth="1.8"/>
    {[20,37,54].map((y,idx)=>(
     <g key={y}>
      <rect x="23" y={y} width="12" height="12" rx="3" fill={idx<2?'#149783':'#CFE8E4'}/>
      {idx<2&&<polyline points={`26,${y+6} 28.5,${y+8.5} 32.5,${y+3.5}`} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>}
      <rect x="41" y={y+2.5} width="24" height="3.5" rx="1.7" fill="#7CA7B3" fillOpacity="0.7"/>
      <rect x="41" y={y+8} width="16" height="2.8" rx="1.4" fill="#A9C7D0" fillOpacity="0.6"/>
     </g>
    ))}
    <g transform="translate(60 50) rotate(-42)">
     <rect x="0" y="0" width="44" height="10" rx="5" fill="#0E8474"/>
     <polygon points="0,1.5 -10,5 0,8.5" fill="#D5F8EE"/>
     <polygon points="-7,3.8 -10,5 -7,6.2" fill="#0B3B47"/>
     <rect x="34" y="1.5" width="4" height="7" fill="#9AF2DE"/>
    </g>
   </svg>
  );
 }
 return (
  <svg viewBox="0 0 110 82" className="h-[74px] w-[102px]" aria-hidden="true">
   <circle cx="48" cy="44" r="30" fill="#0E9381"/>
   <circle cx="48" cy="44" r="21" fill="#FFFFFF"/>
   <circle cx="48" cy="44" r="13" fill="#15AE96"/>
   <circle cx="48" cy="44" r="5.5" fill="#FFFFFF"/>
   <g transform="translate(48 44) rotate(-40)">
    <line x1="0" y1="0" x2="40" y2="0" stroke="#0B2E42" strokeWidth="3.2" strokeLinecap="round"/>
    <polygon points="0,0 9,-4 9,4" fill="#0B2E42"/>
    <polygon points="32,0 44,-8 41,0" fill="#F2B94B"/>
    <polygon points="32,0 44,8 41,0" fill="#D89820"/>
   </g>
  </svg>
 );
}

export default function JoinPage() {
 const [code, setCode] = useState('');
 const [name, setName] = useState('');
 const [unit, setUnit] = useState('');
 const [email, setEmail] = useState('');
 const [consent, setConsent] = useState(false);
 const [busy, setBusy] = useState(false);
 const [error, setError] = useState('');
 const [readiness, setReadiness] = useState<'checking' | 'ready' | 'offline'>('checking');
 const [branding, setBranding] = useState<PublicBranding | null>(null);

 useEffect(() => {
  const queryCode = new URLSearchParams(window.location.search).get('code');
  if (queryCode) setCode(queryCode.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6));
 }, []);

 useEffect(() => {
  let mounted = true;
  fetch('/api/health', { cache: 'no-store' })
   .then(response => { if (mounted) setReadiness(response.ok ? 'ready' : 'offline'); })
   .catch(() => { if (mounted) setReadiness('offline'); });
  return () => { mounted = false; };
 }, []);

 useEffect(() => {
  if (code.length !== 6) { setBranding(null); return; }
  const controller = new AbortController();
  fetch('/api/branding?code=' + encodeURIComponent(code), { cache: 'no-store', signal: controller.signal })
   .then(r => r.ok ? r.json() : null)
   .then(x => { if (!controller.signal.aborted) setBranding(x); })
   .catch(() => { if (!controller.signal.aborted) setBranding(null); });
  return () => controller.abort();
 }, [code]);

 async function submit(event: FormEvent) {
  event.preventDefault();
  if (readiness !== 'ready' || busy) return;
  setError('');
  setBusy(true);
  try {
   const response = await fetch('/api/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, displayName: name, unit, email, consent })
   });
   const data = await response.json();
   if (!response.ok) throw Error(data.error || 'Kode tidak dapat digunakan pada jendela kelas.');
   window.location.assign('/class/' + data.classId);
  } catch (cause) {
   setError(cause instanceof Error ? cause.message : 'Gagal bergabung');
   setBusy(false);
  }
 }

 const activeTheme: ThemePresetId = normalizeThemePreset(branding?.themePreset);

 return (
  <main className="lnd-page" data-tl-theme={activeTheme}>
   <a href="#join-class" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0e8c7a] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white">Lewati ke formulir masuk kelas</a>
   {/* Deep Ocean-Teal Hero Stage */}
   <div id="tentang-program" className="lnd-hero-stage">
    <header className="relative z-20 mx-auto flex w-full max-w-[1160px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
     <div className="flex items-center gap-3.5">
      <a href="/" className="inline-flex items-center gap-2.5 text-white no-underline" aria-label="TrainLive — beranda">
       <BrandLogoMark size="md" />
       <span className="text-xl font-extrabold tracking-[-.04em]">Train<span className="trainlive-landing-accent text-[#5eead4]">Live</span></span>
      </a>
      <span className="hidden border-l border-white/20 pl-3.5 text-xs font-semibold text-[#c5dbe7] sm:inline">
       {branding?.trainingTitle || 'Platform Training Interaktif'}
      </span>
     </div>

     <nav className="flex items-center gap-5 sm:gap-6" aria-label="Navigasi utama">
      <a href="#tentang-program" className="lnd-nav-link hidden md:inline">Tentang Program</a>
      <a href="#manfaat" className="lnd-nav-link hidden md:inline">Manfaat</a>
      <a href="#alur-belajar" className="lnd-nav-link hidden md:inline">Alur Belajar</a>
      <a href="/admin/login" className="lnd-admin-btn">
       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4" aria-hidden="true">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
        <circle cx="12" cy="7" r="4"/>
       </svg>
       <span>Login Admin</span>
      </a>
     </nav>
    </header>

    <div className="relative z-10 mx-auto grid w-full max-w-[1160px] gap-10 px-5 pb-14 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start lg:gap-10 lg:pb-16 lg:pt-8">
     {/* Left Hero Content */}
     <section className="min-w-0">
      <div className="lnd-pill">
       <span aria-hidden="true">✦</span>
       <span>{branding?.clientName ? branding.clientName : 'Platform Pembelajaran Interaktif'}</span>
      </div>

      {branding?.trainingTitle ? (
       <h1 className="mt-5 max-w-[600px] text-[clamp(2.2rem,4.4vw,3.45rem)] font-extrabold leading-[1.09] tracking-[-.045em] text-white">
        {branding.trainingTitle}<span className="trainlive-landing-accent text-[#62ebd3]">.</span>
       </h1>
      ) : (
       <h1 className="mt-5 max-w-[540px] text-[clamp(2.2rem,4.4vw,3.45rem)] font-extrabold leading-[1.09] tracking-[-.045em] text-white">
        Setiap keputusan membangun <span className="trainlive-landing-accent text-[#62ebd3]">kepercayaan.</span>
       </h1>
      )}

      {/* Subtitle + Checkmarks + Floating Laptop Scene */}
      <div className="mt-5 grid items-center gap-6 md:grid-cols-[minmax(0,1.05fr)_minmax(210px,0.95fr)]">
       <div>
        <p className="text-[14.5px] leading-relaxed text-[#cce0ea]">
         {branding?.trainingSubtitle || 'Belajar lebih aktif lewat polling, kuis berbasis kasus, dan refleksi pribadi. Ikuti setiap sesi langsung dari perangkat Anda, tanpa instalasi aplikasi.'}
        </p>

        <ul className="mt-5 space-y-2.5 text-[13px] font-semibold text-[#e2f7f4]">
         {['Interaktif & praktis', 'Berbasis studi kasus', 'Bisa diakses di mana saja'].map(item => (
          <li key={item} className="flex items-center gap-2.5">
           <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#62ebd3] text-[#063140]" aria-hidden="true">
            <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
           </span>
           <span>{item}</span>
          </li>
         ))}
        </ul>
       </div>

       <div className="hidden md:block">
        <HeroLaptopScene/>
       </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4">
       <a href="#join-class" className="lnd-cta-btn">
        <span>Mulai Bergabung</span>
        <span aria-hidden="true">→</span>
       </a>
       <span className="inline-flex items-center gap-2 text-xs font-medium text-[#c5dce6]">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 text-[#73ecd8]" aria-hidden="true">
         <rect x="7" y="2" width="10" height="20" rx="2"/>
         <path d="M11 18h2" strokeLinecap="round"/>
        </svg>
        <span>Mudah diakses lewat ponsel</span>
       </span>
      </div>

      {/* 3-Step Horizontal Flow Strip */}
      <div id="alur-belajar" className="mt-10 grid gap-4 border-t border-white/10 pt-6 sm:grid-cols-3">
       {[
        { num: '01', title: 'Bergabung', desc: 'Daftar & masuk ke kelas', icon: 'users' },
        { num: '02', title: 'Berpartisipasi', desc: 'Ikuti sesi, polling, dan kuis kasus', icon: 'play' },
        { num: '03', title: 'Berkembang', desc: 'Dapatkan wawasan, skor, dan refleksi belajar', icon: 'chart' }
       ].map((step, i) => (
        <div key={step.num} className="flex items-start gap-3">
         <span className="lnd-step-icon" aria-hidden="true">
          {step.icon === 'users' && <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.5a3.5 3.5 0 0 1 0 7"/></svg>}
          {step.icon === 'play' && <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="14" rx="2"/><polygon points="10 8 15 11 10 14 10 8" fill="currentColor"/></svg>}
          {step.icon === 'chart' && <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>}
         </span>
         <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
           <span className="text-xs font-extrabold text-white">{step.num} <span className="ml-0.5 font-bold">{step.title}</span></span>
           {i < 2 && <svg className="hidden h-3.5 w-3.5 text-white/35 sm:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>}
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[#b5d0dc]">{step.desc}</p>
         </div>
        </div>
       ))}
      </div>
     </section>

     {/* Right Floating White Join Card */}
     <section id="join-class" aria-labelledby="join-title" className="lnd-join-card scroll-mt-6">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0e9381] via-[#5eead4] to-[#e1b95e]" aria-hidden="true"/>

      <div className="flex items-start justify-between gap-3">
       <div>
        <span className="trainlive-landing-eyebrow text-[10.5px] font-extrabold uppercase tracking-[.16em] text-[#0c7c6d]">Ruang Peserta</span>
        <h2 id="join-title" className="mt-1 text-[24px] font-extrabold tracking-[-.03em] text-[#0b2338]">Masuk ke kelas</h2>
        <p className="mt-0.5 text-xs text-[#647b8c]">Masukkan kode yang dibagikan fasilitator.</p>
       </div>
       <span className="trainlive-landing-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#e5f6f1] text-[#0c7c6d]" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
         <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
         <path d="M6 12v5c3 3 9 3 12 0v-5"/>
        </svg>
       </span>
      </div>

      <form className="mt-5 space-y-3.5" onSubmit={submit}>
       <div>
        <label htmlFor="join-code" className="field-label">Kode kelas <span className="text-[#d1492f]">*</span></label>
        <input id="join-code" className="field-input font-mono text-base font-extrabold uppercase tracking-[.26em]" maxLength={6} required autoComplete="off" value={code} onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))} placeholder="CTC268" aria-describedby="code-hint"/>
        <p id="code-hint" className="mt-1 text-[11px] text-[#6d8392]">6 karakter dari fasilitator training</p>
       </div>

       <div>
        <label htmlFor="display-name" className="field-label">Nama panggilan <span className="text-[#d1492f]">*</span></label>
        <input id="display-name" className="field-input" required minLength={2} maxLength={100} autoComplete="nickname" value={name} onChange={event => setName(event.target.value)} placeholder="Nama yang tampil di papan skor"/>
       </div>

       <div>
        <label htmlFor="unit-name" className="field-label">Unit / Cabang <span className="text-[#d1492f]">*</span></label>
        <input id="unit-name" className="field-input" required minLength={2} maxLength={100} value={unit} onChange={event => setUnit(event.target.value)} placeholder="Contoh: Cabang Palu"/>
       </div>

       <div>
        <label htmlFor="email" className="field-label">Email <span className="font-normal text-slate-400">(opsional)</span></label>
        <input id="email" type="email" className="field-input" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="nama@institusi.co.id"/>
       </div>

       <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#e5eef1] bg-[#f5f9fb] p-3 text-[11.5px] leading-relaxed text-[#4f6778]">
        <input type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} className="ws-check-input mt-0.5"/>
        <span>Saya menyetujui pemrosesan nama panggilan, unit, jawaban, skor, dan kehadiran untuk pelaksanaan serta evaluasi training sesuai kebijakan pelindungan data.</span>
       </label>

       {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">{error}</p>}

       <button type="submit" disabled={busy || readiness !== 'ready' || !consent || code.length !== 6} className="lnd-submit-btn">
        <span>{busy ? 'Memproses…' : 'Gabung Kelas'}</span>
        <span aria-hidden="true">→</span>
       </button>

       {readiness === 'offline' && <p role="alert" className="text-center text-xs font-medium text-amber-700">Pendaftaran sementara tidak tersedia. Muat ulang halaman untuk mencoba kembali.</p>}

       <p className="text-center text-[10.5px] leading-relaxed text-[#6b8190]">
        Jangan masukkan data nasabah, nomor rekening, NIK, atau informasi rahasia bank.
       </p>
      </form>
     </section>
    </div>
   </div>

   {/* Lower Feature Highlights Section */}
   <section id="manfaat" aria-labelledby="activities-title" className="mx-auto max-w-[1160px] px-5 py-14 sm:px-8 sm:py-16">
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
     <div>
      <span className="trainlive-landing-eyebrow text-[11px] font-extrabold uppercase tracking-[.16em] text-[#0c7c6d]">Pengalaman Belajar</span>
      <h2 id="activities-title" className="mt-2 text-2xl font-extrabold tracking-tight text-[#0b2338] sm:text-[28px]">Belajar aktif, bukan sekadar menyimak.</h2>
     </div>
     <p className="max-w-xs border-l border-[#d8e5e9] pl-4 text-xs leading-relaxed text-[#5e7687] sm:text-[13px]">
      Seluruh aktivitas berjalan sesuai arahan fasilitator dan progres sesi.
     </p>
    </div>

    <div className="grid gap-5 md:grid-cols-3">
     {features.map(feature => (
      <article key={feature.number} className={'lnd-feature-card ' + feature.tone}>
       <div className="relative z-10 flex items-start justify-between gap-2">
        <FeatureArtwork icon={feature.icon}/>
        <span className="text-xs font-extrabold text-[#758d9c]">{feature.number} / 03</span>
       </div>
       <h3 className="relative z-10 mt-4 text-lg font-extrabold tracking-tight text-[#0b2338]">{feature.title}</h3>
       <p className="relative z-10 mt-1.5 text-xs leading-relaxed text-[#587182] sm:text-[13px]">{feature.description}</p>
      </article>
     ))}
    </div>
   </section>

   <footer className="border-t border-[#e1ecef] bg-white px-5 py-6 text-center text-xs text-[#647b8c]">
    <div className="mx-auto flex max-w-[1160px] flex-col items-center justify-center gap-2.5 sm:flex-row sm:gap-4">
     <BrandLogoFull className="h-8 w-auto" />
     <span>TrainLive{branding?.trainingTitle ? ' · ' + branding.trainingTitle : ''}{branding?.clientName ? ' · ' + branding.clientName : ''} · Platform pembelajaran interaktif</span>
     <a href="/verify-certificate" className="font-semibold text-[#0c7c6d] underline hover:text-[#085a4f]">Verifikasi Sertifikat</a>
    </div>
   </footer>
  </main>
 );
}
