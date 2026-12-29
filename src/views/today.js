import { addDays, formatChineseDate, toDateString } from '../dates.js';
import { dayTotals } from '../diet.js';
import { getCheckinForDisplay, saveCheckin } from '../checkins.js';
import {
  getDayPlan, getExercise, getProgramInfo, getWorkout, targetSets,
} from '../schedule.js';
import { escapeHtml } from '../ui.js';
import { hasRegisteredStrength } from '../workout.js';
import { beginCoreWorkout, beginStrengthWorkout } from './start-flow.js';
import { openStretchSheet, openWalkSheet, saveRestCheckin } from './quick-actions.js';

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const CHECKIN_FIELDS = [
  { key: 'training', label: '训练' },
  { key: 'core', label: '核心' },
  { key: 'cardio', label: '有氧' },
  { key: 'diet', label: '饮食' },
  { key: 'isRest', label: '休息日' },
];

function percent(value, target) {
  if (!(target > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((value / target) * 100)));
}

function renderBefore(plan, startDate, info) {
  const preview = plan.days.map((day, index) => `
    <li>
      <span class="day-name">${WEEKDAY_LABELS[index] ?? ''}</span>
      <div>
        <strong>${escapeHtml(day.label)}</strong>
        <p class="muted">${escapeHtml(day.detail)}</p>
      </div>
    </li>`).join('');
  return `
    <section class="card">
      <h2>计划还没开始</h2>
      <p>开始日期：${escapeHtml(startDate ?? '未设置')}${startDate ? `（${escapeHtml(formatChineseDate(startDate))}）` : ''}</p>
      <p>${info.phase === 'before' ? `还有 <strong>${info.daysUntil}</strong> 天开始。` : '请先设置开始日期。'}</p>
    </section>
    <section class="card">
      <h2>7 天计划预览</h2>
      <ul class="day-preview">${preview}</ul>
    </section>`;
}

function renderComplete(plan) {
  const review = plan.planNotes?.eightWeekReview
    ?? '8 周后复评体重、腰围、感受和力量变化，再决定下一阶段重点。';
  return `
    <section class="card">
      <h2>8 周计划已完成</h2>
      <p>${escapeHtml(review)}</p>
      <p class="muted">复评体重、腰围和自己的感受，再决定下一阶段重点。App 不会自动开始新的周期。</p>
      <div class="btn-row">
        <button type="button" class="btn" data-today-action="record-measures">记录体重/腰围</button>
        <button type="button" class="btn secondary" data-today-action="view-history">查看训练记录</button>
      </div>
    </section>`;
}

function renderPlanCard(plan, day, week) {
  if (day.kind === 'strength') {
    const workout = getWorkout(plan, day.workoutId);
    const exercises = workout.exercises.map((exerciseId) => {
      const exercise = getExercise(plan, exerciseId);
      const sets = targetSets(exercise, week);
      const perSide = exercise.perSide ? '，每侧' : '';
      return `<li>
        <strong>${escapeHtml(exercise.name)}</strong>
        <span class="muted">${sets} 组 × ${escapeHtml(String(exercise.reps))}${perSide}</span>
        <p class="muted">${escapeHtml(exercise.cues)}</p>
      </li>`;
    }).join('');
    return `
      <section class="card">
        <h2>${escapeHtml(workout.name)}</h2>
        <p>${escapeHtml(day.label)} · ${escapeHtml(day.detail)}</p>
        <ol class="exercise-list">${exercises}</ol>
      </section>`;
  }
  return `
    <section class="card">
      <h2>${escapeHtml(day.label)}</h2>
      <p>${escapeHtml(day.detail)}</p>
    </section>`;
}

function renderSafetyCard(plan, day) {
  const safety = plan.safety ?? {};
  const lead = day.kind === 'strength'
    ? '力量训练前先确认血压和身体状态。'
    : '开始活动前先确认血压和身体状态；今天不舒服就休息，不勉强。';
  const lines = [safety.bpBlock, safety.symptoms, safety.breathing]
    .filter(Boolean)
    .map((line) => `<p class="muted">${escapeHtml(line)}</p>`)
    .join('');
  return `
    <section class="card safety-card">
      <h2>安全提示</h2>
      <p>${escapeHtml(lead)}</p>
      ${lines}
    </section>`;
}

function renderNutritionCard(state, today) {
  const totals = dayTotals(state, today);
  const kcalPct = percent(totals.kcal, state.settings.kcalTarget);
  const proteinPct = percent(totals.protein, state.settings.proteinTarget);
  return `
    <section class="card">
      <h2>今日营养</h2>
      <div class="nutrient">
        <div class="nutrient-head">
          <span>热量</span>
          <span>${escapeHtml(totals.kcal)} / ${escapeHtml(state.settings.kcalTarget)} 千卡</span>
        </div>
        <div class="progress" role="progressbar" aria-label="今日热量" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${kcalPct}">
          <span style="width: ${kcalPct}%"></span>
        </div>
      </div>
      <div class="nutrient">
        <div class="nutrient-head">
          <span>蛋白质</span>
          <span>${escapeHtml(totals.protein)} / ${escapeHtml(state.settings.proteinTarget)} 克</span>
        </div>
        <div class="progress" role="progressbar" aria-label="今日蛋白质" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${proteinPct}">
          <span style="width: ${proteinPct}%"></span>
        </div>
      </div>
      <button type="button" class="btn btn-block" data-today-action="diet" style="margin-top: 14px;">记录饮食</button>
    </section>`;
}

