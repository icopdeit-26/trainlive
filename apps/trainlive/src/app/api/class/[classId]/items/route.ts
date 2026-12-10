import { NextResponse } from 'next/server';
import { transaction } from '@/lib/db';
import { guardClass,privateError } from '@/lib/api';
export const runtime='nodejs';
type Row={id:string;item_key:string;type:string;module_no:number;slide_ref:number|null;order_no:number;
 payload:Record<string,unknown>;hidden:boolean;state:string;timer_sec:number;opened_at:string|null;closed_at:string|null};
function safePayload(row:Row,forStaff:boolean){
 if(!forStaff && row.state==='idle') return {title:row.payload.title||'Aktivitas berikutnya',tag:row.payload.tag};
 const p={...row.payload};
 if(row.state!=='revealed'){
  delete p.correct;delete p.explanation;delete p.legal_basis;
  if(Array.isArray(p.questions)) p.questions=p.questions.map((q:Record<string,unknown>)=>{
   const {correct:unused,...safe}=q;void unused;return safe;
  });
 }
 return p;
}
export async function GET(_req:Request,{params}:{params:Promise<{classId:string}>}) {
 const {classId}=await params;
 const auth=await guardClass(classId);
 if(auth.response) return auth.response;
 const session=auth.session!;
 try {
  const {rows,branding,participant}=await transaction({classId:session.classId,
   participantId:session.kind==='participant'?session.participantId:undefined,
   staffId:session.kind==='staff'?session.staffId:undefined},async db=>{
    // Retrieve item rows and their class context in one RLS-scoped query.
    // FULL JOIN preserves the previous empty-list/context semantics.
    type Context={branding:{clientName:string;trainingTitle:string;trainingSubtitle:string;themePreset:string}|null;participant:{displayName:string;unit:string}|null};
    const joined=(await db.query<Row & Context>(
     `WITH items AS (
        SELECT class_id AS scope_id,id,item_key,type,module_no,slide_ref,order_no,payload,hidden,state,timer_sec,opened_at,closed_at
        FROM trainlive.class_item WHERE class_id=$1
       ), context AS (
        SELECT c.id AS scope_id,jsonb_build_object('clientName',c.client_name,'trainingTitle',c.training_title,'trainingSubtitle',c.training_subtitle,'themePreset',c.theme_preset) AS branding,
         CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('displayName',p.display_name,'unit',p.unit) END AS participant
        FROM trainlive.class_session c LEFT JOIN trainlive.participant p ON p.class_id=c.id AND p.id=$2::uuid WHERE c.id=$1
       )
       SELECT items.id,items.item_key,items.type,items.module_no,items.slide_ref,items.order_no,items.payload,items.hidden,items.state,items.timer_sec,items.opened_at,items.closed_at,context.branding,context.participant FROM items FULL JOIN context USING (scope_id) ORDER BY items.order_no`,
     [classId,session.kind==='participant'?session.participantId:null])).rows;
    const branding=joined[0]?.branding??undefined;
    const participant=joined[0]?.participant??undefined;
    const rows:Row[]=joined.filter(row=>row.id!==null).map(({branding:unusedBranding,participant:unusedParticipant,...row})=>{
     void unusedBranding;void unusedParticipant;return row;
    });
    return {rows,branding,participant};
   });
  return NextResponse.json({classId,branding,participant,items:rows.filter(r=>!r.hidden||session.kind==='staff').map(r=>({...r,payload:safePayload(r,session.kind==='staff')}))},
   {headers:{'Cache-Control':'no-store'}});
 }catch(err){return privateError(err)}
}
