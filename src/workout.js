import {
  getProgramInfo,
  targetSets,
  defaultCoreIds,
  getExercise,
} from './schedule.js';
import { makeId } from './ids.js';

const REST_MS = 60_000;

export class SafetyBlockedError extends Error {}

export function hasSevereBp(state, date) {
  return (state.bpLogs ?? []).some((log) =>
    log.date === date && (log.systolic >= 160 || log.diastolic >= 100));
}

export function safetyBlocked(safety, state, date) {
  if (!safety) return true;
  return safety.bpHigh === 'yes'
    || safety.symptoms === 'yes'
    || safety.doctorPause === 'yes'
    || hasSevereBp(state, date);
}

function isExerciseDone(exercise) {
  return exercise.sets.length >= exercise.targetSets
    && exercise.sets.slice(0, exercise.targetSets).every((set) => set.completed);
}

export function isStrengthDone(session) {
  return session.type === 'strength' && session.exercises.length > 0
    && session.exercises.every(isExerciseDone);
}

export function isCoreDone(session) {
  const chosen = session.coreExercises.filter((exercise) => exercise.selected);
  return chosen.length > 0 && chosen.every(isExerciseDone);
}

export function hasStrengthWorkOn(state, date) {
  return state.sessions.some((session) => session.date === date && isStrengthDone(session));
}

// 只要在力量课里完成过至少一组（含核心组）就算当天练过力量；
// 单独的核心课不算。isStrengthDone 仍用于“整节课全部达标”的判断。
export function sessionHasCompletedSet(session) {
  const exercises = [...(session?.exercises ?? []), ...(session?.coreExercises ?? [])];
  return exercises.some((exercise) =>
    (exercise.sets ?? []).some((set) => set.completed));
}

export function hasRegisteredStrength(state, date) {
  return (state.sessions ?? []).some((session) =>
    session.date === date
    && session.type === 'strength'
    && sessionHasCompletedSet(session));
}

// 只有进入有氧步骤时才预填计划默认分钟；提前结束的草稿保持 null，不记有氧。
export function enterCardioStep(session, plan) {
  const next = structuredClone(session);
  next.step = 'cardio';
  if (next.cardioMinutes == null) {
    next.cardioMinutes = plan.workouts?.[next.workoutId]?.cardioMinutes ?? 0;
  }
  return next;
}

export function restRemainingSeconds(restEndsAt, nowMs) {
  if (!restEndsAt) return 0;
  return Math.max(0, Math.ceil((Date.parse(restEndsAt) - nowMs) / 1000));
}

export function markSetComplete(session, exerciseId, setIndex, nowIso) {
  const next = structuredClone(session);
  const exercise = [...next.exercises, ...next.coreExercises]
    .find((item) => item.id === exerciseId);
  const set = exercise?.sets[setIndex];
  if (!set) throw new Error('找不到这一组');
  set.completed = true;
  set.completedAt = nowIso;
  next.restEndsAt = new Date(Date.parse(nowIso) + REST_MS).toISOString();
  return next;
}

export function finishSession(session, { feeling, notes, nowIso }) {
  return {
    ...structuredClone(session),
    endedAt: nowIso,
    savedAt: nowIso,
    feeling: feeling ?? '',
    notes: notes ?? '',
    step: 'done',
    restEndsAt: null,
  };
}

function findReference(state, exerciseId) {
  const sessions = state.sessions ?? [];
  for (let index = sessions.length - 1; index >= 0; index -= 1) {
    const session = sessions[index];
    const exercise = [...(session.exercises ?? []), ...(session.coreExercises ?? [])]
      .find((item) => item.id === exerciseId);
    if (!exercise) continue;
    for (let setIndex = exercise.sets.length - 1; setIndex >= 0; setIndex -= 1) {
      const set = exercise.sets[setIndex];
      if (set.completed) return { weight: set.weight, reps: set.reps };
    }
  }
  return null;
}

function makeSets(state, exerciseId, targetSetCount) {
  const reference = findReference(state, exerciseId);
  return Array.from({ length: targetSetCount }, () => ({
    weight: reference?.weight ?? null,
    reps: reference?.reps ?? null,
    completed: false,
    completedAt: null,
  }));
}

function buildCoreExercises(plan, state, week) {
  const selectedIds = defaultCoreIds(plan, week);
  return plan.core.exerciseIds.map((id) => {
    const exercise = getExercise(plan, id);
    return {
      ...exercise,
      id,
      targetSets: plan.core.sets,
      selected: selectedIds.includes(id),
      sets: makeSets(state, id, plan.core.sets),
    };
  });
}

function assertProgramActive(plan, state, date) {
  const info = getProgramInfo(plan, state.settings.startDate, date);
  if (info.phase !== 'active') throw new Error('今天不在 8 周计划内');
  return info;
}

export function createStrengthSession(plan, state, {
  date,
  workoutId,
  safety,
  nowIso,
  isMakeup,
}) {
  const info = assertProgramActive(plan, state, date);
  if (safetyBlocked(safety, state, date)) {
    throw new SafetyBlockedError('今天先休息或轻松散步');
  }
  const workout = plan.workouts[workoutId];
  const exercises = workout.exercises.map((id) => {
    const exercise = getExercise(plan, id);
    const targetCount = targetSets(exercise, info.week);
    return {
      ...exercise,
      id,
      targetSets: targetCount,
      sets: makeSets(state, id, targetCount),
    };
  });
  return {
    id: makeId('session'),
    type: 'strength',
    name: workout.name,
    date,
    workoutId,
    week: info.week,
    isMakeup: Boolean(isMakeup),
    startedAt: nowIso,
    endedAt: null,
    step: 'warmup',
    restEndsAt: null,
    feeling: '',
    notes: '',
    safety,
    warmupDone: plan.warmup.map(() => false),
    stretchDone: plan.stretch.map(() => false),
    cardioMinutes: null,
    exercises,
    coreExercises: buildCoreExercises(plan, state, info.week),
  };
}

export function createCoreSession(plan, state, { date, safety, nowIso }) {
  const info = assertProgramActive(plan, state, date);
  if (safetyBlocked(safety, state, date)) {
    throw new SafetyBlockedError('今天先休息或轻松散步');
  }
  return {
    id: makeId('session'),
    type: 'core',
    name: '居家核心',
    date,
    workoutId: null,
    week: info.week,
    isMakeup: false,
    startedAt: nowIso,
    endedAt: null,
    step: 'core',
    restEndsAt: null,
    feeling: '',
    notes: '',
    safety,
    warmupDone: [],
    stretchDone: [],
    cardioMinutes: 0,
    exercises: [],
    coreExercises: buildCoreExercises(plan, state, info.week),
  };
}
