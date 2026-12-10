import {NextResponse} from 'next/server';
import {guardClass,privateError} from '@/lib/api';
import {transaction} from '@/lib/db';
import {transactionTelemetry,poolWaitTelemetry} from '@/lib/operations-telemetry';
import {backupStatus} from '@/lib/operations-backup';
import {performance} from 'node:perf_hooks';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_req:Request,{params}:{params:Promise<{classId:string}>}){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{
 const start=performance.now();
 const preflight=await transaction({classId,staffId},async db=>{
 const allowed=(await db.query('SELECT trainlive.authorize_system_operations($1) AS allowed',[classId])).rows[0]?.allowed;
 if(allowed!==true)throw Object.assign(Error('forbidden'),{code:'42501'});
 return (await db.query('SELECT trainlive.production_preflight() AS result')).rows[0].result;
 });
 const memory=process.memoryUsage();
 return NextResponse.json({classId,asOf:new Date().toISOString(),database:{connected:true,probeMs:Math.round(performance.now()-start),preflightReady:preflight?.ready===true},process:{uptimeSec:Math.floor(process.uptime()),rssMiB:Math.round(memory.rss/1048576),heapUsedMiB:Math.round(memory.heapUsed/1048576)},telemetry:transactionTelemetry(),poolWait:poolWaitTelemetry(),backup:await backupStatus()},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return privateError(e)}
}
