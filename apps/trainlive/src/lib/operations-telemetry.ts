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
