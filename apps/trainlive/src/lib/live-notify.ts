// A single dedicated LISTEN connection per app process, never one per SSE client.
// PostgreSQL NOTIFY carries only a UUID; authenticated APIs remain authoritative.
import {Client} from 'pg';
import {runtimePoolConfig} from './db-config';
import {invalidateClass} from './live-events';
type Bridge={client?:Client;connecting:boolean;retryAt:number};
const g=globalThis as unknown as {trainliveNotifyBridge?:Bridge};
const state=g.trainliveNotifyBridge??(g.trainliveNotifyBridge={connecting:false,retryAt:0});
export function ensureNotifyBridge(){
 if(state.client||state.connecting||Date.now()<state.retryAt)return;
 state.connecting=true;
 void (async()=>{
  let client:Client|undefined;
  const disconnect=()=>{
   if(state.client===client)state.client=undefined;
   state.retryAt=Date.now()+5000;
   if(client)void client.end().catch(()=>{});
  };
  try{
   client=new Client({...runtimePoolConfig(),application_name:'trainlive-event-listener'});
   client.on('error',disconnect);
   client.on('end',()=>{if(state.client===client){state.client=undefined;state.retryAt=Date.now()+5000;}});
   client.on('notification',n=>{
    if(n.channel==='trainlive_class_invalidate'&&n.payload&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(n.payload))invalidateClass(n.payload);
   });
   await client.connect();
   await client.query('LISTEN trainlive_class_invalidate');
   state.client=client;
  }catch{disconnect();}finally{state.connecting=false;}
 })();
}
