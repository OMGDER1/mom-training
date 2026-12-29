import {
  formatChineseDate, parseDate, toDateString,
} from '../dates.js';
import { getCheckinForDisplay } from '../checkins.js';
import { dayTotals, getCalorieTrend } from '../diet.js';
import { makeId } from '../ids.js';
import { buildBackup, parseBackup } from '../backup.js';
import { calendarMonth, hasBpAdvice, weeklyCardio } from '../records.js';
import { barPercent, makeLinePoints } from '../charts.js';
import { downloadFile, escapeHtml } from '../ui.js';

const WEEKDAY_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];
const CALENDAR_MARKERS = [
  { key: 'checkin', short: '卡', label: '已打卡', className: 'cal-dot-checkin' },
  { key: 'training', short: '练', label: '力量训练', className: 'cal-dot-training' },
  { key: 'core', short: '核', label: '核心训练', className: 'cal-dot-core' },
  { key: 'diet', short: '食', label: '已记录饮食', className: 'cal-dot-diet' },
];
const MEASUREMENTS = {
  weight: {
    listKey: 'weights', field: 'valueKg', unit: 'kg', title: '体重', idPrefix: 'weight',
    chartLabel: '体重变化',
  },
  waist: {
    listKey: 'waists', field: 'valueCm', unit: 'cm', title: '腰围', idPrefix: 'waist',
    chartLabel: '腰围变化',
  },
};
const BP_ADVICE = '有血压记录达到或超过 140/90 mmHg。安静状态下多测几次；若多次偏高或医生已要求，请复诊；单次 ≥160/100 当天先不练力量；出现胸痛、头晕、胸闷、心慌、异常气短时停止活动并就医。本 App 不做诊断。';

let viewMonth = null;
let selectedDate = null;

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseDate(value);
  return !Number.isNaN(date.getTime()) && toDateString(date) === value;
}

function formatDateTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function sortByDateDesc(entries) {
  return [...entries].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function sortByDateAsc(entries) {
  return [...entries].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function renderDaySummaryContent(state, plan, date) {
  if (!date) return '<p class="muted">点日历上的日期看当天记录</p>';
  const checkin = getCheckinForDisplay(state, plan, date);
  const sessions = state.sessions.filter((session) => session.date === date);
  const walks = (state.walks ?? []).filter((walk) => walk.date === date);
  const walkMinutes = walks.reduce((sum, walk) => sum + (Number(walk.minutes) || 0), 0);
  const hasFood = (state.foodLogs[date]?.length ?? 0) > 0;
  const totals = dayTotals(state, date);
  const hasData = Boolean(state.checkins[date]) || sessions.length > 0 || walks.length > 0 || hasFood;
  if (!hasData) return '<p class="muted">这一天还没有记录</p>';
  const pieces = [];
  const marks = [];
  if (checkin.training) marks.push('训练');
  if (checkin.core) marks.push('核心');
  if (checkin.cardio) marks.push('有氧');
  if (checkin.diet) marks.push('饮食');
  if (checkin.isRest) marks.push('休息日');
  if (marks.length) pieces.push(`<p><strong>打卡：</strong>${escapeHtml(marks.join('、'))}</p>`);
  if (sessions.length) {
    const names = sessions.map((session) => (session.type === 'core' ? '核心训练' : session.name || '训练'));
    pieces.push(`<p><strong>训练：</strong>${escapeHtml(names.join('、'))}</p>`);
  }
  if (walkMinutes > 0) pieces.push(`<p><strong>快走：</strong>${escapeHtml(walkMinutes)} 分钟</p>`);
  if (hasFood) pieces.push(`<p><strong>饮食：</strong>${escapeHtml(totals.kcal)} 千卡 · 蛋白 ${escapeHtml(totals.protein)} g</p>`);
  if (pieces.length === 0) return '<p class="muted">这一天还没有记录</p>';
  return `<h3>${escapeHtml(formatChineseDate(date))}</h3>${pieces.join('')}`;
}

function renderCalendarCell(day, today) {
  const marks = CALENDAR_MARKERS.filter((marker) => day[marker.key]);
  const selected = selectedDate === day.date;
  const labelParts = [formatChineseDate(day.date), ...marks.map((marker) => marker.label)];
  const dots = marks
    .map((marker) => `<span class="cal-dot ${marker.className}" role="img" aria-label="${escapeHtml(marker.label)}">${marker.short}</span>`)
    .join('');
  const classes = ['cal-cell', selected ? 'is-selected' : '', day.date === today ? 'is-today' : '']
    .filter(Boolean).join(' ');
  return `<button type="button" class="${classes}" data-date="${escapeHtml(day.date)}" aria-pressed="${selected ? 'true' : 'false'}" aria-label="${escapeHtml(labelParts.join(' '))}">
    <span class="cal-num">${escapeHtml(day.dayNumber)}</span>
    <span class="cal-dots">${dots}</span>
  </button>`;
}

function renderCalendarCard(state, plan, today) {
  const calendar = calendarMonth(state, plan, viewMonth.year, viewMonth.month);
  const cells = [
    ...WEEKDAY_HEADERS.map((weekday) => `<span class="cal-weekday" aria-hidden="true">${weekday}</span>`),
    ...Array.from({ length: calendar.leadingBlanks }, () => '<span class="cal-blank" aria-hidden="true"></span>'),
    ...calendar.days.map((day) => renderCalendarCell(day, today)),
  ].join('');
  return `
    <section class="card calendar-card">
      <div class="calendar-head">
        <button type="button" class="btn secondary btn-small cal-nav" data-cal-nav="-1" aria-label="上个月">上个月</button>
        <h2>${escapeHtml(viewMonth.year)}年${escapeHtml(viewMonth.month + 1)}月</h2>
        <button type="button" class="btn secondary btn-small cal-nav" data-cal-nav="1" aria-label="下个月">下个月</button>
      </div>
      <div class="calendar-grid">${cells}</div>
      <div class="day-summary" id="day-summary" aria-live="polite">${renderDaySummaryContent(state, plan, selectedDate)}</div>
    </section>`;
}

function renderCardioCard(state, today) {
  const cardio = weeklyCardio(state, today);
  const percent = cardio.goal > 0
    ? Math.min(100, Math.round((cardio.minutes / cardio.goal) * 100))
    : 0;
  const done = cardio.minutes >= cardio.goal;
  return `
    <section class="card cardio-card">
      <h2>本周有氧</h2>
      <p class="nutrition-line">本周有氧 ${escapeHtml(cardio.minutes)} / ${escapeHtml(cardio.goal)} 分钟${done ? ' <span class="badge">已达标</span>' : ''}</p>
      <div class="progress" role="progressbar" aria-label="本周有氧" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
        <span style="width: ${percent}%"></span>
      </div>
    </section>`;
}

function sessionDuration(session) {
  const start = Date.parse(session.startedAt ?? '');
  const end = Date.parse(session.endedAt ?? '');
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '—';
  return `${Math.round(Math.max(0, end - start) / 60000)} 分钟`;
}

function renderHistoryExercise(exercise) {
  const sets = exercise.sets ?? [];
  const rows = sets.map((set, index) => {
    const value = exercise.type === 'time'
      ? `${set.reps ?? '—'} 秒`
      : `${set.weight ?? '—'} kg × ${set.reps ?? '—'} 次`;
    return `<li class="history-set${set.completed ? '' : ' unfinished'}">第 ${index + 1} 组：${escapeHtml(value)}${set.completed ? '' : '（未完成）'}</li>`;
  }).join('');
  return `<li class="history-exercise">
    <strong>${escapeHtml(exercise.name)}</strong>
    ${sets.length ? `<ul class="history-sets">${rows}</ul>` : '<p class="muted">没有组记录</p>'}
  </li>`;
}

function renderHistoryItem(session) {
  const title = session.type === 'core' ? '核心训练' : (session.name || '训练');
  const makeup = session.isMakeup ? ' <span class="badge">补练</span>' : '';
  const strengthExercises = session.type === 'strength' ? (session.exercises ?? []) : [];
  const coreExercises = (session.coreExercises ?? []).filter((exercise) => exercise.selected);
  const exerciseItems = [...strengthExercises, ...coreExercises];
  const exercisesHtml = exerciseItems.length
    ? `<ul class="history-exercise-list">${exerciseItems.map(renderHistoryExercise).join('')}</ul>`
    : '<p class="muted">没有动作记录</p>';
  return `
    <details class="history-item">
      <summary>
        <span class="history-title"><span class="history-date">${escapeHtml(formatChineseDate(session.date))}</span> · ${escapeHtml(title)}${makeup}</span>
        <span class="history-duration">用时 ${escapeHtml(sessionDuration(session))}</span>
      </summary>
      <div class="history-body">
        ${exercisesHtml}
        <p class="history-meta">有氧：${escapeHtml(session.cardioMinutes ?? 0)} 分钟</p>
        <p class="history-meta">感受：${escapeHtml(session.feeling || '—')}</p>
        <p class="history-meta">备注：<span class="history-notes">${escapeHtml(session.notes || '—')}</span></p>
        <button type="button" class="btn secondary btn-small history-delete" data-delete-session="${escapeHtml(session.id)}">删除</button>
      </div>
    </details>`;
}

function renderHistoryCard(state) {
  const sessions = [...state.sessions].sort((a, b) => {
    const byDate = String(b.date).localeCompare(String(a.date));
    if (byDate !== 0) return byDate;
    return String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? ''));
  });
  return `
    <section class="card history-card">
      <h2>训练历史</h2>
      ${sessions.length ? sessions.map(renderHistoryItem).join('') : '<p class="empty">还没有保存的训练</p>'}
    </section>`;
}

