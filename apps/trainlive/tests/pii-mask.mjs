import assert from 'node:assert/strict';
import { maskEmail, maskPersonName } from '../src/lib/pii-mask.ts';

assert.equal(maskPersonName('Andi Setiawan'), 'A*** S****');
assert.equal(maskPersonName('Éléonore'), 'É****');
assert.equal(maskPersonName('Al'), 'A*');
assert.equal(maskPersonName('A'), '*');
assert.equal(maskPersonName(''), '');
assert.equal(maskPersonName(null), '');

assert.equal(maskEmail('andi.setiawan@bank.co.id'), 'an***@bank.co.id');
assert.equal(maskEmail('a@bank.co.id'), 'a***@bank.co.id');
assert.equal(maskEmail('ab@bank.co.id'), 'a***@bank.co.id');
assert.equal(maskEmail('not-an-email'), '***');
assert.equal(maskEmail(''), '');
assert.equal(maskEmail(undefined), '');

console.log('PASS: deterministic UU PDP personal data masking for names and emails');
