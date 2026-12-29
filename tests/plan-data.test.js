import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const plan = JSON.parse(readFileSync(new URL('../data/plan-data.json', import.meta.url)));

test('计划包含 8 周、7 天、18 个动作、完整 A/B/C', () => {
  assert.equal(plan.totalWeeks, 8);
  assert.equal(plan.days.length, 7);
  assert.deepEqual(plan.days.map((d) => d.kind),
    ['strength', 'walk', 'strength', 'rest', 'strength', 'walk', 'rest']);
  assert.deepEqual(Object.keys(plan.exercises).length, 18);
  assert.equal(plan.workouts.A.exercises.length, 5);
  assert.equal(plan.workouts.B.exercises.length, 5);
  assert.equal(plan.workouts.C.exercises.length, 5);
  assert.deepEqual(plan.core.exerciseIds, ['dead-bug', 'bird-dog', 'plank']);
});

test('所有引用的动作都存在，且 id 唯一', () => {
  const ids = Object.keys(plan.exercises);
  assert.equal(new Set(ids).size, ids.length);
  const refs = [
    ...Object.values(plan.workouts).flatMap((w) => w.exercises),
    ...plan.core.exerciseIds,
  ];
  assert.ok(refs.every((id) => plan.exercises[id]));
});

test('计划数据不包含任何用户状态字段', () => {
  for (const key of [
    'settings', 'activeSession', 'sessions', 'checkins', 'foodLogs',
    'walks', 'weights', 'waists', 'bpLogs', 'customFoods', 'lastBackupAt',
  ]) {
    assert.equal(Object.hasOwn(plan, key), false, `plan-data.json 不应包含 ${key}`);
  }
});