function renderLineChart(points, ariaLabel) {
  const circles = points
    .map((point) => `<circle cx="${escapeHtml(point.x)}" cy="${escapeHtml(point.y)}" r="4"></circle>`)
    .join('');
  const polyline = points.length >= 2
    ? `<polyline points="${escapeHtml(points.map((point) => `${point.x},${point.y}`).join(' '))}" fill="none"></polyline>`
    : '';
  return `<svg class="line-chart" viewBox="0 0 320 140" role="img" aria-label="${escapeHtml(ariaLabel)}">${polyline}${circles}</svg>`;
}

function renderMeasurementCard(state, kind, today) {
  const config = MEASUREMENTS[kind];
  const entries = state[config.listKey] ?? [];
  const descending = sortByDateDesc(entries);
  const ascending = sortByDateAsc(entries);
  const chart = makeLinePoints(ascending.map((entry) => entry[config.field]));
  const first = ascending[0];
  const last = ascending[ascending.length - 1];
  const caption = chart.points.length
    ? `<p class="chart-caption">第一次 ${escapeHtml(first[config.field])} ${config.unit} / 最近 ${escapeHtml(last[config.field])} ${config.unit}</p>`
    : '<p class="chart-caption">还没有记录</p>';
  const chartHtml = chart.points.length ? renderLineChart(chart.points, config.chartLabel) : '';
  const list = descending.length
    ? `<ul class="record-list">${descending.map((entry) => `
        <li class="record-row">
          <span class="record-text">${escapeHtml(entry.date)} · ${escapeHtml(entry[config.field])} ${config.unit}${entry.note ? ` · <span class="record-note">${escapeHtml(entry.note)}</span>` : ''}</span>
          <button type="button" class="btn secondary btn-small" data-delete-measure="${kind}" data-id="${escapeHtml(entry.id)}">删除</button>
        </li>`).join('')}</ul>`
    : '';
  const placeholder = kind === 'weight' ? '57' : '80';
  return `
    <section class="card record-card" data-record-card="${kind}">
      <h2>${config.title}</h2>
      <form class="record-form" data-measure-form="${kind}" autocomplete="off" novalidate>
        <div class="field">
          <label for="${kind}-date">日期</label>
          <input id="${kind}-date" name="date" type="date" value="${today}" required>
        </div>
        <div class="field">
          <label for="${kind}-value">${config.title}（${config.unit}）</label>
          <input id="${kind}-value" name="value" type="number" inputmode="decimal" step="0.1" min="0" max="300" placeholder="比如：${placeholder}">
        </div>
        <div class="field">
          <label for="${kind}-note">备注（可选）</label>
          <input id="${kind}-note" name="note" type="text" maxlength="100" placeholder="比如：早上空腹">
        </div>
        <p class="error" role="alert"></p>
        <button type="submit" class="btn btn-block">记录${config.title}</button>
      </form>
      ${chartHtml}
      ${caption}
      ${list}
    </section>`;
}

