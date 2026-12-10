import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../docs/testing/'+p,import.meta.url),'utf8');
const ids=s=>s.split('\n').filter(l=>/^\| UAT-/.test(l)).map(l=>l.split('|')[1].trim());
const matrix=read('MASTER-UAT-MATRIX.md'),ledger=read('UAT-CI-EVIDENCE-470.md');
const a=ids(matrix),b=ids(ledger);
assert.equal(a.length,470);assert.equal(new Set(a).size,470);
assert.equal(b.length,470);assert.equal(new Set(b).size,470);
assert.deepEqual([...a].sort(),[...b].sort());
for(const l of ledger.split('\n').filter(l=>/^\| UAT-/.test(l))){
 const cols=l.split('|').map(x=>x.trim());
 assert.ok(['CI_MATCH','RELATED_ONLY','STAGING_REQUIRED'].includes(cols[3]),cols[1]);
 assert.ok(cols[4],cols[1]+' missing evidence description');
}
console.log('PASS: 470 unique UAT IDs reconciled; evidence classification is not staging acceptance');
