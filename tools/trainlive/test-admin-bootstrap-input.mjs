// Input validation only; all test invocations must fail before DB access.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('./setup-admin-2fa.mjs',import.meta.url));
const uuid='00000000-0000-4000-8000-000000000001';
const email='synthetic@example.invalid';
const env={...process.env,DATABASE_URL_ADMIN:'postgresql://invalid:invalid@127.0.0.1:1/invalid'};
for(const [args,input,expected] of [
 [[uuid,email,'synthetic-argv-secret'], '', /never pass a password/],
 [[uuid,email,'--password-stdin'],'too-short\n',/exactly one password/],
 [[uuid,email,'--password-stdin'],'first-password\nsecond-password\n',/exactly one password/],
 [[uuid,email,'--password-stdin'],'x'.repeat(1027),/input too long/],
 [['bad-uuid',email,'--reset-2fa'],'',/Invalid class UUID/],
 [[uuid,'invalid','--reset-2fa'],'',/Invalid administrator email/],
 [[uuid,email,'--password-stdin','extra'],'',/never pass a password/]
]){
 const result=spawnSync(process.execPath,[script,...args],{input,encoding:'utf8',env,timeout:5000});
 assert.equal(result.status,1);
 assert.match(result.stderr,expected);
 assert.doesNotMatch(result.stderr,/ECONNREFUSED|synthetic-argv-secret|first-password|second-password/);
}
console.log('PASS: admin bootstrap rejects argv passwords, invalid/multiline input and malformed identity before DB connection');
