// A single dedicated LISTEN connection per app process, never one per SSE client.
// PostgreSQL NOTIFY carries only a UUID; authenticated APIs remain authoritative.
import {Client} from 'pg';
import {runtimePoolConfig} from './db-config';
import {invalidateClass} from './live-events';
type Bridge={client?:Client;pending?:Promise<boolean>;retryAt:number};
const g=globalThis as unknown as {trainliveNotifyBridge?:Bridge};
const state:Bridge=g.trainliveNotifyBridge??(g.trainliveNotifyBridge={retryAt:0});
export function ensureNotifyBridge():Promise<boolean>{
 if(state.client)return Promise.resolve(true);
 if(state.pending)return state.pending;
 if(Date.now()<state.retryAt)return Promise.resolve(false);
 state.pending=(async()=>{
  let client:Client|undefined;
  let ended=false;
  const disconnect=()=>{
   ended=true;
   if(state.client===client)state.client=undefined;
   state.retryAt=Date.now()+5000;
   if(client)void client.end().catch(()=>{});
  };
  try{
   // LISTEN requires a session-scoped connection, not a transaction pooler.
   // Managed hosting may explicitly opt out; clients retain polling fallback.
   if(process.env.TRAINLIVE_NOTIFY_ENABLED==='false')return false;
   const direct=process.env.DATABASE_URL_NOTIFY||process.env.DATABASE_URL_APP;
   if(!direct)throw Error('Notification connection is not configured');
   const url=new URL(direct);
   const runtime=new URL(process.env.DATABASE_URL_APP||'');
   if(url.hostname.includes('-pooler.'))throw Error('LISTEN requires a direct endpoint');
   // Do not silently use a privileged owner or a different database.
   if(url.username!==runtime.username||url.pathname!==runtime.pathname)
    throw Error('Notification identity must match restricted runtime identity');
   if(url.hostname!==runtime.hostname.replace('-pooler.','.'))
    throw Error('Notification endpoint must match runtime compute');
   client=new Client({...runtimePoolConfig(direct),application_name:'trainlive-event-listener'});
   client.on('error',disconnect);
   client.on('end',()=>{ended=true;if(state.client===client){state.client=undefined;state.retryAt=Date.now()+5000;}});
   client.on('notification',n=>{
    if(n.channel==='trainlive_class_invalidate'&&n.payload&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(n.payload))invalidateClass(n.payload);
   });
   await client.connect();
   await client.query('LISTEN trainlive_class_invalidate');
   if(ended)return false;
   state.client=client;
   return true;
  }catch{disconnect();return false;}
 })().finally(()=>{state.pending=undefined});
 return state.pending;
}