function renderCheckinCard(state, plan, today) {
  const display = getCheckinForDisplay(state, plan, today);
  const boxes = CHECKIN_FIELDS.map((field) => `
    <label>
      <input type="checkbox" name="${field.key}"${display[field.key] ? ' checked' : ''}>
      <span>${field.label}</span>
    </label>`).join('');
  return `
    <section class="card">
      <h2>每日打卡</h2>
      <p class="muted">按今天的实际情况勾选，休息日也请打个卡。</p>
      <form id="checkin-form" autocomplete="off">
        <div class="check-grid">${boxes}</div>
        <button type="submit" class="btn btn-block" id="checkin-btn">${display.isRest ? '休息打卡' : '今日打卡'}</button>
      </form>
    </section>`;
}

function renderDraftCard() {
  return `
    <section class="card today-actions">
      <p><strong>有未完成草稿</strong></p>
      <button type="button" class="btn btn-block" data-today-action="continue-session">继续训练</button>
    </section>`;
}

function renderActionCard(state, day, today) {
  if (!day) return '';
  const hasDraft = Boolean(state.activeSession);
  const parts = [];
  if (day.kind === 'strength') {
    if (!hasDraft) {
      parts.push(`<button type="button" class="btn btn-block" data-today-action="start-strength" data-workout-id="${escapeHtml(day.workoutId)}">开始训练</button>`);
    }
    if (hasRegisteredStrength(state, addDays(today, -1))) {
      parts.push('<p class="muted">昨天已练力量，今天连续两天会有点累；以身体状态为准。</p>');
    }
    parts.push('<p class="muted">开始前会先确认血压和身体状态。</p>');
  } else if (day.kind === 'walk') {
    parts.push('<button type="button" class="btn btn-block" data-today-action="walk">记录快走</button>');
    parts.push('<p class="muted">快走以能说话的强度为准。</p>');
  } else if (day.kind === 'rest') {
    parts.push(`<div class="btn-row">
      <button type="button" class="btn" data-today-action="rest-checkin">休息打卡</button>
      <button type="button" class="btn" data-today-action="core">居家核心</button>
      <button type="button" class="btn secondary" data-today-action="stretch">拉伸</button>
    </div>`);
  }
  if (parts.length === 0) return '';
  return `
    <section class="card today-actions">
      <h2>今日训练</h2>
      ${parts.join('')}
    </section>`;
}

function bindTodayActions(container, app, today) {
  container.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-today-action]');
    if (!button) return;
    const action = button.dataset.todayAction;
    if (action === 'continue-session') {
      app.navigate('session');
    } else if (action === 'start-strength') {
      beginStrengthWorkout(app, { workoutId: button.dataset.workoutId });
    } else if (action === 'walk') {
      openWalkSheet(app, { date: today });
    } else if (action === 'rest-checkin') {
      saveRestCheckin(app, today);
    } else if (action === 'core') {
      beginCoreWorkout(app, { date: today });
    } else if (action === 'stretch') {
      openStretchSheet(app);
    } else if (action === 'diet') {
      app.navigate('diet');
    } else if (action === 'record-measures' || action === 'view-history') {
      app.navigate('records');
    }
  });
}

function bindCheckin(container, app, today) {
  const form = container.querySelector('#checkin-form');
  if (!form) return;
  const button = container.querySelector('#checkin-btn');
  const restBox = form.querySelector('input[name="isRest"]');
  const syncButton = () => {
    button.textContent = restBox.checked ? '休息打卡' : '今日打卡';
  };
  restBox.addEventListener('change', syncButton);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = {
      training: form.querySelector('input[name="training"]').checked,
      core: form.querySelector('input[name="core"]').checked,
      cardio: form.querySelector('input[name="cardio"]').checked,
      diet: form.querySelector('input[name="diet"]').checked,
      isRest: restBox.checked,
    };
    const saved = app.commit((draft) => {
      const next = saveCheckin(draft, today, fields, new Date().toISOString());
      draft.checkins = next.checkins;
    });
    if (saved) app.toast('已保存');
  });
}

export function render(container, app) {
  const state = app.store.getState();
  const plan = app.data.plan;
  const today = toDateString();
  const startDate = state.settings.startDate;
  const info = getProgramInfo(plan, startDate, today);
  const nickname = escapeHtml(state.settings.nickname || '妈妈');

  let headerTitle;
  if (info.phase === 'before' || info.phase === 'unset') {
    headerTitle = `未开始 · ${formatChineseDate(today)} · ${today}`;
  } else if (info.phase === 'complete') {
    headerTitle = `8 周计划已完成 · ${formatChineseDate(today)} · ${today}`;
  } else {
    headerTitle = `第 ${info.week} 周 · ${formatChineseDate(today)} · ${today}`;
  }

  const parts = [
    `<header class="screen-header">
      <p class="muted">${nickname}，你好</p>
      <h1>${escapeHtml(headerTitle)}</h1>
    </header>`,
  ];

  if (state.activeSession) parts.push(renderDraftCard());

  if (info.phase === 'before' || info.phase === 'unset') {
    parts.push(renderBefore(plan, startDate, info));
  } else if (info.phase === 'complete') {
    parts.push(renderComplete(plan));
  } else {
    const day = getDayPlan(plan, startDate, today).day;
    parts.push(renderPlanCard(plan, day, info.week));
    parts.push(renderActionCard(state, day, today));
    parts.push(renderSafetyCard(plan, day));
    parts.push(renderNutritionCard(state, today));
    parts.push(renderCheckinCard(state, plan, today));
  }

  container.innerHTML = parts.join('');

  if (state.activeSession || info.phase === 'active' || info.phase === 'complete') {
    bindTodayActions(container, app, today);
  }
  if (info.phase === 'active') {
    bindCheckin(container, app, today);
  }
}
