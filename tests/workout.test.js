import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState } from '../src/state.js';
import {
  safetyBlocked, hasSevereBp, createStrengthSession, createCoreSession,
  markSetComplete, restRemainingSeconds, isStrengthDone, isCoreDone,
  hasStrengthWorkOn, finishSession, SafetyBlockedError,
  sessionHasCompletedSet, hasRegisteredStrength, enterCardioStep,
} from '../src/workout.js';
import { autoCheckin } from '../src/checkins.js';
import { calendarMonth, weeklyCardio } from '../src/records.js';

const plan = JSON.parse(readFileSync(new URL('../data/plan-data.json', import.meta.url)));
const START = '2026-12-28';
const NOW = '2026-12-28T01:00:00.000Z';
const OK = { bpHigh: 'no', symptoms: 'no', doctorPause: 'no' };

function makeState() {
  const state = createInitialState();
  state.settings.startDate = START;
  return state;
}

function completeExercise(session, exerciseId, nowIso = NOW) {
  let next = session;
  const exercise = [...next.exercises, ...next.coreExercises]
    .find((item) => item.id === exerciseId);
  for (let index = 0; index < exercise.targetSets; index += 1) {
    next = markSetComplete(next, exerciseId, index, nowIso);
  }
  return next;
}

test('第 1 周只生成 2 组运动，核心默认选 2 个', () => {
  const session = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  assert.equal(session.type, 'strength');
  assert.equal(session.week, 1);
  assert.equal(session.exercises.length, 5);
  assert.equal(session.exercises[0].targetSets, 2);
  assert.equal(session.coreExercises.length, 3);
  assert.equal(session.coreExercises.filter((item) => item.selected).length, 2);
  assert.equal(session.step, 'warmup');
  assert.equal(session.restEndsAt, null);
});

test('第 3 周按计划组数，第 5 周核心默认选 3 个', () => {
  const week3 = createStrengthSession(plan, makeState(), {
    date: '2027-01-11', workoutId: 'A', safety: OK, nowIso: NOW,
  });
  assert.equal(week3.week, 3);
  assert.equal(week3.exercises[0].targetSets, 3);
  assert.equal(week3.coreExercises.filter((item) => item.selected).length, 2);
  const week5 = createStrengthSession(plan, makeState(), {
    date: '2027-01-25', workoutId: 'A', safety: OK, nowIso: NOW,
  });
  assert.equal(week5.coreExercises.filter((item) => item.selected).length, 3);
});

test('核心会话没有力量动作，且核心默认选择符合周次', () => {
  const session = createCoreSession(plan, makeState(), { date: START, safety: OK, nowIso: NOW });
  assert.equal(session.type, 'core');
  assert.equal(session.step, 'core');
  assert.equal(session.exercises.length, 0);
  assert.equal(session.coreExercises.length, 3);
  assert.equal(session.coreExercises.filter((item) => item.selected).length, 2);
});

test('安全拦截：三项有任一 yes 或当天 ≥160/100 时阻断', () => {
  const state = makeState();
  assert.equal(safetyBlocked(OK, state, START), false);
  assert.equal(safetyBlocked({ ...OK, symptoms: 'yes' }, state, START), true);
  assert.equal(safetyBlocked({ ...OK, bpHigh: 'yes' }, state, START), true);
  assert.equal(safetyBlocked({ ...OK, doctorPause: 'yes' }, state, START), true);
  assert.equal(safetyBlocked({ ...OK, bpHigh: 'unknown' }, state, START), false);
  state.bpLogs.push({ id: 'bp1', date: START, systolic: 160, diastolic: 100 });
  assert.equal(hasSevereBp(state, START), true);
  assert.equal(safetyBlocked(OK, state, START), true);
  assert.throws(
    () => createStrengthSession(plan, state, { date: START, workoutId: 'A', safety: OK, nowIso: NOW }),
    SafetyBlockedError,
  );
});

