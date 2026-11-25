import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const schema=z.object({items:z.array(z.object({id:z.string().uuid(),timer:z.number().int().min(0).max(86400),hidden:z.boolean()}).strict()).min(1).max(500)}).strict();
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const data=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.class_flow_config($1) AS result',[classId])).rows[0].result);return NextResponse.json(data,{headers:{'Cache-Control':'private, no-store'}})}catch(e){return privateError(e)}
}
export async function PUT(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;const body=schema.safeParse(await req.json().catch(()=>null));
 if(!body.success)return NextResponse.json({error:'Konfigurasi tidak valid'},{status:400});
 try{await transaction({classId,staffId},async db=>{await db.query('SELECT trainlive.save_class_flow($1,$2::jsonb)',[classId,JSON.stringify(body.data.items)])});return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}})}catch(e){return privateError(e)}
}
