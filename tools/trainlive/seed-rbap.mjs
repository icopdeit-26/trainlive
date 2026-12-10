import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';

const content=JSON.parse(fs.readFileSync(new URL('../../seed/rbap-erm-red-bnt.v1.json',import.meta.url),'utf8'));
const code='RBAP-ERM-RED-BNT', slug='bnt-rbap-training-sandbox';
assert.equal(content.program.code,code);
assert.equal(content.release.version_no,1);
assert.equal(content.modules.length,9);
assert.equal(content.items.length,15);
assert.equal(content.worksheets.length,4);
assert.equal(new Set(content.items.map(x=>x.key)).size,content.items.length);
assert.equal(new Set(content.worksheets.map(x=>x.key)).size,content.worksheets.length);
for(const key of ['PRE','POST']){
 const item=content.items.find(x=>x.key===key);
 assert.equal(item.type,'test'); assert.equal(item.timer_sec,900); assert.equal(item.questions.length,20);
 for(const q of item.questions){assert.ok(q.q);assert.equal(q.options.length,4);assert.ok(q.options.every(Boolean));assert.match(q.correct,/^[A-D]$/);}
}
for(const w of content.worksheets)assert.ok(w.fields.length&&w.fields.every(f=>f.required&&f.type==='textarea'));
const [command,date,batch,capacityRaw='30']=process.argv.slice(2);
if(command==='--validate'){console.info('PASS: RBAP content, 40 test questions, 15 activities, 4 worksheets');process.exit(0);}
if(!['--publish','--create-class'].includes(command))throw Error('Usage: node seed-rbap.mjs --validate | --publish | --create-class YYYY-MM-DD BATCH [capacity]');
if(!process.env.DATABASE_URL_ADMIN)throw Error('Operator DATABASE_URL_ADMIN required; never expose in client.');
let start,end,capacity;
if(command==='--create-class'){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!batch||batch.length>60)throw Error('Explicit date and batch required');
 start=new Date(date+'T08:00:00+07:00');
 if(!Number.isFinite(start.getTime())||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(start)!==date)throw Error('Invalid date');
 end=new Date(start.getTime()+2*86400000+8.5*3600000);
 capacity=Number(capacityRaw);
 if(!Number.isInteger(capacity)||capacity<1||capacity>40)throw Error('Pilot capacity must be 1..40');
}
const { createPgClient } = await import('./pg-client.mjs');
const db = await createPgClient('DATABASE_URL_ADMIN', 'trainlive-seed-rbap');
await db.connect();
try{
 await db.query('BEGIN');
 // Serialize provisioning and prevent accidental cross-tenant reuse.
 await db.query("SELECT pg_advisory_xact_lock(hashtext($1))",[code]);
 if(command==='--publish'){
  await db.query("INSERT INTO trainlive.organization(name,slug,branding_json) VALUES($1,$2,$3) ON CONFLICT(slug) DO NOTHING",[content.program.organization,slug,JSON.stringify({navy:'#0C1E33',gold:'#B0801F',teal:'#0D6E6D',background:'#FAF8F4'})]);
 }
 const org=(await db.query('SELECT id,name FROM trainlive.organization WHERE slug=$1',[slug])).rows[0];
 if(!org||org.name!==content.program.organization)throw Error('Sandbox organization missing or mismatched');
 if(command==='--publish'){
  await db.query("INSERT INTO trainlive.program(organization_id,code,title) VALUES($1,$2,$3) ON CONFLICT(code) DO NOTHING",[org.id,code,content.program.title]);
 }
 const p=(await db.query('SELECT id,organization_id,title FROM trainlive.program WHERE code=$1',[code])).rows[0];
 if(!p||p.organization_id!==org.id||p.title!==content.program.title)throw Error('Program ownership/title mismatch');
 const canonical=JSON.stringify(content);
 let v=(await db.query('SELECT id,status,source_yaml FROM trainlive.content_version WHERE program_id=$1 AND version_no=1 FOR UPDATE',[p.id])).rows[0];
 if(command==='--publish'){
  if(v){
   if(v.status!=='published'||v.source_yaml!==canonical)throw Error('Version 1 exists with different content or state; do not overwrite');
  }else{
   v=(await db.query("INSERT INTO trainlive.content_version(program_id,version_no,status,source_yaml) VALUES($1,1,'draft',$2) RETURNING id",[p.id,canonical])).rows[0];
   for(const [i,item] of content.items.entries())await db.query('INSERT INTO trainlive.content_item(content_version_id,item_key,type,module_no,slide_ref,order_no,payload) VALUES($1,$2,$3,$4,$5,$6,$7)',[v.id,item.key,item.type,item.module,item.slide??null,i+1,JSON.stringify(item)]);
   for(const w of content.worksheets)await db.query('INSERT INTO trainlive.worksheet_template(content_version_id,ws_key,title,module_no,slide_ref,payload) VALUES($1,$2,$3,$4,$5,$6)',[v.id,w.key,w.title,w.module,w.slide??null,JSON.stringify(w)]);
   await db.query("UPDATE trainlive.content_version SET status='published',published_at=now() WHERE id=$1",[v.id]);
  }
  const counts=(await db.query('SELECT (SELECT count(*)::int FROM trainlive.content_item WHERE content_version_id=$1) items,(SELECT count(*)::int FROM trainlive.worksheet_template WHERE content_version_id=$1) worksheets',[v.id])).rows[0];
  assert.equal(counts.items,15);assert.equal(counts.worksheets,4);
  await db.query('COMMIT');console.info('Published/verified RBAP version 1',v.id,counts); 
 }else{
  if(!v||v.status!=='published'||v.source_yaml!==canonical)throw Error('Publish exact RBAP v1 first');
  if((await db.query('SELECT id FROM trainlive.class_session WHERE program_id=$1 AND batch_no=$2',[p.id,batch])).rowCount)throw Error('Batch exists; refuse duplicate provisioning');
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let row;
  for(let i=0;i<8;i++){
   await db.query('SAVEPOINT rbap_code');
   try{
    const join=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');
    row=(await db.query("INSERT INTO trainlive.class_session(program_id,content_version_id,name,batch_no,start_at,end_at,timezone,join_code,join_open_from,join_open_until,capacity,training_title,client_name,training_subtitle,theme_preset) VALUES($1,$2,$3,$4,$5,$6,'Asia/Jakarta',$7,$8,$9,$10,$11,$12,$13,'teal') RETURNING id,join_code",[p.id,v.id,'RBAP–ERM–RED '+batch,batch,start,end,join,new Date(start.getTime()-86400000),end,capacity,content.program.title,content.program.organization,'Integrated banking risk-to-audit simulation'])).rows[0];
    await db.query('RELEASE SAVEPOINT rbap_code');break;
   }catch(e){await db.query('ROLLBACK TO SAVEPOINT rbap_code');await db.query('RELEASE SAVEPOINT rbap_code');if(e.code!=='23505')throw e;}
  }
  if(!row)throw Error('Unable to allocate unique join code');
  const counts=(await db.query('SELECT (SELECT count(*)::int FROM trainlive.class_item WHERE class_id=$1) items,(SELECT count(*)::int FROM trainlive.class_worksheet WHERE class_id=$1) worksheets,(SELECT count(*)::int FROM trainlive.participant WHERE class_id=$1) participants',[row.id])).rows[0];
  assert.equal(counts.items,15);assert.equal(counts.worksheets,4);assert.equal(counts.participants,0);
  await db.query('COMMIT');
  console.info(JSON.stringify({class_id:row.id,join_code:row.join_code,batch,timezone:'Asia/Jakarta',start:start.toISOString(),end:end.toISOString(),capacity,status:'scheduled',note:'Assign authorized facilitator and verify release gates before opening. Keep join code private until join window.'},null,2));
 }
}catch(e){await db.query('ROLLBACK');throw e;}finally{await db.end();}
