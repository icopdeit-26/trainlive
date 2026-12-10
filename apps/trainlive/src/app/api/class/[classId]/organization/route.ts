import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const schema=z.object({id:z.string().uuid().nullable(),parentId:z.string().uuid().nullable(),code:z.string().regex(/^[A-Z][A-Z0-9_-]{1,31}$/),name:z.string().trim().min(2).max(160).regex(/^[^\x00-\x1f\x7f<>]+$/),kind:z.enum(['division','department','region','branch','business_unit','team']),active:z.boolean()}).strict();
const headers={'Cache-Control':'private, no-store'};
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const data=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.organization_units($1) AS result',[classId])).rows[0].result);return NextResponse.json(data,{headers})}catch(e){return privateError(e)}
}
export async function PUT(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;const body=schema.safeParse(await req.json().catch(()=>null));
 if(!body.success)return NextResponse.json({error:'Data unit tidak valid'},{status:400});
 const d=body.data;
 try{const id=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.save_organization_unit($1,$2,$3,$4,$5,$6,$7) AS result',[classId,d.id,d.parentId,d.code,d.name,d.kind,d.active])).rows[0].result);return NextResponse.json({id},{headers})}catch(e){return privateError(e)}
}