function renderBpCard(state, today) {
  const entries = sortByDateDesc(state.bpLogs ?? []);
  const advice = (state.bpLogs ?? []).some(hasBpAdvice);
  const list = entries.map((entry) => `
    <li class="record-row">
      <span class="record-text">${escapeHtml(entry.date)} · ${escapeHtml(entry.systolic)}/${escapeHtml(entry.diastolic)} mmHg${hasBpAdvice(entry) ? ' <span class="badge bp-high">偏高</span>' : ''}${entry.note ? `<br><span class="record-note">${escapeHtml(entry.note)}</span>` : ''}</span>
      <button type="button" class="btn secondary btn-small" data-delete-bp="${escapeHtml(entry.id)}">删除</button>
    </li>`).join('');
  return `
    <section class="card record-card bp-card">
      <h2>血压（可选）</h2>
      ${advice ? `<div class="bp-advice" role="note"><p>${escapeHtml(BP_ADVICE)}</p></div>` : ''}
      <p class="muted">不强制记录。有血压计就记一下，复诊时方便给医生看。</p>
      <form class="record-form" data-bp-form autocomplete="off" novalidate>
        <div class="field">
          <label for="bp-date">日期</label>
          <input id="bp-date" name="date" type="date" value="${today}" required>
        </div>
        <div class="field">
          <label for="bp-systolic">收缩压（mmHg）</label>
          <input id="bp-systolic" name="systolic" type="number" inputmode="decimal" step="1" min="0" placeholder="比如：120">
        </div>
        <div class="field">
          <label for="bp-diastolic">舒张压（mmHg）</label>
          <input id="bp-diastolic" name="diastolic" type="number" inputmode="decimal" step="1" min="0" placeholder="比如：80">
        </div>
        <div class="field">
          <label for="bp-note">备注（可选）</label>
          <input id="bp-note" name="note" type="text" maxlength="100" placeholder="比如：早上安静测">
        </div>
        <p class="error" role="alert"></p>
        <button type="submit" class="btn btn-block">记录血压</button>
      </form>
      ${entries.length ? `<ul class="record-list">${list}</ul>` : '<p class="empty">还没有血压记录</p>'}
    </section>`;
}

function renderTrendCard(state, today) {
  const trend = getCalorieTrend(state, today);
  const target = state.settings.kcalTarget;
  const recorded = trend.days.filter((day) => day.hasEntries);
  const max = Math.max(target, ...recorded.map((day) => day.kcal), 1);
  const bars = trend.days.map((day) => {
    const height = barPercent(day.kcal, max);
    const label = day.hasEntries
      ? `${formatChineseDate(day.date)} ${day.kcal} 千卡`
      : `${formatChineseDate(day.date)} 没有记录`;
    return `<div class="trend-bar${day.hasEntries ? '' : ' is-empty'}" style="height: ${height}%" role="img" aria-label="${escapeHtml(label)}"></div>`;
  }).join('');
  const labels = trend.days.map((day) => `<span>${escapeHtml(day.date.slice(5))}</span>`).join('');
  const summary = trend.average === null
    ? '最近 7 天还没有饮食记录'
    : `有记录 ${recorded.length} 天，平均 ${trend.average} 千卡/天（只算有记录的天）`;
  const targetPercent = barPercent(target, max);
  return `
    <section class="card trend-card">
      <h2>最近 7 天热量趋势</h2>
      <p class="muted">${escapeHtml(summary)}</p>
      <div class="trend-chart" role="group" aria-label="最近 7 天热量柱状图">
        <div class="trend-bars">
          ${bars}
          <span class="trend-target" style="bottom: ${targetPercent}%" role="presentation"></span>
        </div>
        <div class="trend-labels" aria-hidden="true">${labels}</div>
      </div>
      <p class="muted trend-legend">虚线：每日热量目标 ${escapeHtml(target)} 千卡</p>
    </section>`;
}

function renderBackupCard(state) {
  const last = state.lastBackupAt ? formatDateTime(state.lastBackupAt) : '还没有备份';
  return `
    <section class="card backup-card">
      <h2>备份与恢复</h2>
      <p>上次备份：<span class="backup-time">${escapeHtml(last)}</span></p>
      <div class="record-actions">
        <button type="button" class="btn btn-block" data-backup="export">导出 JSON 文件</button>
        <button type="button" class="btn secondary btn-block" data-backup="copy">复制备份文本</button>
        <button type="button" class="btn secondary btn-block" data-backup="import">导入文件</button>
        <button type="button" class="btn secondary btn-block" data-backup="paste">粘贴备份文本</button>
      </div>
      <input type="file" accept="application/json,.json" class="visually-hidden" data-backup-file tabindex="-1" aria-hidden="true">
      <p class="muted">备份文件/文本是明文，请自己保管好。导入会整体替换这台手机上的数据，不会合并。</p>
    </section>`;
}

