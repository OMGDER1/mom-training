import { formatChineseDate, toDateString } from '../dates.js';
import { dayTotals } from '../diet.js';
import { getCheckinForDisplay, saveCheckin } from '../checkins.js';
import {
  getDayPlan, getExercise, getProgramInfo, getWorkout, targetSets,
} from '../schedule.js';
import { escapeHtml } from '../ui.js';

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
  } else {
    headerTitle = `第 ${info.week} 周 · ${formatChineseDate(today)} · ${today}`;
  }

  const parts = [
    `<header class="screen-header">
      <p class="muted">${nickname}，你好</p>
      <h1>${escapeHtml(headerTitle)}</h1>
    </header>`,
  ];

  if (info.phase === 'before' || info.phase === 'unset') {
    parts.push(renderBefore(plan, startDate, info));
  } else if (info.phase === 'complete') {
    parts.push(renderComplete(plan));
  } else {
    const day = getDayPlan(plan, startDate, today).day;
    parts.push(renderPlanCard(plan, day, info.week));
    parts.push(renderSafetyCard(plan, day));
    parts.push(renderNutritionCard(state, today));
    parts.push(renderCheckinCard(state, plan, today));
  }

  container.innerHTML = parts.join('');

  if (info.phase === 'active') {
    bindCheckin(container, app, today);
  }
}
