'use client';
import {useParams} from 'next/navigation';
import {useEffect,useState} from 'react';
import {EnterpriseNavigation} from '@/components/enterprise-permissions';
type Matrix={permissions:string[];roles:{code:string;scope:string;permissions:string[]}[];effective:string[]};
export default function PermissionMatrix(){
 const {classId}=useParams<{classId:string}>();
 const [data,setData]=useState<Matrix|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0),[search,setSearch]=useState('');
 useEffect(()=>{let active=true;setData(null);setError('');
 fetch('/api/class/'+encodeURIComponent(classId)+'/permission-matrix',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error(r.status===403?'Anda tidak memiliki izin membaca matriks.':'Matriks tidak dapat dimuat.');return r.json()}).then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[classId,revision]);
 const roles=data?.roles.filter(r=>[r.code,r.scope].join(' ').includes(search.trim().toLowerCase()))||[];
 return <main className="mx-auto max-w-7xl space-y-5 p-5 sm:p-8"><header className="rounded-xl bg-slate-900 p-6 text-white"><a className="text-teal-200 underline" href={'/host/'+classId}>Kembali ke konsol staff</a><p className="mt-4 text-xs uppercase tracking-widest">M05 / Access Governance</p><h1 className="text-3xl font-bold">Permission Matrix</h1><p className="mt-2 text-sm">Katalog grant aktual dari database. Read-only.</p></header><EnterpriseNavigation classId={classId}/>
 {error&&<p role="alert" className="rounded bg-rose-50 p-4 text-rose-900">{error}</p>}{!data&&!error&&<p role="status">Memuat permission matrix...</p>}
 <button type="button" className="rounded border px-4 py-2" onClick={()=>setRevision(x=>x+1)}>Refresh</button>
 {data&&<><section className="grid gap-3 sm:grid-cols-3">{[['Role catalog',data.roles.length],['Permission catalog',data.permissions.length],['Hak akses efektif Anda',data.effective.length]].map(([t,v])=><article key={t} className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-600">{t}</p><p className="text-3xl font-bold">{v}</p></article>)}</section>
 <section className="rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Hak akses efektif</h2><p className="mt-2 text-sm">{data.effective.join(', ')||'Tidak ada permission enterprise.'}</p></section>
 <section className="rounded-xl border bg-white p-5"><h2 className="text-xl font-bold">Matriks role dan permission</h2><p className="text-sm text-slate-600">Grant katalog bukan bukti bahwa role telah ditugaskan kepada pengguna. Akses aktual tetap bergantung pada sesi, penugasan kelas dan tenant. Role tanpa grant baru tetap menggunakan akses existing.</p><label className="my-3 block">Cari role atau scope<input value={search} onChange={e=>setSearch(e.target.value)} className="block w-full rounded border p-2"/></label><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Role</th><th>Scope</th>{data.permissions.map(p=><th key={p} className="min-w-28 px-2 py-2">{p}</th>)}</tr></thead><tbody>{roles.map(r=><tr key={r.code} className="border-t"><th className="py-3">{r.code}</th><td>{r.scope}</td>{data.permissions.map(p=><td key={p} className="px-2 text-center">{r.permissions.includes(p)?'Grant':'—'}</td>)}</tr>)}</tbody></table></div></section></>}
 </main>
}
