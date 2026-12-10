import { NextResponse } from 'next/server';
import { transaction } from '@/lib/db';
import { guardClass,privateError,requireSameOrigin } from '@/lib/api';
export const runtime='nodejs';
export async function POST(req:Request,{params}:{params:Promise<{classId:string}>}){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;
 const auth=await guardClass(classId,'participant');
 if(auth.response)return auth.response;
 const s=auth.session!;
 if(s.kind!=='participant')return NextResponse.json({error:'forbidden'},{status:403});
 try{
  await transaction({classId:s.classId,participantId:s.participantId},async db=>{
   // The write CTE preserves membership enforcement and atomic attendance logging.
   // If RLS rejects the participant UPDATE, no attendance row can be inserted.
   const result=await db.query(
    "WITH member AS (UPDATE trainlive.participant SET last_seen_at=now() WHERE class_id=$1 AND id=$2 RETURNING class_id,id) INSERT INTO trainlive.attendance_log(class_id,participant_id,event) SELECT class_id,id,'heartbeat' FROM member",
    [s.classId,s.participantId]);
   if(result.rowCount!==1)throw Object.assign(new Error('not member'),{code:'42501'});
  });
  return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return privateError(e)}
}
