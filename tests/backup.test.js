import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, createStore, StorageWriteError } from '../src/state.js';
import { buildBackup, parseBackup, summarizeState } from '../src/backup.js';

const NOW = '2026-12-29T01:00:00.000Z';

function sampleState() {
  const state = createInitialState();
  state.sessions.push({ id: 's1', date: '2026-12-28', type: 'strength' });
  state.foodLogs['2026-12-28'] = [{ id: 'f1', name: '鸡蛋', kcal: 72, protein: 6.7 }];
  state.foodLogs['2026-12-29'] = [];
  state.weights.push({ id: 'w1', date: '2026-12-28', valueKg: 57 });
  return state;
}

test('buildBackup 包含完整状态并更新 lastBackupAt', () => {
  const source = sampleState();
  const backup = buildBackup(source, NOW);
  assert.equal(backup.format, 'mom-training-backup');
  assert.equal(backup.schemaVersion, 1);
  assert.equal(backup.data.lastBackupAt, NOW);
  assert.deepEqual(backup.data.foodLogs, source.foodLogs);
  assert.equal(source.lastBackupAt, null);
});

test('parseBackup 校验后返回状态和摘要', () => {
  const backup = buildBackup(sampleState(), NOW);
  const result = parseBackup(JSON.stringify(backup));
  assert.equal(result.ok, true);
  assert.equal(result.summary.sessions, 1);
  assert.equal(result.summary.foodDays, 1);
  assert.equal(result.summary.weights, 1);
  assert.equal(result.state.settings.kcalTarget, 1350);
});

test('parseBackup 拒绝坏 JSON、坏格式、未知版本和坏数据', () => {
  assert.equal(parseBackup('{bad').ok, false);
  assert.equal(parseBackup(JSON.stringify({ format: 'other', schemaVersion: 1, data: {} })).ok, false);
  assert.equal(parseBackup(JSON.stringify({
    format: 'mom-training-backup', schemaVersion: 2, data: createInitialState(),
  })).ok, false);
  assert.equal(parseBackup(JSON.stringify({
    format: 'mom-training-backup', schemaVersion: 1, data: { schemaVersion: 1 },
  })).ok, false);
});

test('替换备份失败时 store 保留原状态', () => {
  const storage = {
    data: {},
    getItem(key) { return this.data[key] ?? null; },
    setItem(key, value) { this.data[key] = value; },
  };
  const store = createStore(storage, createInitialState());
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(() => store.replace(sampleState()), StorageWriteError);
  assert.equal(store.getState().sessions.length, 0);
});

test('summarizeState 只把有食物的日期算作 foodDays', () => {
  const summary = summarizeState(sampleState());
  assert.equal(summary.foodDays, 1);
  assert.equal(summary.hasDraft, false);
});

test('parseBackup 对 foodLogs 值为 null 的坏数据返回 ok:false 而不是抛错', () => {
  const state = createInitialState();
  state.foodLogs['2026-12-28'] = null;
  const result = parseBackup(JSON.stringify({
    format: 'mom-training-backup', schemaVersion: 1, data: state,
  }));
  assert.equal(result.ok, false);
  assert.match(result.error, /foodLogs/);
});

test('summarizeState 忽略非数组的 foodLogs 值', () => {
  const state = sampleState();
  state.foodLogs['2026-12-28'] = null;
  assert.equal(summarizeState(state).foodDays, 0);
});
