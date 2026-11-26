'use client';
import {useParams} from 'next/navigation';
import {useEffect,useState} from 'react';
type Item={id:string;key:string;title:string;type:string;state:string;timer:number;openedAt:string|null;deadline:string|null;responses:number};
type Monitor={classId:string;status:string;capacity:number;serverTime:string;joined:number;recentlySeen:number;items:Item[]};
const seconds=(deadline:string|null,now:number)=>deadline?Math.max(0,Math.ceil((Date.parse(deadline)-now)/1000)):null;
const duration=(s:number|null)=>s===null?'Tanpa batas':String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
export default function LiveMonitor(){
 const {classId}=useParams<{classId:string}>();
 const [data,setData]=useState<Monitor|null>(null),[error,setError]=useState(''),[last,setLast]=useState(0),[offset,setOffset]=useState(0),[clock,setClock]=useState(Date.now()),[paused,setPaused]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{
  let active=true;let timer:ReturnType<typeof setTimeout>|undefined;let controller:AbortController|undefined;
  setData(null);setLast(0);setError('');
  if(paused)return;
  async function poll(){
   if(!active)return;
   if(document.visibilityState==='hidden'){timer=setTimeout(poll,5000);return}
   controller=new AbortController();const started=Date.now();const abort=setTimeout(()=>controller?.abort(),10000);
   let next=3000;
   try{
    const r=await fetch('/api/class/'+encodeURIComponent(classId)+'/live-monitor',{cache:'no-store',signal:controller.signal});
    if(r.status===401||r.status===403){if(active){setData(null);setLast(0);setError('Akses sesi ditolak. Masuk kembali melalui konsol staff.')}return}
    if(!r.ok)throw Error('Monitor gagal dimuat.');
    const d:Monitor=await r.json();if(d.classId!==classId||!Number.isFinite(Date.parse(d.serverTime)))throw Error('Data sesi tidak valid.');
    const ended=Date.now();if(active){setOffset(Date.parse(d.serverTime)-(started+ended)/2);setClock(ended);setData(d);setLast(ended);setError('')}
   }catch(e){next=8000;if(active)setError(e instanceof Error?e.message:'Koneksi monitor gagal.')}
   finally{clearTimeout(abort)}
   if(active)timer=setTimeout(poll,next);
  }
  void poll();return()=>{active=false;controller?.abort();if(timer)clearTimeout(timer)};
 },[classId,paused,revision]);
 const visible=data?.classId===classId?data:null,stale=!!last&&clock-last>15000;
 const open=visible?.items.filter(i=>i.state==='open')||[];
 const rate=(n:number,d:number)=>d?Math.round(n/d*100):0;
 return <main className="mx-auto max-w-7xl space-y-5 p-5 sm:p-8"><header className="rounded-xl bg-slate-900 p-6 text-white"><a className="text-teal-200 underline" href={'/host/'+encodeURIComponent(classId)}>Kembali ke konsol fasilitator</a><p className="mt-4 text-xs uppercase tracking-widest">M11 / Live Interactive Training</p><h1 className="text-3xl font-bold">Live Session Monitor</h1><p>Monitoring read-only. Kontrol buka, tutup dan reveal tetap melalui konsol fasilitator.</p></header>
 <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={()=>setPaused(p=>!p)} className="rounded border px-4 py-2">{paused?'Lanjutkan monitor':'Jeda monitor'}</button><button disabled={paused} type="button" onClick={()=>setRevision(v=>v+1)} className="rounded border px-4 py-2">Refresh</button><p role="status" className="text-sm">{paused?'Dijeda':last?'Data terakhir: '+new Date(last).toLocaleTimeString('id-ID'):error?'Tidak tersedia':'Memuat...'}</p></div>
 {error&&<p role="alert" className="rounded bg-rose-50 p-3 text-rose-900">{error}</p>}{stale&&<p role="alert" className="rounded bg-amber-50 p-3 text-amber-900">Data tidak mutakhir. Countdown tidak dapat dijadikan dasar penutupan aktivitas.</p>}
 {visible&&<><section className="grid gap-3 sm:grid-cols-4">{[['Status kelas',visible.status],['Peserta bergabung',visible.joined+' / '+visible.capacity],['Terlihat 90 detik terakhir',visible.recentlySeen],['Aktivitas terbuka',open.length]].map(([t,v])=><article key={t} className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">{t}</p><p className="text-2xl font-bold">{v}</p></article>)}</section>
 <section className="space-y-3 rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Aktivitas terbuka</h2>{open.map(i=><article key={i.id} className="rounded border p-4"><h3 className="font-bold">{i.title}</h3><p>{i.responses} respons / {visible.joined} peserta bergabung</p><progress className="w-full" max={100} value={Math.min(100,rate(i.responses,visible.joined))}/><p className="text-2xl font-bold tabular-nums">{stale?'—':duration(seconds(i.deadline,clock+offset))}</p><p className="text-sm text-slate-600">Estimasi waktu server, bukan perintah penutupan otomatis.</p></article>)}{!open.length&&<p>Tidak ada aktivitas terbuka.</p>}</section>
 <section className="rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Activity timeline</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Aktivitas</th><th>Tipe</th><th>Status</th><th>Respons</th></tr></thead><tbody>{visible.items.map(i=><tr key={i.id} className="border-t"><td className="py-3">{i.title}</td><td>{i.type}</td><td>{i.state}</td><td>{i.responses}</td></tr>)}</tbody></table></div><p className="mt-3 text-sm text-slate-600">Aktivitas peserta diestimasi dari last_seen_at, bukan koneksi WebSocket atau bukti kehadiran formal. Monitor tidak menampilkan item tersembunyi.</p></section></>}
 </main>
}
