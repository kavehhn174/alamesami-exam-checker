const STATE_KEY = 'state:exams';
const STOPPED_KEY = 'checker:stopped';
const LOCK_KEY = 'checker:lock';
const LOCK_TTL_SECONDS = 600;

async function readState(env) {
  const raw = await env.STATE.get(STATE_KEY);
  if (!raw) return { exams: {} };
  return JSON.parse(raw);
}

async function writeState(env, state) {
  await env.STATE.put(STATE_KEY, JSON.stringify(state));
}

export async function getExamState(env, examId) {
  const state = await readState(env);
  return state.exams[examId] ?? { status: 'unknown', booked: false, lastCheckedAt: null };
}

export async function updateExamState(env, examId, patch) {
  const state = await readState(env);
  const previous = state.exams[examId] ?? { status: 'unknown', booked: false, lastCheckedAt: null };
  state.exams[examId] = {
    ...previous,
    ...patch,
    lastCheckedAt: new Date().toISOString(),
  };
  await writeState(env, state);
  return state.exams[examId];
}

export async function shouldNotifyBooking(env, examId, result) {
  if (!result.booked) return false;
  const previous = await getExamState(env, examId);
  return previous.status !== 'booked';
}

export async function isCheckerStopped(env) {
  return (await env.STATE.get(STOPPED_KEY)) === 'true';
}

export async function stopChecker(env) {
  await env.STATE.put(STOPPED_KEY, 'true');
}

export async function tryAcquireCheckLock(env) {
  const existing = await env.STATE.get(LOCK_KEY);
  if (existing) return false;
  await env.STATE.put(LOCK_KEY, Date.now().toString(), { expirationTtl: LOCK_TTL_SECONDS });
  return true;
}

export async function releaseCheckLock(env) {
  await env.STATE.delete(LOCK_KEY);
}
