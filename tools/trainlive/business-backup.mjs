#!/usr/bin/env node
// Trusted operator only. Matching PostgreSQL 16 or 18 client + age + rclone installed locally.
// Native backup streams pg_dump directly into age, never writes plaintext.
// Requires a preconfigured approved offsite remote and explicit CA bundle.
// No password, connection URI, backup data or child stderr is printed.
import fs from 'node:fs';
import {resolve,join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {pipeline} from 'node:stream/promises';

export function backupConfig(env=process.env) {
  const major=env.TRAINLIVE_BACKUP_PG_MAJOR??'16';
  if(!['16','18'].includes(major))throw Error('Select PostgreSQL 16 or 18 backup major');
  let url;
  try {url=new URL(env.DATABASE_URL_ADMIN||'');} catch {throw Error('Valid private DATABASE_URL_ADMIN required');}
  if (!['postgres:','postgresql:'].includes(url.protocol) ||
      !url.hostname.endsWith('.neon.tech') || url.hostname.includes('-pooler.') ||
      !url.username || !url.password || !url.pathname.slice(1))
    throw Error('Direct Neon owner connection with database and credentials required');
  if (env.TRAINLIVE_DB_SSL && env.TRAINLIVE_DB_SSL!=='verify-full') throw Error('TLS verify-full required');
  const ca=env.TRAINLIVE_BACKUP_CA_FILE;
  if (!ca || !fs.statSync(ca).isFile()) throw Error('Readable trusted CA bundle file required');
  const recipient=env.TRAINLIVE_BACKUP_AGE_RECIPIENT||'';
  // age 1.4 defaults to native hybrid ML-KEM-768 + X25519 recipients.
  // Restrict to single native public recipients; age itself verifies the
  // checksum and key encoding when encrypting, before any upload.
  const classicRecipient = /^age1[a-z0-9]{58}$/.test(recipient);
  const postQuantumRecipient = /^age1pq1[023456789acdefghjklmnpqrstuvwxyz]{100,4096}$/.test(recipient);
  if (!classicRecipient && !postQuantumRecipient) throw Error('Valid native age public recipient required');
  const remote=env.TRAINLIVE_BACKUP_OFFSITE_TARGET||'';
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*:[a-zA-Z0-9_./-]+$/.test(remote) || /^[a-zA-Z]:\//.test(remote) ||
      remote.includes('..') || remote.endsWith(':'))
    throw Error('Approved rclone offsite remote:path required (not local disk)');
  if (!env.TRAINLIVE_BACKUP_DIR) throw Error('Private backup directory required');
  const dir=resolve(env.TRAINLIVE_BACKUP_DIR);
  // Remove inherited libpq overrides and app DB credentials from subprocesses.
  const safeEnv=Object.fromEntries(Object.entries(env).filter(([k])=>!/^PG|^DATABASE_URL|^TRAINLIVE_JWT_SECRET/i.test(k)));
  const pgEnv={...safeEnv,PGHOST:url.hostname,PGPORT:url.port||'5432',PGDATABASE:decodeURIComponent(url.pathname.slice(1)),
    PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGSSLMODE:'verify-full',
    PGSSLROOTCERT:resolve(ca),PGCONNECT_TIMEOUT:'15'};
  return {major,dir,recipient,remote:remote.replace(/\/$/,''),safeEnv,pgEnv};
}
function child(bin,args,env,stdio=['ignore','ignore','ignore']){
  const p=spawn(bin,args,{env,stdio,windowsHide:true,shell:false});
  const done=new Promise((yes,no)=>{
    p.once('error',()=>no(Error(bin+' could not start')));
    p.once('close',code=>code===0?yes():no(Error(bin+' failed (exit '+code+')')));
  });
  return {p,done};
}
async function run(bin,args,env){await child(bin,args,env).done;}
async function digest(path){
  const hash=createHash('sha256');
  for await(const chunk of fs.createReadStream(path))hash.update(chunk);
  return hash.digest('hex');
}
export async function backup(env=process.env){
  const c=backupConfig(env);
  fs.mkdirSync(c.dir,{recursive:true,mode:0o700});
  if(fs.lstatSync(c.dir).isSymbolicLink())throw Error('Unsafe backup directory');
  const name='trainlive-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(4).toString('hex')+'.dump.age';
  const work=fs.mkdtempSync(join(c.dir,'.trainlive-backup-'));
  const encrypted=join(work,name),checksum=encrypted+'.sha256',download=join(work,'verify.age');
  const dest=join(c.dir,name);
  let dump,enc;
  try{
    // Match the actual approved database major and the isolated restore image.
    const version=child('pg_dump',['--version'],c.safeEnv,['ignore','pipe','ignore']);
    let output='';version.p.stdout.on('data',x=>{output+=x.toString();});
    await version.done;
    if(!output.includes('pg_dump (PostgreSQL) '+c.major+'.'))throw Error('Install PostgreSQL '+c.major+' pg_dump');
    const probe=child('psql',['--no-password','-X','-At','-v','ON_ERROR_STOP=1','-c','SHOW server_version_num'],c.pgEnv,['ignore','pipe','ignore']);
    let server='';probe.p.stdout.on('data',x=>{server+=x.toString();});
    await probe.done;
    if(!/^\d{6}$/.test(server.trim())||Math.floor(Number(server.trim())/10000)!==Number(c.major))
      throw Error('Backup server major does not match approved client major');
    dump=child('pg_dump',['--format=custom','--no-password'],c.pgEnv,['ignore','pipe','ignore']);
    enc=child('age',['--encrypt','-r',c.recipient,'-o',encrypted],c.safeEnv,['pipe','ignore','ignore']);
    await Promise.all([pipeline(dump.p.stdout,enc.p.stdin),dump.done,enc.done]);
    if(fs.statSync(encrypted).size<64)throw Error('Encrypted archive incomplete');
    const sha=await digest(encrypted);
    fs.writeFileSync(checksum,sha+'  '+name+'\n',{mode:0o600,flag:'wx'});
    await run('rclone',['copyto',encrypted,c.remote+'/'+name],c.safeEnv);
    await run('rclone',['copyto',checksum,c.remote+'/'+name+'.sha256'],c.safeEnv);
    await run('rclone',['copyto',c.remote+'/'+name,download],c.safeEnv);
    await run('rclone',['copyto',c.remote+'/'+name+'.sha256',download+'.sha256'],c.safeEnv);
    if(await digest(download)!==sha ||
       fs.readFileSync(download+'.sha256','utf8')!==sha+'  '+name+'\n')
      throw Error('Offsite archive or checksum manifest mismatch');
    fs.renameSync(encrypted,dest);fs.renameSync(checksum,dest+'.sha256');
    return {status:'encrypted_offsite_verified',archive:basename(dest),sha256:sha,restoreVerified:false,postgresMajor:Number(c.major)};
  }finally{
    if(dump?.p.exitCode===null)dump.p.kill();
    if(enc?.p.exitCode===null)enc.p.kill();
    // Only our unique temporary directory is removed; no retention deletion.
    fs.rmSync(work,{recursive:true,force:true});
  }
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(fileURLToPath(import.meta.url))){
  try{
    if(process.argv.slice(2).join(' ')!=='--approved-offsite-backup')throw Error('Explicit --approved-offsite-backup required');
    console.info(JSON.stringify(await backup(),null,2));
    console.info('Encrypted offsite transfer verified; isolated restore drill remains mandatory.');
  }catch(e){console.error('NO-GO: backup failed; verify operator configuration and tools. '+(e.message?.startsWith('Install PostgreSQL')?e.message:''));process.exitCode=1;}
}
