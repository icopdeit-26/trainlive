// Exact HTTP assertions for selected master UAT IDs. Disposable CI fixtures only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const [base,a,b,code,cookieFile]=process.argv.slice(2);
assert.equal(process.env.CI,'true');
assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.notEqual(a,b);
const cookie=readFileSync(cookieFile,'utf8').split(/\r?\n/).filter(x=>x.startsWith('#HttpOnly_')||(!x.startsWith('#')&&x.trim())).map(x=>x.split('\t')).find(x=>x[5]==='tl_'+a.replace(/-/g,'').toLowerCase());
assert.ok(cookie,'class-scoped cookie must exist');
const headers={cookie:cookie[5]+'='+cookie[6],origin:base,'sec-fetch-site':'same-origin','content-type':'application/json'};
const request=(path,method='GET',body)=>fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
const evidence=[];
function pass(id,actual){evidence.push({id,status:'PASS',actual,scope:'synthetic CI HTTP',sha:process.env.GITHUB_SHA||'unknown',run:process.env.GITHUB_RUN_ID||'unknown'});}
const noConsent=await request('/api/join','POST',{code,displayName:'Synthetic Consent Test',unit:'CI',email:'',consent:false});
assert.equal(noConsent.status,400);pass('UAT-AUTH-018','HTTP 400 on consent=false');
const own=await request('/api/class/'+a+'/items');assert.equal(own.status,200);
const other=await request('/api/class/'+b+'/items');assert.equal(other.status,403);pass('UAT-TENANT-001','own HTTP 200; foreign HTTP 403');
const board=await request('/api/class/'+b+'/leaderboard');assert.equal(board.status,403);const boardBody=await board.json();assert.deepEqual(Object.keys(boardBody),['error']);pass('UAT-TENANT-003','HTTP 403; error-only body');
for(const [path,id] of [['chat','UAT-TENANT-004'],['worksheets','UAT-TENANT-005']]){
 for(const method of ['GET','POST']){const res=await request('/api/class/'+b+'/'+path,method,method==='POST'?{}:undefined);assert.equal(res.status,403,path+' '+method);}
 pass(id,'GET and POST both HTTP 403');
}
for(const row of evidence)console.log('UAT_EXACT '+JSON.stringify(row));
