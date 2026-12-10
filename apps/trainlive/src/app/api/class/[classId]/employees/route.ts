import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const plain=(max:number)=>z.string().trim().max(max).regex(/^[^\x00-\x1f\x7f<>]*$/);
const schema=z.object({id:z.string().uuid().nullable(),unitId:z.string().uuid().nullable(),code:z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/),name:plain(160).refine(v=>v.length>=2),position:plain(160),level:plain(80),active:z.boolean()}).strict();
const headers={'Cache-Control':'private, no-store'};
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const data=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.employee_directory($1) AS result',[classId])).rows[0].result);return NextResponse.json(data,{headers})}catch(e){return privateError(e)}
}
export async function PUT(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;const body=schema.safeParse(await req.json().catch(()=>null));
 if(!body.success)return NextResponse.json({error:'Data pegawai tidak valid'},{status:400});
 const d=body.data;
 try{const id=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.save_employee_profile($1,$2,$3,$4,$5,$6,$7,$8) AS result',[classId,d.id,d.unitId,d.code,d.name,d.position,d.level,d.active])).rows[0].result);return NextResponse.json({id},{headers})}catch(e){return privateError(e)}
}
