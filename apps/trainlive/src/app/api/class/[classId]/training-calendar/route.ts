import {NextResponse} from 'next/server';
import {randomInt} from 'node:crypto';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
import {sessionCookie,signStaff} from '@/lib/auth';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v});
const time=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const plain=(min:number)=>z.string().trim().min(min).max(160).regex(/^[^\x00-\x1f\x7f<>]+$/);
const schema=z.object({programId:z.string().uuid(),name:plain(3),batch:z.string().regex(/^[A-Za-z0-9_-]{1,32}$/),client:plain(2),day,start:time,end:time,zone:z.enum(['Asia/Jakarta','Asia/Makassar','Asia/Jayapura']),capacity:z.number().int().min(1).max(10000)}).strict().refine(v=>v.end>v.start);
const headers={'Cache-Control':'private, no-store'};
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export async function GET(req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const q=new URL(req.url).searchParams,dates=z.object({from:day,to:day}).safeParse({from:q.get('from'),to:q.get('to')});
 if(!dates.success)return NextResponse.json({error:'Periode tidak valid'},{status:400});
 const staffId=auth.session.staffId;
 try{const result=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_calendar($1,$2::date,$3::date) AS result',[classId,dates.data.from,dates.data.to])).rows[0].result);return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
export async function POST(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return NextResponse.json({error:'Jadwal tidak valid'},{status:400});
 const staffId=auth.session.staffId,d=input.data;
 try{
  for(let attempt=0;attempt<8;attempt++){
   try{
    const code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');
    const result=await transaction({classId,staffId},async db=>(await db.query<{result:{classId:string;joinCode:string}}>('SELECT trainlive.enterprise_schedule_class($1,$2,$3,$4,$5,$6::date,$7::time,$8::time,$9,$10,$11) AS result',[classId,d.programId,d.name,d.batch,d.client,d.day,d.start,d.end,d.zone,d.capacity,code])).rows[0].result);
    const res=NextResponse.json(result,{status:201,headers});
    if(!req.headers.get('authorization')?.startsWith('Bearer ')){const token=await signStaff(result.classId,staffId);res.cookies.set(sessionCookie(result.classId),token,{httpOnly:true,secure:process.env.NODE_ENV==='production'||req.headers.get('x-forwarded-proto')==='https',sameSite:'lax',path:'/',maxAge:8*3600})}
    return res;
   }catch(e){if((e as {code?:string}).code==='23505'&&attempt<7)continue;throw e}
  }
  return NextResponse.json({error:'Kode kelas gagal dibuat'},{status:503});
 }catch(e){return privateError(e)}
}
