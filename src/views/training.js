import { toDateString } from '../dates.js';
import { getDayPlan, getExercise, getProgramInfo } from '../schedule.js';
import { escapeHtml } from '../ui.js';
import { openExerciseDetail } from './exercise-detail.js';
import { beginCoreWorkout, beginStrengthWorkout } from './start-flow.js';

function latestWorkoutDate(state, workoutId) {
  let latest = null;
  for (const session of state.sessions ?? []) {
    if (session.type !== 'strength' || session.workoutId !== workoutId) continue;
    if (!session.date) continue;
    if (!latest || session.date > latest) latest = session.date;
  }
  return latest;
}

function renderWorkoutCard(state, workoutId, workout, day, active) {
  const isTodayWorkout = Boolean(
    day && day.kind === 'strength' && day.workoutId === workoutId,
  );
  const last = latestWorkoutDate(state, workoutId);
  const label = isTodayWorkout ? '开始' : '补练';
  return `
    <section class="card workout-card">
      <div class="workout-head">
        <div>
          <h2>${escapeHtml(workout.name)}</h2>
          <p class="muted">${escapeHtml(workout.exercises.length)} 个动作 · 约 60 分钟</p>
        </div>
        <span class="badge">${escapeHtml(workoutId)}</span>
      </div>
      <p class="muted">${last ? `最近完成：${escapeHtml(last)}` : '还没有完成记录'}</p>
      <button type="button" class="btn btn-block" data-start-workout="${escapeHtml(workoutId)}"${active ? '' : ' disabled'}>${label}</button>
    </section>`;
}

function renderLibraryGroup(plan, title, ids) {
  const rows = ids.map((id) => {
    const exercise = getExercise(plan, id);
    return `<li>
      <button type="button" class="library-row" data-exercise-id="${escapeHtml(id)}">
        <span>${escapeHtml(exercise?.name ?? id)}</span>
        <span class="muted">看要点/视频</span>
      </button>
    </li>`;
  }).join('');
  return `
    <div class="library-group">
      <h3>${escapeHtml(title)}</h3>
      <ul class="library-list">${rows}</ul>
    </div>`;
}

export function render(container, app) {
  const state = app.store.getState();
  const plan = app.data.plan;
  const today = toDateString();
  const info = getProgramInfo(plan, state.settings.startDate, today);
  const active = info.phase === 'active';
  const day = active ? getDayPlan(plan, state.settings.startDate, today).day : null;

  let weekText = '计划未开始';
  if (info.phase === 'complete') weekText = '8 周计划已完成';
  else if (active) weekText = `第 ${info.week} 周`;

  const workouts = Object.entries(plan.workouts)
    .map(([id, workout]) => renderWorkoutCard(state, id, workout, day, active))
    .join('');

  const coreNames = plan.core.exerciseIds
    .map((id) => getExercise(plan, id)?.name ?? id)
    .join('、');

  const library = [
    renderLibraryGroup(plan, '力量 A', plan.workouts.A.exercises),
    renderLibraryGroup(plan, '力量 B', plan.workouts.B.exercises),
    renderLibraryGroup(plan, '力量 C', plan.workouts.C.exercises),
    renderLibraryGroup(plan, '居家核心', plan.core.exerciseIds),
  ].join('');

  container.innerHTML = `
    <header class="screen-header">
      <p class="muted">${escapeHtml(weekText)}</p>
      <h1>训练</h1>
    </header>
    ${active ? '' : '<section class="card"><p>当前不在 8 周计划内，调整开始日期后才能开始训练</p></section>'}
    <div class="workout-list">${workouts}</div>
    <p class="muted">补练不改变本周课表。</p>
    <section class="card workout-card">
      <h2>居家核心</h2>
      <p>${escapeHtml(coreNames)}</p>
      <p class="muted">可单独做，不计入 A/B/C。</p>
      <button type="button" class="btn btn-block" data-start-core${active ? '' : ' disabled'}>开始核心</button>
    </section>
    <section class="card">
      <h2>动作库</h2>
      ${library}
    </section>`;

  container.querySelectorAll('[data-start-workout]').forEach((button) => {
    button.addEventListener('click', () => {
      beginStrengthWorkout(app, { workoutId: button.dataset.startWorkout });
    });
  });
  const coreButton = container.querySelector('[data-start-core]');
  if (coreButton) {
    coreButton.addEventListener('click', () => {
      beginCoreWorkout(app);
    });
  }
  container.querySelectorAll('[data-exercise-id]').forEach((button) => {
    button.addEventListener('click', () => {
      openExerciseDetail(app, button.dataset.exerciseId);
    });
  });
}
