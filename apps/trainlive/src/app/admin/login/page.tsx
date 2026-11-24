import {staffOIDCConfig} from '@/lib/staff-oidc';
export const dynamic='force-dynamic';

function AdminLoginIllustration(){
 return (
  <svg viewBox="0 0 280 140" className="mx-auto mt-5 w-full max-w-[260px]" aria-hidden="true">
   <defs>
    <linearGradient id="admLgnScr" x1="0" y1="0" x2="1" y2="1">
     <stop offset="0%" stopColor="#65ECD4"/>
     <stop offset="100%" stopColor="#0E8879"/>
    </linearGradient>
    <linearGradient id="admLgnLeaf" x1="0" y1="1" x2="1" y2="0">
     <stop offset="0%" stopColor="#17987E"/>
     <stop offset="100%" stopColor="#B8F7C6"/>
    </linearGradient>
   </defs>
   <ellipse cx="144" cy="126" rx="116" ry="12" fill="#052C38" fillOpacity="0.5"/>
   {/* Spark rays */}
   <g stroke="#F5DC6B" strokeWidth="2.6" strokeLinecap="round" opacity="0.9">
    <line x1="60" y1="36" x2="71" y2="48"/>
    <line x1="76" y1="24" x2="80" y2="39"/>
    <line x1="50" y1="54" x2="64" y2="57"/>
   </g>
   {/* Right leaves */}
   <path d="M210 116 C224 94, 244 74, 260 66 C254 88, 236 108, 210 116 Z" fill="url(#admLgnLeaf)"/>
   <path d="M214 118 C232 106, 250 100, 266 102 C252 114, 234 120, 214 118 Z" fill="#59D6B6" opacity="0.85"/>
   {/* Laptop */}
   <g transform="translate(86 22)">
    <rect x="0" y="0" width="136" height="86" rx="9" fill="#17324A" stroke="#7BA6C5" strokeWidth="1.5"/>
    <rect x="6" y="6" width="124" height="74" rx="4.5" fill="#EFFAF8"/>
    <rect x="6" y="6" width="124" height="10" rx="3.5" fill="#0F8B7A"/>
    <circle cx="13" cy="11" r="1.8" fill="#B5F8EB"/>
    <circle cx="19" cy="11" r="1.8" fill="#B5F8EB" fillOpacity="0.65"/>
    <rect x="13" y="23" width="64" height="50" rx="5" fill="url(#admLgnScr)"/>
    <polygon points="40,40 40,56 54,48" fill="#FFFFFF"/>
    {[24,41,58].map(y=>(
     <g key={y}>
      <circle cx="88" cy={y+6} r="4.5" fill="#118E7C"/>
      <rect x="96" y={y+3} width="26" height="3.2" rx="1.6" fill="#8BB9B4"/>
      <rect x="96" y={y+8.5} width="18" height="2.6" rx="1.3" fill="#B5D3D0"/>
     </g>
    ))}
   </g>
   {/* Keyboard base */}
   <path d="M68 108 L224 108 L206 125 L50 125 Z" fill="#D5E7F0"/>
   <path d="M50 125 L206 125 L206 129 L50 129 Z" fill="#8EACC0"/>
   {/* Stacked books left */}
   <g transform="translate(22 86)">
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

export default function AdminLoginPage(){
 const configured=Boolean(staffOIDCConfig());
 return (
  <main className="min-h-screen bg-[radial-gradient(circle_at_90%_0%,#d8f2eb,transparent_420px),linear-gradient(180deg,#eef7f7_0%,#f6fafb_100%)] text-[#0b2338]">
   {/* Top Dark Bar */}
   <header className="bg-[#071d30] text-white border-b border-white/10">
    <div className="mx-auto flex max-w-[1060px] flex-wrap items-center justify-between gap-3 px-5 py-3.5">
     <div className="flex items-center gap-3">
      <a href="/" className="inline-flex items-center gap-2.5 text-white no-underline">
       <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#42dec3] text-[#072638] shadow-sm">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
         <path d="m8 5 11 7-11 7V5Z" strokeLinejoin="round"/>
         <path d="M4 6v12" strokeLinecap="round"/>
        </svg>
       </span>
       <span className="text-lg font-extrabold tracking-[-.04em]">Train<span className="text-[#5eead4]">Live</span></span>
      </a>
      <span className="hidden border-l border-white/20 pl-3 text-xs font-medium text-[#b9d0de] sm:inline">LMS · Staff Workspace</span>
     </div>
     <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3.5 py-1.5 text-xs font-bold text-[#d5f4ee]">
      <svg className="h-3.5 w-3.5 text-[#5eead4]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><polyline points="9 12 11 14 15 10"/></svg>
      <span>Administrator</span>
     </span>
    </div>
   </header>

   {/* Split Card */}
   <div className="grid min-h-[calc(100vh-61px)] place-items-center px-4 py-8 sm:px-6 sm:py-12">
    <div className="grid w-full max-w-[960px] overflow-hidden rounded-[24px] border border-[#dce9ec] bg-white shadow-[0_24px_64px_rgba(9,45,64,0.12)] md:grid-cols-[0.95fr_1.05fr]">
     {/* Left Dark Feature Panel */}
     <aside className="relative flex flex-col justify-between overflow-hidden bg-[radial-gradient(circle_at_90%_8%,rgba(104,238,214,0.24),transparent_48%),linear-gradient(155deg,#072237_0%,#0b4351_58%,#0d746b_100%)] p-7 text-white sm:p-9">
      <div className="relative z-10">
       <span className="inline-flex items-center gap-2 rounded-full border border-[#6fead5]/25 bg-white/10 px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-[.15em] text-[#8ef5e3]">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/></svg>
        <span>TRAINLIVE · STAFF WORKSPACE</span>
       </span>

       <h2 className="mt-5 text-[28px] font-extrabold leading-[1.16] tracking-[-.035em] sm:text-[32px]">
        Satu tempat untuk semua <span className="text-[#6cebd4]">momen belajar.</span>
       </h2>
       <p className="mt-3 text-xs leading-relaxed text-[#c6e2e4] sm:text-[13px]">
        Kelola aktivitas, pantau partisipasi, dan evaluasi training dalam satu workspace yang lebih sederhana.
       </p>

       <div className="mt-6 space-y-2.5" aria-label="Fitur administrator">
        {[
         {title:'Manajemen kelas',desc:'Buat, atur, dan kelola kelas training.',icon:'users'},
         {title:'Kuis & polling',desc:'Kumpulkan umpan balik secara interaktif.',icon:'chart'},
         {title:'Laporan pembelajaran',desc:'Pantau progres dan hasil belajar peserta.',icon:'doc'}
        ].map(item=>(
         <div key={item.title} className="flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5 backdrop-blur-xs">
          <div className="flex items-center gap-3">
           <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-[#86f3df]" aria-hidden="true">
            {item.icon==='users'&&<svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.5a3.5 3.5 0 0 1 0 7"/></svg>}
            {item.icon==='chart'&&<svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-6"/></svg>}
            {item.icon==='doc'&&<svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>}
           </span>
           <div>
            <strong className="block text-xs font-extrabold text-white">{item.title}</strong>
            <span className="block text-[11px] text-[#bfd9df]">{item.desc}</span>
           </div>
          </div>
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#68ebd4] text-[#073140]" aria-hidden="true">
           <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"><polyline points="20 6 9 17 4 12"/></svg>
          </span>
         </div>
        ))}
       </div>
      </div>

      <div className="relative z-10">
       <AdminLoginIllustration/>
      </div>
     </aside>

     {/* Right White Login Panel */}
     <section className="flex flex-col justify-center p-7 sm:p-11" aria-labelledby="admin-title">
      <div>
       <span className="inline-flex items-center gap-2 rounded-full bg-[#e4f6f0] px-3.5 py-1.5 text-xs font-extrabold text-[#0a7a6b]">
        <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/></svg>
        <span>Login Administrator · Akses khusus staf</span>
       </span>

       <h1 id="admin-title" aria-label="Login Administrator" className="mt-5 text-[32px] font-black leading-[1.12] tracking-[-.04em] text-[#0b2338] sm:text-[36px]">
        Selamat datang kembali.
       </h1>
       <p className="mt-3 text-sm leading-relaxed text-[#5c7485]">
        Masuk ke area administrator menggunakan akun staf dengan peran Super Admin yang telah disetujui.
       </p>

       {configured?(
        <a href="/api/auth/staff/start?role=admin" className="mt-7 flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#087365] to-[#0e8c7a] px-5 text-sm font-extrabold text-white no-underline shadow-[0_10px_22px_rgba(9,115,101,0.22)] transition hover:brightness-105">
         <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><polyline points="9 12 11 14 15 10"/></svg>
         <span>Masuk dengan SSO + MFA</span>
         <span aria-hidden="true">→</span>
        </a>
       ):(
        <div role="status" className="mt-7 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-semibold leading-relaxed text-amber-900 sm:text-sm">
         Login Administrator belum tersedia karena konfigurasi penyedia SSO/MFA produksi belum lengkap.
        </div>
       )}

       <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#e1ecef] bg-[#f5f9fb] p-4 text-xs leading-relaxed text-[#526c7c]">
        <svg className="mt-0.5 h-4 w-4 shrink-0 text-[#0c7c6d]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        <p><strong className="text-[#0c273c]">Akses terlindungi.</strong> Hanya akun yang telah diberi kewenangan Super Admin oleh operator berwenang yang dapat masuk. Halaman ini tidak membuat atau mengaktifkan akun baru.</p>
       </div>

       <div className="mt-7 border-t border-[#edf3f5] pt-5">
        <a className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#0b7a6b] underline hover:text-[#085c51]" href="/">
         <span aria-hidden="true">←</span>
         <span>Kembali ke halaman peserta</span>
        </a>
       </div>
      </div>
     </section>
    </div>
   </div>
  </main>
 );
}
