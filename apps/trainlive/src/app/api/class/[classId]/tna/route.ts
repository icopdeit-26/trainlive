import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const year=z.number().int().min(2000).max(2100);
const level=z.number().int().min(1).max(5);
const schema=z.object({id:z.string().uuid().nullable(),employeeId:z.string().uuid(),programId:z.string().uuid().nullable(),year,competency:z.string().trim().min(3).max(160).regex(/^[^\x00-\x1f\x7f<>]+$/),current:level,target:level,importance:level,status:z.enum(['identified','planned','completed'])}).strict();
const headers={'Cache-Control':'private, no-store'};
export async function GET(req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const input=year.safeParse(Number(new URL(req.url).searchParams.get('year')));
 if(!input.success)return NextResponse.json({error:'Tahun tidak valid'},{status:400});
 const staffId=auth.session.staffId;
 try{const result=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_tna($1,$2) AS result',[classId,input.data])).rows[0].result);return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
export async function PUT(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return NextResponse.json({error:'Data TNA tidak valid'},{status:400});
 const d=input.data,staffId=auth.session.staffId;
 try{const id=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_save_tna($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS result',[classId,d.id,d.employeeId,d.programId,d.year,d.competency,d.current,d.target,d.importance,d.status])).rows[0].result);return NextResponse.json({id},{headers})}catch(e){return privateError(e)}
}
