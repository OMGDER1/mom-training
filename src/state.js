export const STORAGE_KEY = 'mom-training-v1';
export const SCHEMA_VERSION = 1;

export class StorageWriteError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StorageWriteError';
  }
}

export class StateReadError extends Error {
  constructor(message) {
    super(message);
    this.name = 'StateReadError';
  }
}

export function createInitialState() {
  return {
    schemaVersion: 1,
    settings: { startDate: null, nickname: '妈妈', kcalTarget: 1350, proteinTarget: 78 },
    activeSession: null,
    sessions: [],
    checkins: {},
    foodLogs: {},
    walks: [],
    weights: [],
    waists: [],
    bpLogs: [],
    customFoods: [],
    lastBackupAt: null,
  };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function validateState(state) {
  const errors = [];
  if (!isPlainObject(state)) {
    return { ok: false, errors: ['状态数据不是对象'] };
  }
  if (state.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion 必须为 ${SCHEMA_VERSION}`);
  }
  if (!isPlainObject(state.settings)) {
    errors.push('settings 必须是对象');
  } else {
    const { startDate, kcalTarget, proteinTarget } = state.settings;
    if (startDate !== null && (typeof startDate !== 'string' || !DATE_PATTERN.test(startDate))) {
      errors.push('settings.startDate 必须是 null 或 YYYY-MM-DD 日期');
    }
    if (!isPositiveNumber(kcalTarget)) errors.push('settings.kcalTarget 必须是正数');
    if (!isPositiveNumber(proteinTarget)) errors.push('settings.proteinTarget 必须是正数');
  }
  if (state.activeSession !== null && !isPlainObject(state.activeSession)) {
    errors.push('activeSession 必须是 null 或对象');
  }
  for (const field of ['sessions', 'walks', 'weights', 'waists', 'bpLogs', 'customFoods']) {
    if (!Array.isArray(state[field])) errors.push(`${field} 必须是数组`);
  }
  for (const field of ['checkins', 'foodLogs']) {
    if (!isPlainObject(state[field])) errors.push(`${field} 必须是对象`);
  }
  if (isPlainObject(state.foodLogs)) {
    for (const [date, entries] of Object.entries(state.foodLogs)) {
      if (!Array.isArray(entries)) errors.push(`foodLogs.${date} 必须是数组`);
    }
  }
  if (isPlainObject(state.checkins)) {
    for (const [date, checkin] of Object.entries(state.checkins)) {
      if (!isPlainObject(checkin)) errors.push(`checkins.${date} 必须是对象`);
    }
  }
  if (state.lastBackupAt !== null && typeof state.lastBackupAt !== 'string') {
    errors.push('lastBackupAt 必须是 null 或字符串');
  }
  return { ok: errors.length === 0, errors };
}

export function loadState(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null || raw === undefined || raw === '') {
    return createInitialState();
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new StateReadError('数据无法读取，原始记录仍在浏览器存储中');
  }
  if (!validateState(parsed).ok) {
    throw new StateReadError('数据无法读取，原始记录仍在浏览器存储中');
  }
  return parsed;
}

export function createStore(storage, initialState) {
  let state = initialState;
  function persist(next) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      throw new StorageWriteError('保存失败：手机存储空间不足或处于无痕模式，本次改动未保存。');
    }
  }
  return {
    getState: () => state,
    commit(mutator) {
      const next = structuredClone(state);
      mutator(next);
      persist(next);
      state = next;
      return state;
    },
    replace(next) {
      if (!validateState(next).ok) throw new StateReadError('备份数据结构不合法');
      persist(next);
      state = next;
      return state;
    },
  };
}
