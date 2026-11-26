import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const schema=z.object({id:z.string().uuid().nullable(),code:z.string().regex(/^[A-Z][A-Z0-9_-]{2,31}$/),title:z.string().trim().min(3).max(160).regex(/^[^\x00-\x1f\x7f<>]+$/),description:z.string().trim().max(2000)}).strict();
const headers={'Cache-Control':'private, no-store'};
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const data=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_programs($1) AS result',[classId])).rows[0].result);return NextResponse.json(data,{headers})}catch(e){return privateError(e)}
}
export async function PUT(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const body=schema.safeParse(await req.json().catch(()=>null));
 if(!body.success)return NextResponse.json({error:'Data program tidak valid'},{status:400});
 const d=body.data,staffId=auth.session.staffId;
 try{const id=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_save_program($1,$2,$3,$4,$5) AS result',[classId,d.id,d.code,d.title,d.description])).rows[0].result);return NextResponse.json({id},{headers})}catch(e){return privateError(e)}
}
