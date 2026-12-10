import assert from 'node:assert/strict';
import {subscribeClass,invalidateClass} from '../src/lib/live-events.ts';
let a=0,b=0;const ua=subscribeClass('a',()=>a++),ub=subscribeClass('b',()=>b++);
assert.ok(ua&&ub);invalidateClass('a');assert.equal(a,1);assert.equal(b,0);
ua();invalidateClass('a');assert.equal(a,1);ub();
const bad=subscribeClass('a',()=>{throw Error('synthetic')});const good=subscribeClass('a',()=>a++);
invalidateClass('a');assert.equal(a,2);bad();good();
console.log('PASS: class invalidation isolation, unsubscribe and listener failure isolation');
