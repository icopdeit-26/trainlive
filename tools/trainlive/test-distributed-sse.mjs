// Two separate Next processes, same disposable CI PostgreSQL database.
// One class with 30 independently authenticated subscribers.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const [publisher,subscriber,classId,code,staffPath]=process.argv.slice(2);
assert.equal(process.env.CI,'true');
for(const url of [publisher,subscriber])assert.match(url,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.notEqual(new URL(publisher).port,new URL(subscriber).port);
const staff=readFileSync(staffPath,'utf8').trim();
const count=30, sessions=[];
const ac=new AbortController();
let timeout;
try{
 for(let i=0;i<count;i++){
  const join=await fetch(subscriber+'/api/join',{method:'POST',headers:{'content-type':'application/json',origin:subscriber},body:JSON.stringify({code,displayName:'Distributed CI Participant '+i,unit:'CI',consent:true})});
  assert.equal(join.status,200,'join '+i);
  const cookie=join.headers.get('set-cookie')?.split(';')[0];assert.ok(cookie);
  sessions.push({cookie,reader:null,buffer:'',decoder:new TextDecoder()});
 }
 assert.equal(new Set(sessions.map(x=>x.cookie)).size,count,'independent participant sessions');
 const view=await fetch(publisher+'/api/class/'+classId+'/items',{headers:{authorization:'Bearer '+staff}});
 assert.equal(view.status,200);const item=(await view.json()).items.find(x=>x.item_key==='SC1');assert.ok(item);
 timeout=setTimeout(()=>ac.abort(),25000);
 async function wait(session,marker){
  while(!session.buffer.includes(marker)){
   const chunk=await session.reader.read();assert.equal(chunk.done,false,'stream closed before event');
   session.buffer+=session.decoder.decode(chunk.value,{stream:true});assert.ok(session.buffer.length<8192);
  }
  session.buffer=session.buffer.slice(session.buffer.indexOf(marker)+marker.length);
 }
 await Promise.all(sessions.map(async session=>{
  const stream=await fetch(subscriber+'/api/class/'+classId+'/events',{headers:{cookie:session.cookie},signal:ac.signal});
  assert.equal(stream.status,200);
  assert.equal(stream.headers.get('x-trainlive-event-transport'),'postgres-notify','dedicated listener must be ready');
  session.reader=stream.body.getReader();
  await wait(session,': connected');
 }));
 const t=performance.now();
 const receipts=Promise.all(sessions.map(async session=>{await wait(session,'event: invalidate\ndata: refresh');return Math.round(performance.now()-t)}));
 const action=fetch(publisher+'/api/class/'+classId+'/action',{method:'POST',headers:{authorization:'Bearer '+staff,'content-type':'application/json',origin:publisher},body:JSON.stringify({itemId:item.id,action:'open'})}).then(response=>assert.equal(response.status,200));
 const [latencies]=await Promise.all([receipts,action]);
 latencies.sort((a,b)=>a-b);
 assert.equal(latencies.length,count);
 const p95=latencies[Math.ceil(count*.95)-1],max=latencies.at(-1);
 console.log('SSE_DISTRIBUTED_EVIDENCE '+JSON.stringify({publisherProcess:'A',subscriberProcess:'B',subscribers:count,received:latencies.length,p95Ms:p95,maxMs:max,targetMs:1000,met:max<=1000}));
}finally{clearTimeout(timeout);ac.abort();await Promise.allSettled(sessions.map(x=>x.reader?.cancel()));}
