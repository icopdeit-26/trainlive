import { NextResponse } from 'next/server';
import { z } from 'zod';
import { transaction } from '@/lib/db';
import { guardClass,privateError,requireSameOrigin } from '@/lib/api';
export const runtime='nodejs';
const schema=z.object({
 worksheetId:z.string().uuid(),data:z.record(z.string(),z.unknown()),submit:z.boolean(),
 confirmNoSensitiveData:z.boolean().optional()
}).strict();
type Field={id:string;type:string;required?:boolean;options?:string[]};
type Ws={id:string;ws_key:string;payload:{fields?:Field[];repeatable_group?:{min:number;max:number;fields:Field[]};completion_rule?:string};
 due_at:string};
function validField(f:Field,value:unknown):boolean{
 if(!f.required)return true;
 if(value===undefined||value===null)return false;
 if(Array.isArray(value))return value.length>0&&value.every(x=>typeof x==='string'&&(!f.options||f.options.includes(x)));
 if(typeof value==='string')return value.trim().length>0&&(!f.options||f.options.includes(value));
 return typeof value==='boolean' || (typeof value==='number'&&Number.isFinite(value));
}
function checkData(ws:Ws,data:Record<string,unknown>,maxTarget:string):string|null{
 const p=ws.payload;
 if(ws.ws_key==='LK2')return 'LK2 dibuat otomatis dari RF1–RF4.';
 if(p.repeatable_group){
  const g=p.repeatable_group,v=data.initiatives;
  if(!Array.isArray(v)||v.length<g.min||v.length>g.max)return 'Isi 3–5 inisiatif.';
  for(const [i,initiative] of v.entries()){
   if(typeof initiative!=='object'||!initiative||Array.isArray(initiative))return 'Inisiatif tidak valid.';
   for(const f of g.fields)if(!validField(f,(initiative as Record<string,unknown>)[f.id]))
    return 'Inisiatif '+(i+1)+': '+f.id+' wajib diisi.';
   const target=(initiative as Record<string,unknown>).target;
   if(typeof target!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(target)||target>maxTarget)
    return 'Target tanggal harus paling lambat '+maxTarget+'.';
  }
 } else {
  for(const f of p.fields||[])if(!validField(f,data[f.id]))return 'Kolom '+f.id+' wajib diisi.';
 }
 return null;
}
export async function GET(_req:Request,{params}:{params:Promise<{classId:string}>}){
 const {classId}=await params;
 const auth=await guardClass(classId,'participant');if(auth.response)return auth.response;
 const s=auth.session!;if(s.kind!=='participant')return NextResponse.json({error:'forbidden'},{status:403});
 try {
  const {rows,branding,participant}=await transaction({classId:s.classId,participantId:s.participantId},async db=>{
   // Key explanations cannot be issued until all RF1–RF4 have been revealed.
   await db.query('SELECT trainlive.regenerate_lk2()');
   // Keep automatic LK2 regeneration in its own preceding statement so the
   // read sees its committed-in-transaction changes. Fetch class context and
   // worksheets together using the same scoped joins and runtime RLS.
   type WorksheetRow={id:string|null;ws_key:string;title:string;module_no:number;slide_ref:number|null;payload:unknown;due_at:string;data_json:unknown;status:string|null;submitted_at:string|null};
   type Context={branding:{clientName:string;trainingTitle:string;trainingSubtitle:string;themePreset:string}|null;participant:{displayName:string;unit:string}|null};
   const joined=(await db.query<WorksheetRow & Context>(
    `WITH worksheets AS (
        SELECT w.class_id AS scope_id,w.id,w.ws_key,w.title,w.module_no,w.slide_ref,w.payload,w.due_at,s.data_json,s.status,s.submitted_at
        FROM trainlive.class_worksheet w LEFT JOIN trainlive.worksheet_submission s ON s.class_id=w.class_id AND s.class_worksheet_id=w.id AND s.participant_id=$2
        WHERE w.class_id=$1
       ), context AS (
        SELECT c.id AS scope_id,jsonb_build_object('clientName',c.client_name,'trainingTitle',c.training_title,'trainingSubtitle',c.training_subtitle,'themePreset',c.theme_preset) AS branding,
        CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('displayName',p.display_name,'unit',p.unit) END AS participant
        FROM trainlive.class_session c LEFT JOIN trainlive.participant p ON p.class_id=c.id AND p.id=$2::uuid WHERE c.id=$1
       )
       SELECT w.id,w.ws_key,w.title,w.module_no,w.slide_ref,w.payload,w.due_at,w.data_json,w.status,w.submitted_at,c.branding,c.participant
       FROM worksheets w FULL JOIN context c USING(scope_id) ORDER BY w.module_no,w.ws_key`,
    [s.classId,s.participantId])).rows;
   const branding=joined[0]?.branding??undefined;
   const participant=joined[0]?.participant??undefined;
   const rows=joined.filter(row=>row.id!==null).map(({branding:unusedBranding,participant:unusedParticipant,...row})=>{
    void unusedBranding;void unusedParticipant;return row;
   });
   return {rows,branding,participant};
  });
  return NextResponse.json({worksheets:rows,branding,participant},{headers:{'Cache-Control':'no-store'}});
 } catch(e){return privateError(e)}
}
export async function POST(req:Request,{params}:{params:Promise<{classId:string}>}){
 const denied=requireSameOrigin(req);if(denied)return denied;
 const {classId}=await params;
 const auth=await guardClass(classId,'participant');if(auth.response)return auth.response;
 const s=auth.session!;if(s.kind!=='participant')return NextResponse.json({error:'forbidden'},{status:403});
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return NextResponse.json({error:'Data lembar kerja tidak valid.'},{status:400});
 const {worksheetId,data,submit,confirmNoSensitiveData}=input.data;
 const dataString=JSON.stringify(data);
 if(dataString.length>20000)return NextResponse.json({error:'Lembar kerja terlalu panjang.'},{status:413});
 if(/\b\d{10,16}\b/.test(dataString)&&!confirmNoSensitiveData)
  return NextResponse.json({error:'Periksa NIK, nomor rekening, dan data rahasia bank sebelum menyimpan.'},{status:400});
 try {
  return await transaction({classId:s.classId,participantId:s.participantId},async db=>{
   // One RLS-scoped statement retrieves the worksheet and its deadline context.
   const ws=(await db.query<Ws & {due:boolean;max_target:string;existing_status:string|null}>(
    "SELECT w.id,w.ws_key,w.payload,w.due_at,now()<=w.due_at AS due,((c.start_at AT TIME ZONE c.timezone)::date+30)::text AS max_target,s.status AS existing_status FROM trainlive.class_worksheet w JOIN trainlive.class_session c ON c.id=w.class_id LEFT JOIN trainlive.worksheet_submission s ON s.class_id=w.class_id AND s.class_worksheet_id=w.id AND s.participant_id=$3 WHERE w.class_id=$1 AND w.id=$2",
    [s.classId,worksheetId,s.participantId])).rows[0];
   if(!ws)return NextResponse.json({error:'Worksheet tidak ditemukan di kelas Anda.'},{status:403});
   if(ws.ws_key==='LK2')return NextResponse.json({error:'LK2 dihasilkan otomatis.'},{status:403});
   if(!ws.due)return NextResponse.json({error:'Batas pengumpulan sudah berlalu.'},{status:409});
   if(submit){
    const reason=checkData(ws,data,ws.max_target);
    if(reason)return NextResponse.json({error:reason},{status:400});
   }
   // INSERT DO NOTHING avoids the UPDATE RLS USING check on a locked row.
   // A separate conditional UPDATE observes the winning concurrent transaction.
   const values=[s.classId,worksheetId,s.participantId,dataString,submit?'submitted':'draft'];
   // A previously submitted row is immutable under RLS. Avoid a redundant
   // conflict probe on normal draft updates and repeated submissions.
   if(ws.existing_status==='submitted')return NextResponse.json({error:'Worksheet sudah disubmit dan terkunci.'},{status:409});
   // If no submission was visible, keep the proven INSERT DO NOTHING path.
   // A concurrent insert can still win; the conditional UPDATE below handles it.
   let saved=ws.existing_status==='draft'?undefined:(await db.query(
    "INSERT INTO trainlive.worksheet_submission(class_id,class_worksheet_id,participant_id,data_json,status,submitted_at) VALUES($1,$2,$3,$4,$5,CASE WHEN $5='submitted' THEN now() ELSE NULL END) ON CONFLICT(class_id,class_worksheet_id,participant_id) DO NOTHING RETURNING id,status",
    values)).rows[0];
   if(!saved) saved=(await db.query(
    "UPDATE trainlive.worksheet_submission SET data_json=$4,status=$5,submitted_at=CASE WHEN $5='submitted' THEN now() ELSE NULL END WHERE class_id=$1 AND class_worksheet_id=$2 AND participant_id=$3 AND status='draft' RETURNING id,status",
    values)).rows[0];
   if(!saved)return NextResponse.json({error:'Worksheet sudah disubmit dan terkunci.'},{status:409});
   const point=submit?(await db.query('SELECT trainlive.award_worksheet($1) awarded',[worksheetId])).rows[0].awarded:false;
   return NextResponse.json({saved:true,status:saved.status,pointsAwarded:point?20:0});
  });
 }catch(e){return privateError(e)}
}
