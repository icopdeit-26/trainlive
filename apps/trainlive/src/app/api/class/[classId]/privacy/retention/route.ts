import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const headers={'Cache-Control':'private, no-store'};
const schema=z.object({proposalId:z.string().uuid(),action:z.enum(['approved','rejected']),note:z.string().trim().min(10).max(1000)}).strict();
export async function GET(req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');if(auth.response)return auth.response;
 const s=auth.session;if(s?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403,headers});
 const q=new URL(req.url).searchParams;
 const paging=z.object({page:z.coerce.number().int().min(1).max(1000000),size:z.coerce.number().int().min(1).max(100)}).safeParse({page:q.get('page')??'1',size:q.get('size')??'25'});
 if(!paging.success)return NextResponse.json({error:'invalid pagination'},{status:400,headers});
 try{const result=await transaction({classId,staffId:s.staffId},async db=>(await db.query('SELECT trainlive.privacy_retention_register_page($1,$2,$3) AS result',[classId,paging.data.page,paging.data.size])).rows[0].result);return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
export async function POST(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');if(auth.response)return auth.response;
 const s=auth.session;if(s?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403,headers});
 const input=schema.safeParse(await req.json().catch(()=>null));if(!input.success)return NextResponse.json({error:'invalid decision'},{status:400,headers});
 const d=input.data;
 try{await transaction({classId,staffId:s.staffId},async db=>{await db.query('SELECT trainlive.decide_privacy_retention($1,$2,$3,$4)',[classId,d.proposalId,d.action,d.note])});return NextResponse.json({updated:true},{headers})}catch(e){return privateError(e)}
}