async function deleteSession(app, sessionId) {
  const ok = await app.confirm({
    title: '删除这次训练？',
    message: '删除后不会恢复。',
    confirmText: '删除',
    cancelText: '保留',
    danger: true,
  });
  if (!ok) return;
  const saved = app.commit((draft) => {
    draft.sessions = draft.sessions.filter((item) => item.id !== sessionId);
  });
  if (saved) app.toast('已删除这次训练');
}

async function deleteMeasurement(app, kind, entryId) {
  const config = MEASUREMENTS[kind];
  const entry = (app.store.getState()[config.listKey] ?? []).find((item) => item.id === entryId);
  const ok = await app.confirm({
    title: `删除这条${config.title}记录？`,
    message: entry ? `${entry.date} · ${entry[config.field]} ${config.unit}` : '删除后不会恢复。',
    confirmText: '删除',
    cancelText: '保留',
    danger: true,
  });
  if (!ok) return;
  const saved = app.commit((draft) => {
    draft[config.listKey] = draft[config.listKey].filter((item) => item.id !== entryId);
  });
  if (saved) app.toast('已删除');
}

async function deleteBp(app, entryId) {
  const entry = (app.store.getState().bpLogs ?? []).find((item) => item.id === entryId);
  const ok = await app.confirm({
    title: '删除这条血压记录？',
    message: entry
      ? `${entry.date} · ${entry.systolic}/${entry.diastolic} mmHg`
      : '删除后不会恢复。',
    confirmText: '删除',
    cancelText: '保留',
    danger: true,
  });
  if (!ok) return;
  const saved = app.commit((draft) => {
    draft.bpLogs = draft.bpLogs.filter((item) => item.id !== entryId);
  });
  if (saved) app.toast('已删除');
}

async function exportBackup(app) {
  const now = new Date().toISOString();
  const backup = buildBackup(app.store.getState(), now);
  downloadFile(`mom-training-backup-${toDateString()}.json`, JSON.stringify(backup, null, 2));
  const saved = app.commit((draft) => {
    draft.lastBackupAt = now;
  });
  if (saved) app.toast('备份文件已导出');
}

