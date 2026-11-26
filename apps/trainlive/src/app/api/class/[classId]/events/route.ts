import {guardClass} from '@/lib/api';
import {subscribeClass} from '@/lib/live-events';
import {ensureNotifyBridge} from '@/lib/live-notify';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req:Request,{params}:{params:Promise<{classId:string}>}){
 const {classId}=await params;
 const auth=await guardClass(classId,'participant');
 if(auth.response)return auth.response;
 if(req.signal.aborted)return new Response(null,{status:499});
 const distributed=await ensureNotifyBridge();
 if(req.signal.aborted)return new Response(null,{status:499});
 const enc=new TextEncoder();
 let cleanup=()=>{};
 const stream=new ReadableStream<Uint8Array>({
  start(c){
   let closed=false;
   let unsubscribe:(()=>void)|null=null;
   let heartbeat:ReturnType<typeof setInterval>|undefined;
   let lifetime:ReturnType<typeof setTimeout>|undefined;
   const close=()=>{if(closed)return;closed=true;unsubscribe?.();clearInterval(heartbeat);clearTimeout(lifetime);req.signal.removeEventListener('abort',close);try{c.close()}catch{}};
   cleanup=close;
   const send=(value:string)=>{if(closed)return;if((c.desiredSize??0)<=0){close();return}try{c.enqueue(enc.encode(value))}catch{close()}};
   unsubscribe=subscribeClass(classId,()=>send('event: invalidate\ndata: refresh\n\n'));
   if(!unsubscribe){close();return}
   req.signal.addEventListener('abort',close,{once:true});
   if(req.signal.aborted){close();return}
   send('retry: 3000\n: connected\n\n');
   heartbeat=setInterval(()=>{ensureNotifyBridge();send(': heartbeat\n\n')},15000);
   lifetime=setTimeout(close,60000);
  },
  cancel(){cleanup()}
 });
 return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform','X-Accel-Buffering':'no','X-TrainLive-Event-Transport':distributed?'postgres-notify':'local-fallback'}});
}