test('开始前预填上次同动作的重量和次数，但不自动完成', () => {
  const state = makeState();
  let previous = createStrengthSession(plan, state, {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  const leg = previous.exercises.find((item) => item.id === 'leg-press');
  leg.sets[0].weight = 20;
  leg.sets[0].reps = 10;
  previous = markSetComplete(previous, 'leg-press', 0, NOW);
  state.sessions.push(previous);
  const next = createStrengthSession(plan, state, {
    date: '2026-12-30', workoutId: 'B', safety: OK, nowIso: NOW,
  });
  // B 日没有 leg-press，改测同一动作的补练会用到参考值
  const makeup = createStrengthSession(plan, state, {
    date: '2026-12-30', workoutId: 'A', safety: OK, nowIso: NOW, isMakeup: true,
  });
  const nextLeg = makeup.exercises.find((item) => item.id === 'leg-press');
  assert.equal(nextLeg.sets[0].weight, 20);
  assert.equal(nextLeg.sets[0].reps, 10);
  assert.equal(nextLeg.sets[0].completed, false);
  assert.equal(next.exercises.find((item) => item.id === 'rdl').sets[0].weight, null);
});

test('每组完成启动 60 秒组间休息，按时间戳恢复', () => {
  let session = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  session.exercises[0].sets[0].weight = 20;
  session = markSetComplete(session, session.exercises[0].id, 0, NOW);
  assert.equal(session.restEndsAt, '2026-12-28T01:01:00.000Z');
  assert.equal(restRemainingSeconds(session.restEndsAt, Date.parse(NOW)), 60);
  assert.equal(restRemainingSeconds(session.restEndsAt, Date.parse('2026-12-28T01:00:30.500Z')), 30);
  assert.equal(restRemainingSeconds(session.restEndsAt, Date.parse('2026-12-28T01:02:00.000Z')), 0);
});

test('计划组完成即算动作完成，额外加的一组未完成不影响', () => {
  let session = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  for (const exercise of session.exercises) {
    session = completeExercise(session, exercise.id);
  }
  assert.equal(isStrengthDone(session), true);
  session.exercises[0].sets.push({
    weight: null, reps: null, completed: false, completedAt: null,
  });
  assert.equal(isStrengthDone(session), true);
});

test('核心完成只看选中的核心动作', () => {
  const session = createCoreSession(plan, makeState(), { date: START, safety: OK, nowIso: NOW });
  let done = session;
  for (const exercise of session.coreExercises.filter((item) => item.selected)) {
    done = completeExercise(done, exercise.id);
  }
  assert.equal(isCoreDone(done), true);
  assert.equal(isStrengthDone(done), false);
  assert.equal(hasStrengthWorkOn({ ...makeState(), sessions: [done] }, START), false);
});

test('finishSession 写入结束时间与感受，hasStrengthWorkOn 只认真实力量', () => {
  let session = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  for (const exercise of session.exercises) session = completeExercise(session, exercise.id);
  const finished = finishSession(session, { feeling: '刚好', notes: '无不适', nowIso: NOW });
  assert.equal(finished.endedAt, NOW);
  assert.equal(finished.savedAt, NOW);
  assert.equal(finished.step, 'done');
  assert.equal(finished.feeling, '刚好');
  const state = makeState();
  state.sessions.push(finished);
  assert.equal(hasStrengthWorkOn(state, START), true);
  assert.equal(hasStrengthWorkOn(state, '2026-12-29'), false);
});

test('开始日期之前不能建立训练', () => {
  const state = makeState();
  assert.throws(() => createStrengthSession(plan, state, {
    date: '2026-12-27', workoutId: 'A', safety: OK, nowIso: NOW,
  }));
});

test('I3：提前结束的力量课完成过一组即算练过力量；单独核心不算', () => {
  let strength = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  strength = markSetComplete(strength, strength.exercises[0].id, 0, NOW);
  strength = finishSession(strength, { feeling: '有点累', notes: '提前结束', nowIso: NOW });
  assert.equal(isStrengthDone(strength), false, '只完成一组仍不是严格完成');
  assert.equal(sessionHasCompletedSet(strength), true);
  const state = makeState();
  state.sessions.push(strength);
  assert.equal(hasStrengthWorkOn(state, START), false, 'hasStrengthWorkOn 仍只认完整完成');
  assert.equal(hasRegisteredStrength(state, START), true);
  assert.equal(autoCheckin(state, plan, START).training, true);
  const day = calendarMonth(state, plan, 2026, 11).days.find((item) => item.date === START);
  assert.equal(day.training, true);

  let empty = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  empty = finishSession(empty, { feeling: '有点累', notes: '', nowIso: NOW });
  const emptyState = makeState();
  emptyState.sessions.push(empty);
  assert.equal(sessionHasCompletedSet(empty), false);
  assert.equal(hasRegisteredStrength(emptyState, START), false);
  assert.equal(autoCheckin(emptyState, plan, START).training, false);
  assert.equal(calendarMonth(emptyState, plan, 2026, 11).days.find((item) => item.date === START).training, false);

  let core = createCoreSession(plan, makeState(), { date: START, safety: OK, nowIso: NOW });
  core = completeExercise(core, core.coreExercises.find((item) => item.selected).id);
  core = finishSession(core, { feeling: '刚好', notes: '', nowIso: NOW });
  assert.equal(sessionHasCompletedSet(core), true);
  const coreState = makeState();
  coreState.sessions.push(core);
  assert.equal(hasRegisteredStrength(coreState, START), false);
  assert.equal(autoCheckin(coreState, plan, START).training, false);
  assert.equal(calendarMonth(coreState, plan, 2026, 11).days.find((item) => item.date === START).training, false);
});

test('I3：力量课里的核心组完成也算练过力量', () => {
  let session = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  const coreExercise = session.coreExercises.find((item) => item.selected);
  session = markSetComplete(session, coreExercise.id, 0, NOW);
  assert.equal(isStrengthDone(session), false);
  assert.equal(hasRegisteredStrength({ ...makeState(), sessions: [session] }, START), true);
});

test('M3：进入有氧步骤前结束不记默认有氧，进入后才预填并保留显式 0', () => {
  const session = createStrengthSession(plan, makeState(), {
    date: START, workoutId: 'A', safety: OK, nowIso: NOW,
  });
  assert.equal(session.cardioMinutes, null);
  const early = finishSession(session, { feeling: '有点累', notes: '有事提前结束', nowIso: NOW });
  const earlyState = makeState();
  earlyState.sessions.push(early);
  assert.equal(weeklyCardio(earlyState, START).minutes, 0);
  assert.equal(autoCheckin(earlyState, plan, START).cardio, false);

  const atCardio = enterCardioStep(session, plan);
  assert.equal(atCardio.step, 'cardio');
  assert.equal(atCardio.cardioMinutes, plan.workouts.A.cardioMinutes);
  assert.equal(session.step, 'warmup', '不修改原草稿');
  const reached = finishSession(atCardio, { feeling: '刚好', notes: '', nowIso: NOW });
  const reachedState = makeState();
  reachedState.sessions.push(reached);
  assert.equal(weeklyCardio(reachedState, START).minutes, plan.workouts.A.cardioMinutes);
  assert.equal(autoCheckin(reachedState, plan, START).cardio, true);

  assert.equal(enterCardioStep({ ...session, cardioMinutes: 0 }, plan).cardioMinutes, 0);
  assert.equal(enterCardioStep({ ...session, cardioMinutes: 8 }, plan).cardioMinutes, 8);
  assert.equal(enterCardioStep({ ...session, step: 'cardio', cardioMinutes: 0 }, plan).cardioMinutes, 0);
});
