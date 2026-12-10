import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import pg from 'pg';
// Only disposable CI PostgreSQL; never provision a real class from this test.
assert.equal(process.env.CI,'true');
assert.equal(process.env.DATABASE_URL_ADMIN,'postgresql://trainlive_owner:trainlive_ci_only@localhost:5432/trainlive');
const seed=fileURLToPath(new URL('./seed-rbap.mjs',import.meta.url));
const run=(...args)=>execFileSync(process.execPath,[seed,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
const date=new Date(Date.now()+86400000).toISOString().slice(0,10);
run('--publish');run('--publish');
const a=JSON.parse(run('--create-class',date,'RBAP-CI-A','30'));
const b=JSON.parse(run('--create-class',date,'RBAP-CI-B','30'));
assert.notEqual(a.class_id,b.class_id);assert.notEqual(a.join_code,b.join_code);
assert.equal(a.timezone,'Asia/Jakarta');
assert.equal(Date.parse(a.end)-Date.parse(a.start),56.5*3600000);
assert.throws(()=>run('--create-class',date,'RBAP-CI-A','30'));
const db=new pg.Client({connectionString:process.env.DATABASE_URL_ADMIN});
await db.connect();
try{
 await db.query('BEGIN');
 const rows=(await db.query("SELECT c.id,c.timezone,c.status,p.code,o.slug,(SELECT count(*)::int FROM trainlive.class_item i WHERE i.class_id=c.id) items,(SELECT count(*)::int FROM trainlive.class_worksheet w WHERE w.class_id=c.id) worksheets FROM trainlive.class_session c JOIN trainlive.program p ON p.id=c.program_id JOIN trainlive.organization o ON o.id=p.organization_id WHERE c.id=ANY($1::uuid[])",[[a.class_id,b.class_id]])).rows;
 assert.equal(rows.length,2);
 for(const row of rows){assert.equal(row.code,'RBAP-ERM-RED-BNT');assert.equal(row.slug,'bnt-rbap-training-sandbox');assert.equal(row.items,15);assert.equal(row.worksheets,4);assert.equal(row.status,'scheduled');}
 const staff=(await db.query("INSERT INTO trainlive.staff_user(email,display_name) VALUES('rbap-ci@example.invalid','RBAP CI observer') RETURNING id")).rows[0].id;
 await db.query("INSERT INTO trainlive.class_staff(class_id,user_id,role) VALUES($1,$2,'observer')",[a.class_id,staff]);
 const learner=(await db.query("INSERT INTO trainlive.participant(class_id,display_name,unit,consent_at) VALUES($1,'RBAP synthetic learner','CI',now()) RETURNING id",[a.class_id])).rows[0].id;
 await db.query("UPDATE trainlive.class_item SET state='closed' WHERE class_id=$1 AND item_key IN ('PRE','POST')",[a.class_id]);
 // 9/20 pre, 16/20 post, valid answer letters only.
 const tests=(await db.query("SELECT id,item_key,payload FROM trainlive.class_item WHERE class_id=$1 AND item_key IN ('PRE','POST')",[a.class_id])).rows;
 for(const t of tests){
  assert.equal(t.payload.questions.length,20);
  const correctCount=t.item_key==='PRE'?9:16;
  const answers=t.payload.questions.map((q,i)=>i<correctCount?q.correct:['A','B','C','D'].find(x=>x!==q.correct));
  await db.query("INSERT INTO trainlive.response(class_id,class_item_id,participant_id,answer_json) VALUES($1,$2,$3,$4)",[a.class_id,t.id,learner,JSON.stringify({answers})]);
 }
 await db.query('SET LOCAL ROLE trainlive_app');
 await db.query("SELECT set_config('trainlive.class_id',$1,true),set_config('trainlive.staff_id',$2,true),set_config('trainlive.participant_id','',true)",[a.class_id,staff]);
 const result=(await db.query('SELECT trainlive.assessment_overview($1,75) result',[a.class_id])).rows[0].result;
 assert.equal(Number(result.preMean),45);assert.equal(Number(result.postMean),80);assert.equal(Number(result.pairedGain),35);assert.equal(Number(result.passed),1);
 const foreign=(await db.query('SELECT count(*)::int n FROM trainlive.class_item WHERE class_id=$1',[b.class_id])).rows[0].n;
 assert.equal(foreign,0);
 await db.query('ROLLBACK');
 console.info('PASS: isolated RBAP publish/re-publish, 2 class snapshots, duplicate batch denied, 20-question scoring 45/80, cross-class isolation');
}catch(e){await db.query('ROLLBACK');throw e;}finally{await db.end();}
