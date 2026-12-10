import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s});
const query=z.object({from:day,to:day}).refine(v=>v.to>=v.from&&(Date.parse(v.to)-Date.parse(v.from))/86400000<=92);
export async function GET(req:Request,{params}:{params:Promise<{classId:string}>}){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const q=new URL(req.url).searchParams;
 const input=query.safeParse({from:q.get('from'),to:q.get('to')});
 if(!input.success)return NextResponse.json({error:'Periode tidak valid'},{status:400});
 const staffId=auth.session.staffId;
 try{const result=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_governance_overview($1,$2::date,$3::date) AS result',[classId,input.data.from,input.data.to])).rows[0].result);return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}})}catch(e){return privateError(e)}
}
