import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState } from '../src/state.js';
import {
  getWeekRange, weeklyCardio, hasBpAdvice, calendarMonth,
} from '../src/records.js';

const plan = JSON.parse(readFileSync(new URL('../data/plan-data.json', import.meta.url)));
const START = '2026-12-28';

test('周窗口锚定开始日期而不是自然周', () => {
  assert.deepEqual(getWeekRange(START, '2026-12-30'), {
    start: '2026-12-28', end: '2027-01-03',
  });
  assert.deepEqual(getWeekRange(START, '2027-01-04'), {
    start: '2027-01-04', end: '2027-01-10',
  });
});

test('本周有氧累加快走和训练 cardio，只在窗口内', () => {
  const state = createInitialState();
  state.settings.startDate = START;
  state.walks.push(
    { id: 'w1', date: '2026-12-29', minutes: 20 },
    { id: 'w2', date: '2026-12-31', minutes: 15 },
    { id: 'w3', date: '2027-01-05', minutes: 30 },
  );
  state.sessions.push(
    { id: 's1', date: '2026-12-28', cardioMinutes: 10 },
    { id: 's2', date: '2027-01-02', cardioMinutes: 5 },
  );
  const result = weeklyCardio(state, '2026-12-30');
  assert.equal(result.minutes, 50);
  assert.equal(result.goal, 150);
  assert.equal(result.start, START);
});

test('血压提示：单次 ≥140/90 显示就医评估提示', () => {
  assert.equal(hasBpAdvice({ systolic: 139, diastolic: 89 }), false);
  assert.equal(hasBpAdvice({ systolic: 140, diastolic: 80 }), true);
  assert.equal(hasBpAdvice({ systolic: 120, diastolic: 90 }), true);
});

test('月历返回周一起始的前导空格和每天标记', () => {
  const state = createInitialState();
  state.settings.startDate = START;
  state.checkins[START] = { date: START, training: true };
  state.sessions.push({
    id: 's1', date: START, type: 'strength',
    exercises: [{ id: 'e', targetSets: 1, sets: [{ completed: true }] }],
    coreExercises: [{ id: 'c', targetSets: 1, selected: true, sets: [{ completed: true }] }],
    cardioMinutes: 10,
  });
  state.foodLogs[START] = [{ id: 'f1', kcal: 100, protein: 5 }];
  const month = calendarMonth(state, plan, 2026, 11);
  assert.equal(month.leadingBlanks, 1);
  assert.equal(month.days.length, 31);
  const day = month.days.find((item) => item.date === START);
  assert.equal(day.checkin, true);
  assert.equal(day.training, true);
  assert.equal(day.core, true);
  assert.equal(day.diet, true);
});
