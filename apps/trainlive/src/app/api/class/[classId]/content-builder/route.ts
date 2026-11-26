import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const uuid=z.string().uuid();
const input=z.discriminatedUnion('action',[
 z.object({action:z.literal('clone'),versionId:uuid}).strict(),
 z.object({action:z.literal('edit'),versionId:uuid,itemId:uuid,title:z.string().trim().min(3).max(160),prompt:z.string().max(4000),timer:z.number().int().min(0).max(86400)}).strict(),
 z.object({action:z.enum(['submit','return','publish']),versionId:uuid,note:z.string().max(1000)}).strict()
]);
const headers={'Cache-Control':'private, no-store'};
export async function GET(req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId,v=new URL(req.url).searchParams.get('versionId');
 if(v!==null&&!uuid.safeParse(v).success)return NextResponse.json({error:'Versi tidak valid'},{status:400});
 try{const result=await transaction({classId,staffId},async db=>(await db.query(v?'SELECT trainlive.enterprise_content_preview($1,$2) AS result':'SELECT trainlive.enterprise_content_catalog($1) AS result',v?[classId,v]:[classId])).rows[0].result);return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
export async function POST(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const parsed=input.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:'Data materi tidak valid'},{status:400});
 const staffId=auth.session.staffId,d=parsed.data;
 try{const result=await transaction({classId,staffId},async db=>{
 if(d.action==='clone')return {id:(await db.query('SELECT trainlive.enterprise_content_clone($1,$2) AS id',[classId,d.versionId])).rows[0].id};
 if(d.action==='edit')await db.query('SELECT trainlive.enterprise_content_edit($1,$2,$3,$4,$5,$6)',[classId,d.versionId,d.itemId,d.title,d.prompt,d.timer]);
 else await db.query('SELECT trainlive.enterprise_content_transition($1,$2,$3,$4)',[classId,d.versionId,d.action,d.note]);
 return {updated:true};
 });return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
