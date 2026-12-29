import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, createInitialState, validateState, loadState, createStore,
  StorageWriteError,
} from '../src/state.js';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = value; },
    removeItem: (key) => { delete data[key]; },
    dump: () => ({ ...data }),
  };
}

test('初始状态结构完整且 schemaVersion 为 1', () => {
  const state = createInitialState();
  assert.equal(state.schemaVersion, 1);
  assert.equal(state.settings.startDate, null);
  assert.equal(state.settings.kcalTarget, 1350);
  assert.equal(state.settings.proteinTarget, 78);
  assert.deepEqual(state.sessions, []);
  assert.deepEqual(state.walks, []);
  assert.equal(state.activeSession, null);
  assert.deepEqual(validateState(state), { ok: true, errors: [] });
});

test('store.commit 保存成功才替换内存状态', () => {
  const storage = memoryStorage();
  const store = createStore(storage, createInitialState());
  store.commit((draft) => { draft.settings.startDate = '2026-12-28'; });
  assert.equal(store.getState().settings.startDate, '2026-12-28');
  assert.equal(JSON.parse(storage.dump()[STORAGE_KEY]).settings.startDate, '2026-12-28');
});

test('store.commit 写入失败时抛错并回滚', () => {
  const storage = memoryStorage();
  const store = createStore(storage, createInitialState());
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(
    () => store.commit((draft) => { draft.settings.nickname = '妈妈'; }),
    StorageWriteError,
  );
  assert.equal(store.getState().settings.nickname, '妈妈');
  assert.equal(store.getState().settings.startDate, null);
});

test('loadState 在没有记录时返回初始状态', () => {
  const state = loadState(memoryStorage());
  assert.deepEqual(state, createInitialState());
});

test('loadState 在损坏数据时抛 StateReadError，不静默重置', () => {
  const storage = memoryStorage({ [STORAGE_KEY]: '{bad json' });
  assert.throws(() => loadState(storage), /无法读取/);
});

test('validateState 拒绝非数组的 foodLogs 值和非对象的 checkins 值', () => {
  const badFood = createInitialState();
  badFood.foodLogs['2026-12-28'] = null;
  const foodResult = validateState(badFood);
  assert.equal(foodResult.ok, false);
  assert.ok(foodResult.errors.some((error) => error.includes('foodLogs')));

  const badCheckin = createInitialState();
  badCheckin.checkins['2026-12-28'] = null;
  const checkinResult = validateState(badCheckin);
  assert.equal(checkinResult.ok, false);
  assert.ok(checkinResult.errors.some((error) => error.includes('checkins')));
});
