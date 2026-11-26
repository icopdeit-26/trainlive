import type {Metadata} from 'next';
import {transaction} from '@/lib/db';
export const metadata:Metadata={title:'Verifikasi Sertifikat | TrainLive',robots:{index:false,follow:false},referrer:'no-referrer'};
export const dynamic='force-dynamic';
export const runtime='nodejs';
export default async function VerifyCertificate({searchParams}:{searchParams:Promise<{number?:string|string[]}>}){
 const q=await searchParams;const number=typeof q.number==='string'?q.number.trim().toUpperCase():'';
 let result:{status:string;issuedAt?:string;revokedAt?:string}|null=null;
 if(/^TL-[A-F0-9]{32}$/.test(number)){try{result=await transaction(null,async db=>(await db.query('SELECT trainlive.verify_certificate($1) AS result',[number])).rows[0].result)}catch{result={status:'unavailable'}}}
 else if(number)result={status:'not_found'};
 const date=(s?:string)=>s?new Date(s).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'}):'—';
 return <main className="mx-auto max-w-xl space-y-5 p-6"><header><p className="text-sm font-bold text-teal-800">TRAINLIVE</p><h1 className="text-3xl font-bold">Verifikasi sertifikat</h1><p>Periksa status nomor sertifikat yang tercetak pada dokumen.</p></header><form action="/verify-certificate" method="get" className="space-y-3 rounded-xl border p-4"><label>Nomor sertifikat<input name="number" defaultValue={number.slice(0,35)} required maxLength={35} pattern="TL-[A-Fa-f0-9]{32}" className="block w-full rounded border p-2" autoComplete="off"/></label><button className="rounded bg-teal-800 px-4 py-2 text-white">Verifikasi</button></form>{result&&<section role="status" className="space-y-2 rounded-xl border p-5"><h2 className="text-xl font-bold">{result.status==='issued'?'Terdaftar — aktif':result.status==='revoked'?'Sertifikat dicabut':result.status==='not_found'?'Nomor tidak ditemukan':'Layanan sementara tidak tersedia'}</h2>{result.issuedAt&&<p>Tanggal terbit: {date(result.issuedAt)}</p>}{result.revokedAt&&<p>Tanggal dicabut: {date(result.revokedAt)}</p>}<p className="text-sm text-slate-600">Pemeriksaan ini hanya membuktikan status nomor dalam register. Tidak mengesahkan nama pemegang, isi PDF atau tanda tangan digital. Hubungi penerbit untuk verifikasi identitas dan dokumen.</p></section>}</main>
}
