// Bounded, process-local telemetry. No identifiers, SQL text, URLs or errors.
type Bucket={minute:number;count:number;failed:number;sumMs:number;maxMs:number;histogram:number[]};
type State={startedAt:number;buckets:Bucket[]};
const g=globalThis as unknown as {trainliveOpsTelemetry?:State};
const state=g.trainliveOpsTelemetry??(g.trainliveOpsTelemetry={startedAt:Date.now(),buckets:[]});
const limits=[10,25,50,100,250,500,1000,2500,5000,10000];
export function recordTransaction(durationMs:number,failed:boolean,now=Date.now()){
 if(!Number.isFinite(durationMs)||durationMs<0||!Number.isFinite(now))return;
 const minute=Math.floor(now/60000);
 state.buckets=state.buckets.filter(b=>b.minute>minute-60&&b.minute<=minute);
 let b=state.buckets.find(b=>b.minute===minute);
 if(!b){b={minute,count:0,failed:0,sumMs:0,maxMs:0,histogram:Array(limits.length+1).fill(0)};state.buckets.push(b)}
 b.count++;b.failed+=Number(failed);b.sumMs+=durationMs;b.maxMs=Math.max(b.maxMs,durationMs);
 const index=limits.findIndex(x=>durationMs<=x);b.histogram[index<0?limits.length:index]++;
}
export function transactionTelemetry(now=Date.now()){
 const minute=Math.floor(now/60000),buckets=state.buckets.filter(b=>b.minute>minute-60&&b.minute<=minute);
 const count=buckets.reduce((n,b)=>n+b.count,0),failed=buckets.reduce((n,b)=>n+b.failed,0),sum=buckets.reduce((n,b)=>n+b.sumMs,0);
 const histogram=limits.concat(Infinity).map((_,i)=>buckets.reduce((n,b)=>n+b.histogram[i],0));
 let cumulative=0,p95UpperMs:number|null=null;
 if(count){for(let i=0;i<histogram.length;i++){cumulative+=histogram[i];if(cumulative>=Math.ceil(count*.95)){p95UpperMs=limits[i]??null;break}}}
 return {scope:'process' as const,windowMinutes:60,startedAt:new Date(state.startedAt).toISOString(),transactions:count,failed,averageMs:count?Math.round(sum/count):null,p95UpperMs,maxMs:count?Math.round(Math.max(...buckets.map(b=>b.maxMs))):null,overflow:histogram[limits.length]};
}

 // Separate bounded pool-acquisition histogram. No queries, credentials or tenant identifiers.
 type PoolBucket={minute:number;count:number;failed:number;sumMs:number;histogram:number[]};
 const poolGlobal=globalThis as unknown as {trainlivePoolTelemetry?:PoolBucket[]};
 const poolBuckets=poolGlobal.trainlivePoolTelemetry??(poolGlobal.trainlivePoolTelemetry=[]);
 export function recordPoolWait(ms:number,failed:boolean,now=Date.now()){
  if(!Number.isFinite(ms)||ms<0||!Number.isFinite(now))return;
  const minute=Math.floor(now/60000);
  for(let i=poolBuckets.length-1;i>=0;i--)if(poolBuckets[i].minute<=minute-60||poolBuckets[i].minute>minute)poolBuckets.splice(i,1);
  let b=poolBuckets.find(x=>x.minute===minute);
  if(!b){b={minute,count:0,failed:0,sumMs:0,histogram:Array(limits.length+1).fill(0)};poolBuckets.push(b)}
  b.count++;b.failed+=Number(failed);b.sumMs+=ms;
  const i=limits.findIndex(x=>ms<=x);b.histogram[i<0?limits.length:i]++;
 }
 export function poolWaitTelemetry(now=Date.now()){
  const minute=Math.floor(now/60000),bs=poolBuckets.filter(b=>b.minute>minute-60&&b.minute<=minute);
  const count=bs.reduce((n,b)=>n+b.count,0),failed=bs.reduce((n,b)=>n+b.failed,0);
  let cumulative=0,p95UpperMs:number|null=null;
  for(let i=0;count&&i<=limits.length;i++){cumulative+=bs.reduce((n,b)=>n+b.histogram[i],0);if(cumulative>=Math.ceil(count*.95)){p95UpperMs=limits[i]??null;break}}
  return {scope:'process' as const,windowMinutes:60,count,failed,averageMs:count?Math.round(bs.reduce((n,b)=>n+b.sumMs,0)/count):null,p95UpperMs};
 }
