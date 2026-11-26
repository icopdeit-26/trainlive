import assert from 'node:assert/strict';
import {
  canAcceptParticipantResponse,
  canExposeCorrectAnswer,
  isValidTimerSeconds,
  nextActivityState,
  nextClassStatus
} from '../src/lib/live-state.ts';

// Valid activity state machine progression: idle -> open -> closed -> revealed -> archived
assert.equal(nextActivityState('idle', 'open'), 'open');
assert.equal(nextActivityState('open', 'close'), 'closed');
assert.equal(nextActivityState('closed', 'reveal'), 'revealed');
assert.equal(nextActivityState('revealed', 'archive'), 'archived');

// Forbidden transitions rejected fail-closed
assert.equal(nextActivityState('idle', 'reveal'), null);
assert.equal(nextActivityState('open', 'reveal'), null);
assert.equal(nextActivityState('closed', 'open'), null);
assert.equal(nextActivityState('revealed', 'open'), null);
assert.equal(nextActivityState('archived', 'open'), null);

// Answer secrecy: NEVER expose correct answer before official reveal
assert.equal(canExposeCorrectAnswer('idle'), false);
assert.equal(canExposeCorrectAnswer('open'), false);
assert.equal(canExposeCorrectAnswer('closed'), false);
assert.equal(canExposeCorrectAnswer('revealed'), true);
assert.equal(canExposeCorrectAnswer('archived'), true);

// Class lifecycle: scheduled -> live -> closed -> archived (no re-opening)
assert.equal(nextClassStatus('scheduled', 'start'), 'live');
assert.equal(nextClassStatus('live', 'close'), 'closed');
assert.equal(nextClassStatus('closed', 'archive'), 'archived');
assert.equal(nextClassStatus('closed', 'start'), null);
assert.equal(nextClassStatus('live', 'start'), null);

// Response acceptance boundaries
assert.equal(canAcceptParticipantResponse({ classStatus: 'live', itemState: 'open', deadlineMs: 2000, nowMs: 1500 }), true);
assert.equal(canAcceptParticipantResponse({ classStatus: 'live', itemState: 'open', deadlineMs: 2000, nowMs: 2001 }), false);
assert.equal(canAcceptParticipantResponse({ classStatus: 'closed', itemState: 'open', deadlineMs: null, nowMs: 1500 }), false);
assert.equal(canAcceptParticipantResponse({ classStatus: 'live', itemState: 'closed', deadlineMs: null, nowMs: 1500 }), false);

// Timer validation
assert.equal(isValidTimerSeconds(0), true);
assert.equal(isValidTimerSeconds(60), true);
assert.equal(isValidTimerSeconds(-1), false);
assert.equal(isValidTimerSeconds(86401), false);
assert.equal(isValidTimerSeconds(30.5), false);

console.log('PASS: live activity state machine, class lifecycle, answer secrecy, and timer boundaries');
