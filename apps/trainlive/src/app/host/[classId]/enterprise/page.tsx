'use client';
import {useParams} from 'next/navigation';
import {useEffect,useState,type FormEvent} from 'react';
type Data={organization:string;programCount:number;classCount:number;roles:{code:string;scope:string}[];staff:{id:string;name:string;roles:string[]}[]};
const label=(v:string)=>v.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
export default function EnterpriseWorkspace(){
 const id=useParams<{classId:string}>().classId;
 const [data,setData]=useState<Data|null>(null),[staff,setStaff]=useState(''),[role,setRole]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[search,setSearch]=useState('');
 const endpoint='/api/class/'+encodeURIComponent(id)+'/enterprise';
 async function refresh(){const r=await fetch(endpoint,{cache:'no-store'});if(!r.ok)throw Error(r.status===403?'Akses Super Admin diperlukan.':'Gagal memuat workspace.');setData(await r.json());}
 useEffect(()=>{let active=true;setData(null);setError('');fetch(endpoint,{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error(r.status===403?'Akses Super Admin diperlukan.':'Gagal memuat workspace.');return r.json()}).then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[endpoint]);
 async function change(staffId:string,code:string,action:'assign'|'revoke'){
 if(busy||!staffId||!code)return;
 setBusy(true);setError('');setNotice('');
 try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({staffId,role:code,action})});if(!r.ok)throw Error('Penugasan ditolak atau gagal disimpan.');await refresh();setNotice('Penugasan katalog diperbarui.');}catch(e){setError(e instanceof Error?e.message:'Terjadi kesalahan.')}finally{setBusy(false)}
 }
 function submit(e:FormEvent){e.preventDefault();void change(staff,role,'assign')}
 const btn='rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
 return <main className="mx-auto max-w-6xl space-y-6 p-5 sm:p-8">
 <header className="rounded-2xl bg-slate-900 p-6 text-white"><a href={'/host/'+id+'/admin'} className="text-sm text-teal-200 underline">Kembali ke administrator</a><h1 className="mt-3 text-3xl font-bold">Enterprise Workspace</h1><p className="mt-2 text-sm text-slate-200">Katalog role dan penugasan tenant. Penugasan belum memberikan permission baru.</p></header>
 {error&&<div role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-900">{error} <a className="underline" href="/admin/login">Login administrator</a></div>}
 {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-teal-900">{notice}</p>}
 {!data&&!error&&<p role="status">Memuat workspace…</p>}
 {data&&<><h2 className="text-xl font-bold">{data.organization}</h2><div className="grid gap-3 sm:grid-cols-3">{[['Role katalog',data.roles.length],['Program tenant',data.programCount],['Kelas tenant',data.classCount]].map(([title,value])=><div key={title} className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-600">{title}</p><p className="text-3xl font-bold text-slate-900">{value}</p></div>)}</div>
 <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">Penugasan role tenant</h2><p className="my-2 text-sm text-slate-600">Pilih staf non-super-admin yang telah ditugaskan pada kelas sumber.</p><form onSubmit={submit} className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Staf<select required value={staff} onChange={e=>setStaff(e.target.value)} className="mt-1 block w-full rounded border p-2"><option value="">Pilih staf</option>{data.staff.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="text-sm">Role<select required value={role} onChange={e=>setRole(e.target.value)} className="mt-1 block w-full rounded border p-2"><option value="">Pilih role</option>{data.roles.filter(r=>r.scope==='tenant').map(r=><option key={r.code} value={r.code}>{label(r.code)}</option>)}</select></label><button disabled={busy||!staff||!role} className={btn} type="submit">Simpan penugasan</button></form></section>
 <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">Daftar staf dan role</h2><label className="my-3 block text-sm">Cari staf<input value={search} onChange={e=>setSearch(e.target.value)} className="mt-1 block w-full rounded border p-2" placeholder="Nama staf"/></label>{data.staff.filter(s=>s.name.toLowerCase().includes(search.toLowerCase())).map(s=><div key={s.id} className="border-t py-3"><h3 className="font-semibold">{s.name}</h3>{s.roles.length===0&&<p className="text-sm text-slate-500">Belum ada penugasan</p>}<div className="flex flex-wrap gap-2">{s.roles.map(r=><span key={r} className="rounded border p-2 text-sm">{label(r)} <button disabled={busy} type="button" className="ml-2 font-bold text-rose-700" onClick={()=>{if(window.confirm('Cabut penugasan '+label(r)+'?'))void change(s.id,r,'revoke')}}>Cabut</button></span>)}</div></div>)}{!data.staff.length&&<p className="text-sm text-slate-600">Belum ada staf yang memenuhi syarat.</p>}</section>
 <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">Katalog 15 role</h2><div className="mt-3 grid gap-2 sm:grid-cols-3">{data.roles.map(r=><div key={r.code} className="rounded border p-3"><p className="font-semibold">{label(r.code)}</p><p className="text-xs text-slate-600">{label(r.scope)}</p></div>)}</div></section></>}
 </main>
}
