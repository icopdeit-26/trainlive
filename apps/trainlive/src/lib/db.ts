import { Pool, type PoolClient } from 'pg';
import { runtimePoolConfig } from './db-config';
import {recordTransaction,recordPoolWait} from './operations-telemetry';
import {performance} from 'node:perf_hooks';

type Claims = { classId:string; participantId?:string; staffId?:string };
const globalForPg = globalThis as unknown as { trainlivePg?:Pool };
function getPool() {
 if (globalForPg.trainlivePg) return globalForPg.trainlivePg;
 const pool = new Pool(runtimePoolConfig());
 // An idle client dropped by the server/pooler must not crash the process.
 // Never log the error object: it can include connection details.
 pool.on('error', () => { console.error('trainlive: idle PostgreSQL client error'); });
 return globalForPg.trainlivePg = pool;
}
export async function transaction<T>(claims:Claims|null, fn:(c:PoolClient)=>Promise<T>):Promise<T> {
 const started=performance.now();
 let client:PoolClient|undefined;
 let failed=true;
 let discard=false;
 try {
  const poolStart=performance.now();
  try {client=await getPool().connect();recordPoolWait(performance.now()-poolStart,false);}
  catch(err){recordPoolWait(performance.now()-poolStart,true);throw err;}
  // Static simple-query batch: one network round trip, same transaction and restricted role.
  // Do not interpolate user input. Claims remain parameterized and transaction-local.
  await client.query('BEGIN; SET LOCAL ROLE trainlive_app');
  if (claims) {
   await client.query(
    'SELECT set_config($1,$2,true),set_config($3,$4,true),set_config($5,$6,true)',
    ['trainlive.class_id',claims.classId,'trainlive.participant_id',claims.participantId||'',
     'trainlive.staff_id',claims.staffId||'']
   );
  }
  const result=await fn(client);
  await client.query('COMMIT');
  failed=false;
  return result;
 } catch(err) {
  if(client){try{await client.query('ROLLBACK');}catch{discard=true;}}
  throw err;
 } finally {client?.release(discard);recordTransaction(performance.now()-started,failed);}
}
