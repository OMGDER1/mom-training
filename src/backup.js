import { validateState } from './state.js';

export function buildBackup(state, nowIso) {
  const data = structuredClone(state);
  data.lastBackupAt = nowIso;
  return { format: 'mom-training-backup', schemaVersion: 1, exportedAt: nowIso, data };
}

export function parseBackup(text) {
  let parsed;
  try { parsed = JSON.parse(text); }
  catch { return { ok: false, error: '不是有效的备份文件（JSON 解析失败）。' }; }
  if (!parsed || parsed.format !== 'mom-training-backup') {
    return { ok: false, error: '不是妈妈训练的备份文件。' };
  }
  if (parsed.schemaVersion < 1) return { ok: false, error: '备份版本过旧，无法导入。' };
  if (parsed.schemaVersion > 1) return { ok: false, error: '备份来自更新版本的 App，请先升级 App。' };
  if (parsed.schemaVersion !== 1) return { ok: false, error: '不支持的备份版本。' };
  const check = validateState(parsed.data);
  if (!check.ok) return { ok: false, error: `备份数据不完整：${check.errors[0]}` };
  return { ok: true, state: parsed.data, summary: summarizeState(parsed.data) };
}

export function summarizeState(state) {
  return {
    sessions: state.sessions.length,
    foodDays: Object.values(state.foodLogs).filter((entries) => Array.isArray(entries) && entries.length > 0).length,
    weights: state.weights.length,
    waists: state.waists.length,
    bpLogs: state.bpLogs.length,
    customFoods: state.customFoods.length,
    hasDraft: Boolean(state.activeSession),
  };
}
