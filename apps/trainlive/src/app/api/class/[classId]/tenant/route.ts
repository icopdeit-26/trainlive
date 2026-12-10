import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const schema=z.object({name:z.string().trim().min(2).max(160).regex(/^[^\x00-\x1f\x7f<>]+$/),primaryColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),tagline:z.string().trim().max(240).regex(/^[^\x00-\x1f\x7f<>]*$/)}).strict();
const headers={'Cache-Control':'private, no-store'};
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const data=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.tenant_profile($1) AS result',[classId])).rows[0].result);return NextResponse.json(data,{headers})}catch(e){return privateError(e)}
}
export async function PUT(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;const body=schema.safeParse(await req.json().catch(()=>null));
 if(!body.success)return NextResponse.json({error:'Profil institusi tidak valid'},{status:400});
 try{const data=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.save_tenant_profile($1,$2,$3,$4) AS result',[classId,body.data.name,body.data.primaryColor,body.data.tagline])).rows[0].result);return NextResponse.json(data,{headers})}catch(e){return privateError(e)}
}
