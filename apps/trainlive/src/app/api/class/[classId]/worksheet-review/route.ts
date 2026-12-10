import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const schema=z.object({submissionId:z.string().uuid(),accuracy:z.number().int().min(0).max(40),completeness:z.number().int().min(0).max(30),analysis:z.number().int().min(0).max(30),feedback:z.string().max(4000)}).strict();
const headers={'Cache-Control':'private, no-store'};
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const result=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.worksheet_review_workspace($1) AS result',[classId])).rows[0].result);return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
export async function PUT(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return NextResponse.json({error:'Rubric tidak valid'},{status:400});
 const d=input.data,staffId=auth.session.staffId;
 try{const score=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.save_worksheet_review($1,$2,$3,$4,$5,$6) AS score',[classId,d.submissionId,d.accuracy,d.completeness,d.analysis,d.feedback])).rows[0].score);return NextResponse.json({score},{headers})}catch(e){return privateError(e)}
}
