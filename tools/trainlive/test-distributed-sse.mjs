// Two separate Next processes, same disposable CI PostgreSQL database.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const [publisher,subscriber,classId,code,staffPath]=process.argv.slice(2);
assert.equal(process.env.CI,'true');
for(const url of [publisher,subscriber])assert.match(url,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.notEqual(new URL(publisher).port,new URL(subscriber).port);
const staff=readFileSync(staffPath,'utf8').trim();
const join=await fetch(subscriber+'/api/join',{method:'POST',headers:{'content-type':'application/json',origin:subscriber},body:JSON.stringify({code,displayName:'Distributed CI Participant',unit:'CI',consent:true})});
assert.equal(join.status,200);
const cookie=join.headers.get('set-cookie')?.split(';')[0];assert.ok(cookie);
const view=await fetch(publisher+'/api/class/'+classId+'/items',{headers:{authorization:'Bearer '+staff}});
assert.equal(view.status,200);const item=(await view.json()).items.find(x=>x.item_key==='SC1');assert.ok(item);
const ac=new AbortController();const timeout=setTimeout(()=>ac.abort(),15000);
let reader;
try{
 const stream=await fetch(subscriber+'/api/class/'+classId+'/events',{headers:{cookie},signal:ac.signal});
 assert.equal(stream.status,200);
 assert.equal(stream.headers.get('x-trainlive-event-transport'),'postgres-notify','dedicated listener must be ready');
 reader=stream.body.getReader();
 const decoder=new TextDecoder();let buffer='';
 async function wait(marker){while(!buffer.includes(marker)){const chunk=await reader.read();assert.equal(chunk.done,false);buffer+=decoder.decode(chunk.value,{stream:true});assert.ok(buffer.length<8192);}buffer='';}
 await wait(': connected');
 const t=performance.now();
 const action=await fetch(publisher+'/api/class/'+classId+'/action',{method:'POST',headers:{authorization:'Bearer '+staff,'content-type':'application/json',origin:publisher},body:JSON.stringify({itemId:item.id,action:'open'})});
 assert.equal(action.status,200);
 await wait('event: invalidate\ndata: refresh');
 const elapsedMs=Math.round(performance.now()-t);
 console.log('SSE_DISTRIBUTED_EVIDENCE '+JSON.stringify({publisherProcess:'A',subscriberProcess:'B',received:true,elapsedMs,targetMs:1000,met:elapsedMs<=1000}));
}finally{clearTimeout(timeout);ac.abort();if(reader)await reader.cancel().catch(()=>{});}
