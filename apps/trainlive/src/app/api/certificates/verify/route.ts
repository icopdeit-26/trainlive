import {NextResponse} from 'next/server';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
export async function GET(req:Request){
 const number=new URL(req.url).searchParams.get('number')||'';
 if(!/^TL-[A-F0-9]{32}$/.test(number))return NextResponse.json({status:'not_found'},{status:404,headers});
 try{
 const result=await transaction(null,async db=>(await db.query('SELECT trainlive.verify_certificate($1) AS result',[number])).rows[0].result);
 return NextResponse.json(result,{status:result.status==='not_found'?404:200,headers});
 }catch{return NextResponse.json({status:'unavailable'},{status:503,headers})}
}
