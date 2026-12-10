import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError,requireSameOrigin} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{classId:string}>};
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('request'),participantId:z.string().uuid(),evidence:z.string().trim().min(10).max(1000)}).strict(),
 z.object({action:z.literal('issue'),certificateId:z.string().uuid()}).strict(),
 z.object({action:z.literal('revoke'),certificateId:z.string().uuid(),reason:z.string().trim().min(10).max(1000)}).strict()
]);
const headers={'Cache-Control':'private, no-store'};
export async function GET(_req:Request,{params}:Context){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const result=await transaction({classId,staffId},async db=>{
 const register=(await db.query('SELECT trainlive.completion_certificate_register($1) AS result',[classId])).rows[0].result;
 const canApprove=(await db.query('SELECT trainlive.can_create_class() AS allowed')).rows[0].allowed;
 const attendance=(await db.query('SELECT trainlive.attendance_approval_register($1) AS result',[classId])).rows[0].result;
 const participants=(await db.query('SELECT p.id,p.display_name AS name FROM trainlive.participant p WHERE p.class_id=$1 ORDER BY p.display_name,p.id',[classId])).rows;
 const eligible=new Set((attendance.participants as {id:string;status:string}[]).filter(p=>p.status==='approved').map(p=>p.id));
 return {...register,canApprove,participants:participants.filter(p=>eligible.has(p.id))};
 });return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
export async function POST(req:Request,{params}:Context){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return NextResponse.json({error:'Data sertifikat tidak valid'},{status:400});
 const d=input.data,staffId=auth.session.staffId;
 try{const result=await transaction({classId,staffId},async db=>{
 if(d.action==='request')return {id:(await db.query('SELECT trainlive.request_completion_certificate($1,$2,$3) AS id',[classId,d.participantId,d.evidence])).rows[0].id};
 await db.query('SELECT trainlive.transition_completion_certificate($1,$2,$3,$4)',[classId,d.certificateId,d.action,d.action==='revoke'?d.reason:'']);
 return {updated:true};
 });return NextResponse.json(result,{headers})}catch(e){return privateError(e)}
}