async function copyText(text) {
  if (globalThis.navigator?.clipboard?.writeText) {
    try {
      await globalThis.navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 浏览器可能不允许剪贴板权限，继续尝试旧方法。
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-1000px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    return Boolean(copied);
  } catch {
    return false;
  }
}

async function copyBackup(app) {
  const now = new Date().toISOString();
  const backup = buildBackup(app.store.getState(), now);
  const text = JSON.stringify(backup, null, 2);
  const copied = await copyText(text);
  if (!copied) {
    app.showSheet({
      title: '请手动复制备份文本',
      content: `<p class="muted">浏览器不允许自动复制。请长按下面的文本全选复制，保存到备忘录或发给自己。</p>
        <textarea class="backup-text" readonly aria-label="备份文本">${escapeHtml(text)}</textarea>
        <p class="muted">复制好后再关闭。这次没有记为已备份。</p>`,
    });
    return;
  }
  const saved = app.commit((draft) => {
    draft.lastBackupAt = now;
  });
  if (saved) app.toast('备份文本已复制');
}

function openImportConfirm(app, result) {
  const { summary } = result;
  app.showSheet({
    title: '确认导入备份',
    content: `
      <p><strong>导入会用备份整体替换这台手机上的全部数据，不会合并。建议先导出当前备份。</strong></p>
      <ul class="import-summary">
        <li>训练次数：${escapeHtml(summary.sessions)}</li>
        <li>有饮食记录的天数：${escapeHtml(summary.foodDays)}</li>
        <li>体重 ${escapeHtml(summary.weights)} 条 / 腰围 ${escapeHtml(summary.waists)} 条 / 血压 ${escapeHtml(summary.bpLogs)} 条</li>
        <li>自定义食物：${escapeHtml(summary.customFoods)} 个</li>
        <li>${summary.hasDraft ? '含未完成训练草稿' : '不含未完成训练草稿'}</li>
      </ul>
      <div class="sheet-stack">
        <button type="button" class="btn secondary btn-block" data-import-action="export-current">导出当前备份</button>
        <button type="button" class="btn btn-block" data-import-action="confirm">继续导入</button>
        <button type="button" class="btn secondary btn-block" data-import-action="cancel">取消</button>
      </div>`,
    onMount(body, close) {
      body.querySelector('[data-import-action="export-current"]').addEventListener('click', () => {
        const now = new Date().toISOString();
        const backup = buildBackup(app.store.getState(), now);
        downloadFile(`mom-training-backup-${toDateString()}.json`, JSON.stringify(backup, null, 2));
        const saved = app.commit((draft) => {
          draft.lastBackupAt = now;
        });
        if (!saved) return;
        close();
        openImportConfirm(app, result);
      });
      body.querySelector('[data-import-action="confirm"]').addEventListener('click', () => {
        close();
        const ok = app.replaceState(result.state);
        if (ok) app.toast('已导入备份');
      });
      body.querySelector('[data-import-action="cancel"]').addEventListener('click', () => close());
    },
  });
}

function inspectImportText(app, text) {
  const result = parseBackup(text);
  if (!result.ok) {
    app.showSheet({
      title: '备份无法导入',
      content: `<p class="error">${escapeHtml(result.error)}</p><p>当前数据未改动。</p>`,
    });
    return;
  }
  openImportConfirm(app, result);
}

function openPasteSheet(app) {
  app.showSheet({
    title: '粘贴备份文本',
    content: `
      <div class="field">
        <label for="backup-text-input">备份文本</label>
        <textarea id="backup-text-input" class="backup-text" placeholder="把之前复制的备份文本粘贴到这里"></textarea>
      </div>
      <p class="error" id="backup-paste-error" role="alert"></p>
      <button type="button" class="btn btn-block" id="backup-paste-check">检查备份</button>`,
    onMount(body, close) {
      const textarea = body.querySelector('#backup-text-input');
      const errorBox = body.querySelector('#backup-paste-error');
      body.querySelector('#backup-paste-check').addEventListener('click', () => {
        const result = parseBackup(textarea.value);
        if (!result.ok) {
          errorBox.textContent = result.error;
          return;
        }
        errorBox.textContent = '';
        close();
        openImportConfirm(app, result);
      });
    },
  });
}

function bindMeasurementForm(form, app, kind) {
  const config = MEASUREMENTS[kind];
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const dateInput = form.querySelector('[name="date"]');
    const valueInput = form.querySelector('[name="value"]');
    const noteInput = form.querySelector('[name="note"]');
    const errorBox = form.querySelector('.error');
    const date = dateInput.value.trim();
    const valueRaw = valueInput.value.trim();
    const value = Number(valueRaw);
    const note = noteInput.value.trim();
    if (!isValidDate(date)) {
      errorBox.textContent = '请选择有效日期（YYYY-MM-DD）。';
      dateInput.focus();
      return;
    }
    if (valueRaw === '' || !Number.isFinite(value) || value <= 0 || value > 300) {
      errorBox.textContent = `${config.title}请填写 0 到 300 之间的数字。`;
      valueInput.focus();
      return;
    }
    errorBox.textContent = '';
    const saved = app.commit((draft) => {
      draft[config.listKey].push({
        id: makeId(config.idPrefix),
        date,
        [config.field]: value,
        note,
      });
    });
    if (saved) app.toast(`已记录${config.title}`);
  });
}

