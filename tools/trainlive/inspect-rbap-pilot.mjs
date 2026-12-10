// Read-only trusted operator check. Never emits join code, participant PII or DB credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { createPgClient } from './pg-client.mjs';
const [classId,emailRaw]=process.argv.slice(2);
assert.match(classId||'',/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
if(emailRaw&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw))throw Error('Invalid facilitator email');
if(!process.env.DATABASE_URL_ADMIN)throw Error('Trusted maintenance database connection required');
const seed=JSON.parse(readFileSync(new URL('../../seed/rbap-erm-red-bnt.v1.json',import.meta.url),'utf8'));
const db=await createPgClient('DATABASE_URL_ADMIN','trainlive-inspect-rbap');
await db.connect();
try{
 await db.query('BEGIN READ ONLY');
 const row=(await db.query(`
 SELECT c.id,c.status,c.timezone,c.capacity,c.start_at,c.end_at,c.join_open_from,c.join_open_until,c.client_name,c.training_title,
 p.code,o.slug,v.status version_status,v.source_yaml,
 (SELECT count(*)::int FROM trainlive.class_item i WHERE i.class_id=c.id) items,
 (SELECT count(*)::int FROM trainlive.class_worksheet w WHERE w.class_id=c.id) worksheets,
 (SELECT count(*)::int FROM trainlive.participant x WHERE x.class_id=c.id) participants,
 EXISTS(SELECT 1 FROM trainlive.class_staff s JOIN trainlive.staff_user u ON u.id=s.user_id
 WHERE s.class_id=c.id AND s.role='facilitator' AND lower(u.email)=lower($2)) facilitator_assigned
 FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id
 JOIN trainlive.organization o ON o.id=p.organization_id
 JOIN trainlive.content_version v ON v.id=c.content_version_id AND v.program_id=p.id
 WHERE c.id=$1`,[classId,emailRaw||''])).rows[0];
 if(!row)throw Error('Pilot class not found');
 const items=(await db.query('SELECT item_key,type,payload FROM trainlive.class_item WHERE class_id=$1 ORDER BY order_no',[classId])).rows;
 const worksheets=(await db.query('SELECT ws_key FROM trainlive.class_worksheet WHERE class_id=$1 ORDER BY ws_key',[classId])).rows;
 const exact=JSON.stringify(seed)===row.source_yaml&&row.version_status==='published';
 const expectedItems=seed.items.map(i=>i.key);
 const actualItems=items.map(i=>i.item_key);
 const expectedWs=seed.worksheets.map(w=>w.key).sort();
 const checks={
  program:row.code===seed.program.code&&row.slug==='bnt-rbap-training-sandbox',
  publishedVersion:exact,
  branding:row.client_name===seed.program.organization&&row.training_title===seed.program.title,
  scheduled:row.status==='scheduled',
  emptyClass:row.participants===0,
  timezone:row.timezone==='Asia/Jakarta',
  threeDayDuration:new Date(row.end_at)-new Date(row.start_at)===56.5*3600000,
  capacity:Number.isInteger(row.capacity)&&row.capacity>=1&&row.capacity<=40,
  activities:row.items===15&&JSON.stringify(actualItems)===JSON.stringify(expectedItems),
  assessments:['PRE','POST'].every(k=>items.some(i=>i.item_key===k&&i.type==='test'&&i.payload.questions?.length===20)),
  worksheets:row.worksheets===4&&JSON.stringify(worksheets.map(w=>w.ws_key))===JSON.stringify(expectedWs),
  registrationWindow:new Date(row.join_open_from)<new Date(row.start_at)&&new Date(row.join_open_until).getTime()===new Date(row.end_at).getTime(),
  facilitatorAssigned:Boolean(emailRaw&&row.facilitator_assigned)
 };
 await db.query('COMMIT');
 const ready=Object.values(checks).every(Boolean);
 console.log(JSON.stringify({classId:row.id,scope:'read-only scheduled pilot structure; not live acceptance',status:ready?'PASS':'NO-GO',checks,capacity:row.capacity,start:row.start_at,end:row.end_at},null,2));
 if(!ready)process.exitCode=1;
}catch(e){await db.query('ROLLBACK');throw e;}finally{await db.end();}
