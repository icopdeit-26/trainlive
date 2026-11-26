import {readFile} from 'node:fs/promises';
import {z} from 'zod';
const schema=z.object({status:z.enum(['success','failure']),checkedAt:z.string().datetime(),lastSuccessAt:z.string().datetime().nullable()}).strict();
export async function backupStatus(now=Date.now()){
 try{
 const raw=await readFile('/run/trainlive-ops/backup-status.json',{encoding:'utf8'});
 if(raw.length>4096)throw Error('invalid status');
 const parsed=schema.parse(JSON.parse(raw));
 const checked=Date.parse(parsed.checkedAt),last=parsed.lastSuccessAt?Date.parse(parsed.lastSuccessAt):null;
 if(checked>now+60000||(last!==null&&(last>checked||last>now+60000))||(parsed.status==='success'&&last!==checked))throw Error('invalid timestamp');
 return {...parsed,freshness:last===null?'unknown':now-last>26*3600000?'stale':'recent'};
 }catch{return {status:'unknown',checkedAt:null,lastSuccessAt:null,freshness:'unknown'}}
}
