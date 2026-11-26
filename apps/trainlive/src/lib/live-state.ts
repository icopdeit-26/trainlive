// Deterministic Interactive Live Training state machine and secrecy guards (M11 / M12).

export type ActivityState = 'idle' | 'open' | 'closed' | 'revealed' | 'archived';
export type ActivityAction = 'open' | 'close' | 'reveal' | 'archive';
export type ClassStatus = 'scheduled' | 'live' | 'closed' | 'archived';
export type ClassLifecycleAction = 'start' | 'close' | 'archive';

const ALLOWED_ACTIVITY_TRANSITIONS: Record<ActivityState, Readonly<Record<ActivityAction, ActivityState | null>>> = {
  idle: { open: 'open', close: null, reveal: null, archive: 'archived' },
  open: { open: null, close: 'closed', reveal: null, archive: null },
  closed: { open: null, close: null, reveal: 'revealed', archive: 'archived' },
  revealed: { open: null, close: null, reveal: null, archive: 'archived' },
  archived: { open: null, close: null, reveal: null, archive: null }
};

const ALLOWED_CLASS_TRANSITIONS: Record<ClassStatus, Readonly<Record<ClassLifecycleAction, ClassStatus | null>>> = {
  scheduled: { start: 'live', close: null, archive: null },
  live: { start: null, close: 'closed', archive: null },
  closed: { start: null, close: null, archive: 'archived' },
  archived: { start: null, close: null, archive: null }
};

export function nextActivityState(current: ActivityState, action: ActivityAction): ActivityState | null {
  return ALLOWED_ACTIVITY_TRANSITIONS[current]?.[action] ?? null;
}

export function nextClassStatus(current: ClassStatus, action: ClassLifecycleAction): ClassStatus | null {
  return ALLOWED_CLASS_TRANSITIONS[current]?.[action] ?? null;
}

// Correct answers must NEVER be sent to participants before the activity is officially revealed.
export function canExposeCorrectAnswer(state: ActivityState): boolean {
  return state === 'revealed' || state === 'archived';
}

// Participants may submit responses only when the class is live, item is open, and deadline has not elapsed.
export function canAcceptParticipantResponse(params: {
  classStatus: ClassStatus;
  itemState: ActivityState;
  deadlineMs: number | null;
  nowMs: number;
}): boolean {
  if (params.classStatus !== 'live' || params.itemState !== 'open') return false;
  if (params.deadlineMs !== null && params.nowMs > params.deadlineMs) return false;
  return true;
}

export function isValidTimerSeconds(seconds: number): boolean {
  return Number.isInteger(seconds) && seconds >= 0 && seconds <= 86400;
}
