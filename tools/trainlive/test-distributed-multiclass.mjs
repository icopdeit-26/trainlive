// CI only: independently authenticated participants on two separate app processes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const [publisher,subscriber,fixturePath]=process.argv.slice(2);
assert.equal(process.env.CI,'true');
for(const url of [publisher,subscriber])assert.match(url,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.notEqual(new URL(publisher).port,new URL(subscriber).port);
const classes=JSON.parse(readFileSync(fixturePath,'utf8'));
assert.ok([3,20].includes(classes.length));
assert.equal(new Set(classes.map(c=>c.class_id)).size,classes.length);
const sessions=[], ac=new AbortController();
let timeout;
async function readUntil(session,marker){
 while(!session.buffer.includes(marker)){
  const chunk=await session.reader.read();assert.equal(chunk.done,false,'stream closed early');
  session.buffer+=session.decoder.decode(chunk.value,{stream:true});
  assert.ok(session.buffer.length<8192,'unexpected SSE payload');
 }
 session.buffer=session.buffer.slice(session.buffer.indexOf(marker)+marker.length);
}
try{
 // Enrollment is deliberately batched and excluded from broadcast latency.
 for(const cls of classes){
  const view=await fetch(publisher+'/api/class/'+cls.class_id+'/items',{headers:{authorization:'Bearer '+cls.staff_token}});
  assert.equal(view.status,200);cls.item=(await view.json()).items.find(i=>i.item_key==='SC1');assert.ok(cls.item);
  for(let offset=0;offset<30;offset+=5){
   await Promise.all(Array.from({length:5},async(_,j)=>{
    const join=await fetch(subscriber+'/api/join',{method:'POST',headers:{'content-type':'application/json',origin:subscriber},body:JSON.stringify({code:cls.join_code,displayName:'Synthetic SSE '+(offset+j),unit:'CI',consent:true})});
    assert.equal(join.status,200);const cookie=join.headers.get('set-cookie')?.split(';')[0];assert.ok(cookie);
    sessions.push({cls,cookie,reader:null,buffer:'',decoder:new TextDecoder()});
   }));
  }
 }
 assert.equal(new Set(sessions.map(s=>s.cookie)).size,classes.length*30);
 timeout=setTimeout(()=>ac.abort(),45000);
 // Keep all streams open simultaneously. Connection setup is not timed as broadcast.
 for(let offset=0;offset<sessions.length;offset+=30){
  await Promise.all(sessions.slice(offset,offset+30).map(async session=>{
   const stream=await fetch(subscriber+'/api/class/'+session.cls.class_id+'/events',{headers:{cookie:session.cookie},signal:ac.signal});
   assert.equal(stream.status,200);assert.equal(stream.headers.get('x-trainlive-event-transport'),'postgres-notify');
   session.reader=stream.body.getReader();await readUntil(session,': connected');
  }));
 }
 // A single class event must not be received by any foreign class. Check the
 // other readers concurrently during a bounded quiet period; keep their pending
 // reads for the next phase rather than consuming events twice.
 const first=classes[0], foreign=sessions.filter(s=>s.cls!==first);
 let early=0,phase='isolation';
 const pending=new Map(foreign.map(s=>[s,readUntil(s,'event: invalidate\ndata: refresh').then(()=>{if(phase==='isolation')early++;return performance.now();})]));
 const action=async cls=>{
  const res=await fetch(publisher+'/api/class/'+cls.class_id+'/action',{method:'POST',headers:{authorization:'Bearer '+cls.staff_token,'content-type':'application/json',origin:publisher},body:JSON.stringify({itemId:cls.item.id,action:'open'})});
  assert.equal(res.status,200);
 };
 const firstStart=performance.now();
 const [firstTimes]=await Promise.all([Promise.all(sessions.filter(s=>s.cls===first).map(async s=>{await readUntil(s,'event: invalidate\ndata: refresh');return performance.now()-firstStart;})),action(first)]);
 await new Promise(resolve=>setTimeout(resolve,300));
 assert.equal(early,0,'foreign-class event leaked');
 phase='fanout';
 const starts=new Map();
 const receipt=Promise.all(foreign.map(async s=>{const at=await pending.get(s);return at-starts.get(s.cls);}));
 const actions=Promise.all(classes.slice(1).map(cls=>{starts.set(cls,performance.now());return action(cls);}));
 const [rest]=await Promise.all([receipt,actions]);
 const times=[...firstTimes,...rest].sort((a,b)=>a-b);assert.equal(times.length,sessions.length);
 assert.ok(times.every(n=>Number.isFinite(n)&&n>=0));
 const p95=Math.round(times[Math.ceil(times.length*.95)-1]),max=Math.round(times.at(-1));
 console.log('SSE_MULTICLASS_EVIDENCE '+JSON.stringify({classes:classes.length,subscribers:sessions.length,received:times.length,foreignEventsDuringIsolation:early,p95Ms:p95,maxMs:max,targetMs:1000,met:max<=1000}));
 if(process.env.TRAINLIVE_ENFORCE_SLA==='true')assert.ok(max<=1000,'broadcast SLA exceeded');
}finally{clearTimeout(timeout);ac.abort();await Promise.allSettled(sessions.map(s=>s.reader?.cancel()));}