function bindBpForm(form, app) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const dateInput = form.querySelector('[name="date"]');
    const systolicInput = form.querySelector('[name="systolic"]');
    const diastolicInput = form.querySelector('[name="diastolic"]');
    const noteInput = form.querySelector('[name="note"]');
    const errorBox = form.querySelector('.error');
    const date = dateInput.value.trim();
    const systolicRaw = systolicInput.value.trim();
    const diastolicRaw = diastolicInput.value.trim();
    const systolic = Number(systolicRaw);
    const diastolic = Number(diastolicRaw);
    const note = noteInput.value.trim();
    if (!isValidDate(date)) {
      errorBox.textContent = '请选择有效日期（YYYY-MM-DD）。';
      dateInput.focus();
      return;
    }
    if (systolicRaw === '' || diastolicRaw === ''
      || !Number.isFinite(systolic) || !Number.isFinite(diastolic)
      || systolic <= 0 || diastolic <= 0) {
      errorBox.textContent = '收缩压和舒张压请填写大于 0 的数字。';
      (systolicRaw === '' || !Number.isFinite(systolic) || systolic <= 0 ? systolicInput : diastolicInput).focus();
      return;
    }
    if (systolic <= diastolic) {
      errorBox.textContent = '收缩压要高于舒张压。';
      systolicInput.focus();
      return;
    }
    errorBox.textContent = '';
    const saved = app.commit((draft) => {
      draft.bpLogs.push({
        id: makeId('bp'),
        date,
        systolic,
        diastolic,
        note,
      });
    });
    if (saved) app.toast('已记录血压');
  });
}

export function render(container, app) {
  const state = app.store.getState();
  const plan = app.data.plan;
  const today = toDateString();
  if (!viewMonth) {
    const now = new Date();
    viewMonth = { year: now.getFullYear(), month: now.getMonth() };
    selectedDate = today;
  }

  container.innerHTML = `
    <header class="screen-header records-header">
      <h1>记录</h1>
      <button type="button" class="btn secondary btn-small" data-open-settings>设置</button>
    </header>
    ${renderCalendarCard(state, plan, today)}
    ${renderCardioCard(state, today)}
    ${renderHistoryCard(state)}
    ${renderMeasurementCard(state, 'weight', today)}
    ${renderMeasurementCard(state, 'waist', today)}
    ${renderBpCard(state, today)}
    ${renderTrendCard(state, today)}
    ${renderBackupCard(state)}`;

  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!target?.closest) return;

    const calCell = target.closest('.cal-cell');
    if (calCell && container.contains(calCell)) {
      selectedDate = calCell.dataset.date;
      container.querySelectorAll('.cal-cell').forEach((cell) => {
        const isSelected = cell.dataset.date === selectedDate;
        cell.classList.toggle('is-selected', isSelected);
        cell.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
      const summary = container.querySelector('#day-summary');
      if (summary) summary.innerHTML = renderDaySummaryContent(app.store.getState(), plan, selectedDate);
      return;
    }

    const navButton = target.closest('[data-cal-nav]');
    if (navButton) {
      const next = new Date(viewMonth.year, viewMonth.month + Number(navButton.dataset.calNav), 1);
      viewMonth = { year: next.getFullYear(), month: next.getMonth() };
      selectedDate = null;
      app.refresh();
      return;
    }

    const settingsButton = target.closest('[data-open-settings]');
    if (settingsButton) {
      app.navigate('settings');
      return;
    }

    const backupButton = target.closest('[data-backup]');
    if (backupButton) {
      const action = backupButton.dataset.backup;
      if (action === 'export') exportBackup(app);
      else if (action === 'copy') copyBackup(app);
      else if (action === 'import') container.querySelector('[data-backup-file]')?.click();
      else if (action === 'paste') openPasteSheet(app);
      return;
    }

    const measureDelete = target.closest('[data-delete-measure]');
    if (measureDelete) {
      deleteMeasurement(app, measureDelete.dataset.deleteMeasure, measureDelete.dataset.id);
      return;
    }

    const bpDelete = target.closest('[data-delete-bp]');
    if (bpDelete) {
      deleteBp(app, bpDelete.dataset.deleteBp);
      return;
    }

    const sessionDelete = target.closest('[data-delete-session]');
    if (sessionDelete) {
      deleteSession(app, sessionDelete.dataset.deleteSession);
    }
  });

  container.querySelectorAll('form[data-measure-form]').forEach((form) => {
    bindMeasurementForm(form, app, form.dataset.measureForm);
  });
  const bpForm = container.querySelector('form[data-bp-form]');
  if (bpForm) bindBpForm(bpForm, app);

  const fileInput = container.querySelector('[data-backup-file]');
  if (fileInput) {
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        fileInput.value = '';
        inspectImportText(app, text);
      } catch {
        fileInput.value = '';
        app.showSheet({
          title: '无法读取文件',
          content: '<p>读取备份文件失败，当前数据未改动。</p>',
        });
      }
    });
  }
}
