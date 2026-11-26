'use client';
import {useParams} from 'next/navigation';
import {useEffect,useState} from 'react';
type Certificate={id:string;number:string;title:string;status:'issued'|'revoked';issuedAt:string;revokedAt:string|null};
export default function MyCertificates(){
 const {classId}=useParams<{classId:string}>();
 const [data,setData]=useState<{classId:string;certificates:Certificate[]}|null>(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;const controller=new AbortController();setData(null);setError('');fetch('/api/class/'+encodeURIComponent(classId)+'/my-certificates',{cache:'no-store',signal:controller.signal}).then(async r=>{if(!r.ok)throw Error(r.status===403?'Sesi peserta tidak valid.':'Sertifikat tidak dapat dimuat.');return r.json()}).then(d=>{if(active&&d.classId===classId)setData(d)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false;controller.abort()}},[classId]);
 const m=data?.classId===classId?data:null;
 return <main className="mx-auto max-w-2xl space-y-4 p-6"><a className="text-teal-800 underline" href={'/class/'+encodeURIComponent(classId)}>Kembali ke kelas</a><h1 className="text-3xl font-bold">Sertifikat saya</h1>{error&&<p role="alert">{error}</p>}{!error&&!m&&<p role="status">Memuat sertifikat...</p>}{m&&!m.certificates.length&&<p>Belum ada sertifikat diterbitkan.</p>}{m?.certificates.map(c=><article key={c.id} className="space-y-2 rounded-xl border p-4"><h2 className="font-bold">{c.title}</h2><p className="break-all">{c.number}</p><p>{c.status==='issued'?'Aktif':'Dicabut'}</p>{c.status==='issued'&&<a className="block text-teal-800 underline" href={'/api/class/'+encodeURIComponent(classId)+'/certificates/'+encodeURIComponent(c.id)+'/pdf'}>Unduh PDF</a>}<a className="block text-teal-800 underline" href={'/verify-certificate?number='+encodeURIComponent(c.number)}>Periksa status</a></article>)}</main>
}
