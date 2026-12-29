import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getProgramInfo, getDayPlan, targetSets, maxCoreCount,
  defaultCoreIds, getWorkout,
} from '../src/schedule.js';

const plan = JSON.parse(readFileSync(new URL('../data/plan-data.json', import.meta.url)));
const START = '2026-12-28'; // 周一

test('开始日前显示倒计时', () => {
  assert.deepEqual(getProgramInfo(plan, START, '2026-12-27'), {
    phase: 'before', daysUntil: 1, week: 1, dayIndex: null,
  });
});

test('按开始日推导第几周和七天顺序', () => {
  assert.equal(getDayPlan(plan, START, '2026-12-28').phase, 'active');
  assert.equal(getDayPlan(plan, START, '2026-12-28').week, 1);
  assert.equal(getDayPlan(plan, START, '2026-12-28').day.workoutId, 'A');
  assert.equal(getDayPlan(plan, START, '2026-12-30').day.workoutId, 'B');
  assert.equal(getDayPlan(plan, START, '2027-01-01').day.workoutId, 'C');
  assert.equal(getDayPlan(plan, START, '2027-01-02').day.kind, 'walk');
  assert.equal(getDayPlan(plan, START, '2027-01-03').day.kind, 'rest');
});

test('第 8 周最后一天后进入完成状态', () => {
  const lastDay = getDayPlan(plan, START, '2027-02-21'); // 第 8 周第 7 天
  assert.equal(lastDay.phase, 'active');
  assert.equal(lastDay.week, 8);
  const done = getProgramInfo(plan, START, '2027-02-22');
  assert.equal(done.phase, 'complete');
});

test('开始日期不是周一时仍从 A 开始', () => {
  const start = '2026-12-30';
  assert.equal(getDayPlan(plan, start, start).day.workoutId, 'A');
  assert.equal(getDayPlan(plan, start, start).week, 1);
  assert.equal(getDayPlan(plan, start, start).dayIndex, 0);
  assert.equal(getDayPlan(plan, start, '2027-01-05').dayIndex, 6);
});

test('前两周每个力量动作 2 组，第三周起用计划组数', () => {
  const exercise = plan.exercises['leg-press'];
  assert.equal(exercise.sets, 3);
  assert.equal(targetSets(exercise, 1), 2);
  assert.equal(targetSets(exercise, 2), 2);
  assert.equal(targetSets(exercise, 3), 3);
  assert.equal(targetSets(plan.exercises['chest-press'], 3), 2);
});

test('核心默认数量：前四周 2 个，第五周起 3 个', () => {
  assert.equal(maxCoreCount(4), 2);
  assert.equal(maxCoreCount(5), 3);
  assert.deepEqual(defaultCoreIds(plan, 4), ['dead-bug', 'bird-dog']);
  assert.deepEqual(defaultCoreIds(plan, 5), ['dead-bug', 'bird-dog', 'plank']);
});

test('getWorkout 返回 A/B/C', () => {
  assert.equal(getWorkout(plan, 'A').name, '全身 A');
  assert.equal(getWorkout(plan, 'C').exercises.length, 5);
});
