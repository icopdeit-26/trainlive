import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const input=z.object({staffId:z.string().uuid(),role:z.enum(['tenant_admin','program_admin','training_coordinator','hrd','corporate_university','content_developer','content_reviewer','executive','auditor']),action:z.enum(['assign','revoke'])}).strict();
type Context={params:Promise<{classId:string}>};
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;
 const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try {
 const data=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_workspace($1) AS result',[classId])).rows[0].result);
 return NextResponse.json(data,{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return privateError(e)}
}
export async function POST(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;
 const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 const body=input.safeParse(await req.json().catch(()=>null));
 if(!body.success)return NextResponse.json({error:'Data penugasan tidak valid'},{status:400});
 try{
 await transaction({classId,staffId},async db=>{await db.query('SELECT trainlive.enterprise_change_assignment($1,$2,$3,$4)',[classId,body.data.staffId,body.data.role,body.data.action])});
 return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return privateError(e)}
}
