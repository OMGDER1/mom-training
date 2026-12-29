import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState } from '../src/state.js';
import { autoCheckin, getCheckinForDisplay, saveCheckin } from '../src/checkins.js';

const plan = JSON.parse(readFileSync(new URL('../data/plan-data.json', import.meta.url)));
const START = '2026-12-28';

function makeState() {
  const state = createInitialState();
  state.settings.startDate = START;
  return state;
}

function strengthSession(date, { cardio = 0, core = false } = {}) {
  return {
    id: `s-${date}`, type: 'strength', date,
    exercises: [{ id: 'e', targetSets: 1, sets: [{ completed: true }] }],
    coreExercises: core
      ? [{ id: 'c', selected: true, targetSets: 1, sets: [{ completed: true }] }]
      : [],
    cardioMinutes: cardio,
  };
}

test('自动预填训练、核心、有氧、饮食，休息日标记', () => {
  const state = makeState();
  state.sessions.push(strengthSession(START, { cardio: 10, core: true }));
  state.walks.push({ id: 'w1', date: START, minutes: 20 });
  state.foodLogs[START] = [{ id: 'f1', kcal: 100, protein: 5 }];
  const checkin = autoCheckin(state, plan, START);
  assert.equal(checkin.training, true);
  assert.equal(checkin.core, true);
  assert.equal(checkin.cardio, true);
  assert.equal(checkin.diet, true);
  assert.equal(checkin.isRest, false);
  const rest = autoCheckin(state, plan, '2026-12-31');
  assert.equal(rest.training, false);
  assert.equal(rest.isRest, true);
});

test('没有记录时各项目为 false，foodLogs 空数组不算饮食', () => {
  const state = makeState();
  state.foodLogs[START] = [];
  const checkin = autoCheckin(state, plan, START);
  assert.equal(checkin.diet, false);
  assert.equal(checkin.cardio, false);
});

test('保存打卡会更新当天且不修改原状态', () => {
  const state = makeState();
  const next = saveCheckin(state, START, {
    training: true, core: false, cardio: true, diet: false, isRest: false,
  }, '2026-12-28T10:00:00.000Z');
  assert.equal(state.checkins[START], undefined);
  assert.equal(next.checkins[START].training, true);
  assert.equal(next.checkins[START].cardio, true);
  assert.equal(next.checkins[START].savedAt, '2026-12-28T10:00:00.000Z');
  const again = saveCheckin(next, START, {
    training: false, core: true, cardio: false, diet: true, isRest: true,
  }, '2026-12-28T11:00:00.000Z');
  assert.equal(again.checkins[START].training, false);
  assert.equal(again.checkins[START].isRest, true);
});

test('已保存打卡优先于自动预填', () => {
  const state = makeState();
  state.sessions.push(strengthSession(START));
  const saved = saveCheckin(state, START, {
    training: false, core: false, cardio: false, diet: false, isRest: false,
  }, '2026-12-28T10:00:00.000Z');
  const display = getCheckinForDisplay(saved, plan, START);
  assert.equal(display.saved, true);
  assert.equal(display.training, false);
  const auto = getCheckinForDisplay(state, plan, START);
  assert.equal(auto.training, true);
  assert.equal(auto.saved, false);
});
