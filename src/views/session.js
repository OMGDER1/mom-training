import { formatChineseDate } from '../dates.js';
import { maxCoreCount } from '../schedule.js';
import { escapeHtml } from '../ui.js';
import {
  enterCardioStep,
  finishSession,
  isCoreDone,
  isStrengthDone,
  markSetComplete,
  restRemainingSeconds,
} from '../workout.js';
import { openExerciseDetail } from './exercise-detail.js';

const STEP_LABELS = {
  warmup: '热身',
  strength: '力量',
  core: '核心',
  cardio: '有氧',
  stretch: '拉伸',
  summary: '总结',
};
const STRENGTH_STEPS = ['warmup', 'strength', 'core', 'cardio', 'stretch', 'summary'];
const CORE_STEPS = ['core', 'summary'];
const FEELINGS = ['轻松', '刚好', '有点累', '很累'];
export const STOP_GUIDANCE = '出现胸痛、头晕、心慌、异常气短等情况，立即停止、联系家人，必要时就医。';

function stepsFor(session) {
  return session.type === 'core' ? CORE_STEPS : STRENGTH_STEPS;
}

function formatRest(endsAt, nowMs = Date.now()) {
  const remaining = restRemainingSeconds(endsAt, nowMs);
  if (remaining <= 0) return '休息结束';
  const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
  const seconds = String(remaining % 60).padStart(2, '0');
  return `休息中 ${minutes}:${seconds}`;
}

function findExercise(draft, exerciseId) {
  return [...(draft.exercises ?? []), ...(draft.coreExercises ?? [])]
    .find((item) => item.id === exerciseId);
}

function parseNumber(value) {
  const text = String(value ?? '').trim();
  if (text === '') return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function parseCardio(value) {
  const number = parseNumber(value);
  if (number === null) return null;
  return Math.max(0, Math.min(180, number));
}

function repsText(exercise) {
  let text = String(exercise.reps ?? '');
  if (exercise.perSide) {
    text = text.replace(/\s*\/\s*侧\s*$/, '');
    if (!text.includes('每侧')) text += '，每侧';
  }
  if (exercise.type === 'time') {
    if (!text.includes('秒')) text += ' 秒';
  } else if (!text.includes('次')) {
    text += ' 次';
  }
  return text;
}

function targetText(exercise) {
  return `${exercise.targetSets} 组 × ${repsText(exercise)}`;
}

function renderSetRow(exercise, set, setIndex) {
  const isTime = exercise.type === 'time';
  const id = escapeHtml(exercise.id);
  const name = escapeHtml(exercise.name);
  const weightInput = isTime ? '' : `
      <input class="num-input" type="number" inputmode="decimal" min="0" step="any"
        placeholder="自重" aria-label="${name} 第 ${setIndex + 1} 组重量"
        data-ex-id="${id}" data-set-index="${setIndex}" data-field="weight"
        value="${escapeHtml(set.weight ?? '')}">`;
  const repsInput = `
      <input class="num-input" type="number" inputmode="${isTime ? 'numeric' : 'decimal'}"
        min="0" step="${isTime ? '1' : 'any'}" placeholder="${isTime ? '秒' : '次数'}"
        aria-label="${name} 第 ${setIndex + 1} 组${isTime ? '秒数' : '次数'}"
        data-ex-id="${id}" data-set-index="${setIndex}" data-field="reps"
        value="${escapeHtml(set.reps ?? '')}">`;
  const completed = Boolean(set.completed);
  return `
    <div class="set-row${completed ? ' done' : ''}">
      <span class="set-index">第 ${setIndex + 1} 组</span>
      <div class="set-fields">${weightInput}${repsInput}</div>
      <button type="button" class="btn set-done" data-action="complete-set" data-ex-id="${id}" data-set-index="${setIndex}"${completed ? ' disabled' : ''}>${completed ? '已完成' : '完成'}</button>
    </div>`;
}

function hasReference(exercise) {
  const sets = exercise.sets ?? [];
  const first = sets[0];
  if (!first || first.completed) return false;
  if (first.weight == null && first.reps == null) return false;
  // 新建会话会把上次完成的重量/次数预填到每一组；用户改动后就不再提示。
  return sets.every((set) => (
    !set.completed && set.weight === first.weight && set.reps === first.reps
  ));
}

function exerciseBody(exercise) {
  const sets = exercise.sets ?? [];
  const cues = exercise.cues
    ? `<details class="cues"><summary>动作要点</summary><p>${escapeHtml(exercise.cues)}</p></details>`
    : '';
  const videoButton = `<button type="button" class="btn secondary btn-small" data-action="video" data-exercise-id="${escapeHtml(exercise.id)}">看视频</button>`;
  const setList = `<div class="set-list">${sets
    .map((set, index) => renderSetRow(exercise, set, index))
    .join('')}</div>`;
  const addButton = `<button type="button" class="btn secondary btn-block" data-action="add-set" data-ex-id="${escapeHtml(exercise.id)}">加一组</button>`;
  return `${cues}<div class="btn-row">${videoButton}</div>${setList}${addButton}`;
}

function renderExerciseCard(exercise) {
  const reference = hasReference(exercise);
  return `
    <section class="card exercise-card">
      <div class="exercise-head">
        <div>
          <h3>${escapeHtml(exercise.name)}</h3>
          <p class="muted">${escapeHtml(targetText(exercise))}</p>
        </div>
        ${reference ? '<span class="badge">参考上次</span>' : ''}
      </div>
      ${exerciseBody(exercise)}
    </section>`;
}

function renderCoreCard(exercise) {
  const selected = Boolean(exercise.selected);
  const reference = hasReference(exercise);
  return `
    <section class="card exercise-card core-card${selected ? '' : ' unselected'}">
      <label class="core-select">
        <input type="checkbox" data-core-select="${escapeHtml(exercise.id)}"${selected ? ' checked' : ''}>
        <span><strong>${escapeHtml(exercise.name)}</strong></span>
      </label>
      <p class="muted">${escapeHtml(targetText(exercise))}${selected ? '' : ' · 未选中'}${reference ? ' <span class="badge">参考上次</span>' : ''}</p>
      ${selected ? exerciseBody(exercise) : ''}
    </section>`;
}

function groupStats(exercises) {
  let done = 0;
  let planned = 0;
  for (const exercise of exercises) {
    const target = Math.max(0, exercise.targetSets ?? 0);
    planned += target;
    done += (exercise.sets ?? []).slice(0, target).filter((set) => set.completed).length;
  }
  return { done, planned };
}

function durationText(startedAt) {
  const start = Date.parse(startedAt ?? '');
  if (!Number.isFinite(start)) return '不到 1 分钟';
  const minutes = Math.max(0, Math.round((Date.now() - start) / 60000));
  return minutes < 1 ? '不到 1 分钟' : `${minutes} 分钟`;
}

function renderWarmupStep(draft, plan) {
  const items = (plan.warmup ?? []).map((item, index) => {
    const done = Boolean(draft.warmupDone?.[index]);
    return `<label class="check-row">
      <input type="checkbox" data-warmup-index="${index}"${done ? ' checked' : ''}>
      <span>${escapeHtml(item)}</span>
    </label>`;
  }).join('');
  return `
    <section class="card">
      <h2>热身</h2>
      <p class="muted">做完整套热身再开始力量；只勾选也可以继续。</p>
      <div class="check-list">${items}</div>
    </section>
    <button type="button" class="btn btn-block" data-action="next-step" data-next="strength">热身完成，开始力量</button>`;
}

function renderStrengthStep(draft) {
  const cards = (draft.exercises ?? []).map(renderExerciseCard).join('');
  return `
    <div class="stack">${cards}</div>
    <button type="button" class="btn btn-block" data-action="next-step" data-next="core">下一步：核心</button>`;
}

function renderCoreStep(draft) {
  const cards = (draft.coreExercises ?? [])
    .map((exercise) => renderCoreCard(exercise))
    .join('');
  const nextStep = draft.type === 'core' ? 'summary' : 'cardio';
  const nextLabel = draft.type === 'core' ? '下一步：总结' : '下一步：有氧';
  return `
    <p class="muted">本周最多选 ${maxCoreCount(draft.week)} 个核心动作，至少保留 1 个。</p>
    <div class="stack">${cards}</div>
    <button type="button" class="btn btn-block" data-action="next-step" data-next="${nextStep}">${nextLabel}</button>`;
}

function renderCardioStep(draft) {
  const value = draft.cardioMinutes == null ? '' : draft.cardioMinutes;
  return `
    <section class="card">
      <h2>有氧</h2>
      <p class="muted">轻松的有氧，以能说话的程度为准；可以填 0。</p>
      <div class="field">
        <label for="cardio-input">有氧分钟</label>
        <input id="cardio-input" type="number" inputmode="numeric" min="0" max="180" step="1" value="${escapeHtml(value)}">
      </div>
    </section>
    <button type="button" class="btn btn-block" data-action="next-step" data-next="stretch">下一步：拉伸</button>`;
}

function renderStretchStep(draft, plan) {
  const items = (plan.stretch ?? []).map((item, index) => {
    const done = Boolean(draft.stretchDone?.[index]);
    return `<label class="check-row">
      <input type="checkbox" data-stretch-index="${index}"${done ? ' checked' : ''}>
      <span>${escapeHtml(item)}</span>
    </label>`;
  }).join('');
  return `
    <section class="card">
      <h2>拉伸</h2>
      <p class="muted">每个动作 20–30 秒，不痛为准。</p>
      <div class="check-list">${items}</div>
    </section>
    <button type="button" class="btn btn-block" data-action="next-step" data-next="summary">完成并总结</button>`;
}

function renderSummaryStep(draft) {
  const coreChosen = (draft.coreExercises ?? []).filter((exercise) => exercise.selected);
  const strengthStats = groupStats(draft.type === 'strength' ? (draft.exercises ?? []) : []);
  const coreStats = groupStats(coreChosen);
  const coreDone = isCoreDone(draft);
  const strengthDone = isStrengthDone(draft);
  const cardioText = draft.cardioMinutes == null
    ? '未记录'
    : `${escapeHtml(draft.cardioMinutes)} 分钟`;
  const selectedNames = coreChosen.map((exercise) => exercise.name).join('、') || '未选择';
  const lines = [];
  if (draft.type === 'strength') {
    lines.push(`力量完成组数：${strengthStats.done} / ${strengthStats.planned}（${strengthDone ? '已达标' : '未全部完成'}）`);
  }
  lines.push(`核心完成组数：${coreStats.done} / ${coreStats.planned}（${coreDone ? '已达标' : '未全部完成'}）`);
  lines.push(`核心选中动作：${escapeHtml(selectedNames)}`);
  lines.push(`有氧：${cardioText}`);
  const feelings = FEELINGS.map((item) => `
    <label class="choice">
      <input type="radio" name="feeling" value="${item}"${draft.feeling === item ? ' checked' : ''}>
      <span>${item}</span>
    </label>`).join('');
  return `
    <section class="card summary-card">
      <h2>${escapeHtml(draft.name)}</h2>
      <p class="muted">${escapeHtml(formatChineseDate(draft.date))} · 用时 ${escapeHtml(durationText(draft.startedAt))}</p>
      <ul class="summary-list">${lines.map((line) => `<li>${line}</li>`).join('')}</ul>
      <p class="muted">提前结束也可以：未完成的组会保留为未完成，不阻塞保存。</p>
    </section>
    <section class="card">
      <h2>今天的感受</h2>
      <div class="feeling-grid" role="radiogroup" aria-label="训练感受">${feelings}</div>
      <div class="field">
        <label for="session-notes">备注（可选）</label>
        <textarea id="session-notes" class="session-notes" maxlength="500" placeholder="比如：今天膝盖有点紧">${escapeHtml(draft.notes ?? '')}</textarea>
      </div>
      <button type="button" class="btn btn-block" data-action="save-session">保存训练</button>
    </section>`;
}

function renderStepContent(draft, plan, step) {
  if (step === 'warmup') return renderWarmupStep(draft, plan);
  if (step === 'strength') return renderStrengthStep(draft);
  if (step === 'core') return renderCoreStep(draft);
  if (step === 'cardio') return renderCardioStep(draft);
  if (step === 'stretch') return renderStretchStep(draft, plan);
  if (step === 'summary') return renderSummaryStep(draft);
  return '';
}

function renderStepBar(draft, step) {
  const steps = stepsFor(draft);
  return `<ol class="step-bar" aria-label="训练步骤">${steps.map((item) => `
    <li class="step-chip${item === step ? ' current' : ''}"${item === step ? ' aria-current="step"' : ''}>${STEP_LABELS[item] ?? item}</li>`).join('')}</ol>`;
}

function renderRestText(draft) {
  return `<div class="rest-bar">
    <strong class="rest-text">${escapeHtml(formatRest(draft.restEndsAt))}</strong>
    <div class="rest-actions">
      <button type="button" class="btn secondary btn-small" data-action="rest-add" data-seconds="15">+15秒</button>
      <button type="button" class="btn secondary btn-small" data-action="rest-add" data-seconds="30">+30秒</button>
      <button type="button" class="btn secondary btn-small" data-action="rest-skip">跳过</button>
    </div>
  </div>`;
}

export function renderStopSheetContent() {
  return `
    <p class="safety-line session-stop-guidance" role="note">${escapeHtml(STOP_GUIDANCE)}</p>
    <p>现在要做什么？</p>
    <div class="sheet-stack">
      <button type="button" class="btn btn-block" data-stop="summary">结束并保存</button>
      <button type="button" class="btn secondary btn-block" data-stop="keep">保留草稿，退出</button>
      <button type="button" class="btn danger btn-block" data-stop="discard">放弃本次训练</button>
      <button type="button" class="btn secondary btn-block" data-stop="continue">继续训练</button>
    </div>`;
}

function renderEmpty(container, app) {
  container.innerHTML = `
    <header class="screen-header">
      <p class="muted">训练进行中</p>
      <h1>没有进行中的训练</h1>
    </header>
    <section class="card">
      <p>可以先到训练页选择一节课程，或继续未完成的草稿。</p>
      <button type="button" class="btn btn-block" data-action="go-training">去训练页</button>
    </section>`;
  container.querySelector('[data-action="go-training"]').addEventListener('click', () => {
    app.navigate('training');
  });
}

export function render(container, app) {
  const state = app.store.getState();
  if (!state.activeSession) {
    renderEmpty(container, app);
    return () => {};
  }

  const plan = app.data.plan;
  let draft = structuredClone(state.activeSession);
  let restTimer = null;

  const initialStep = stepsFor(draft).includes(draft.step) ? draft.step : stepsFor(draft)[0];
  container.innerHTML = `
    <header class="session-top">
      <div class="session-top-text">
        <h1>${escapeHtml(draft.name)}</h1>
        <p class="muted">${escapeHtml(formatChineseDate(draft.date))} · ${escapeHtml(draft.date)} · 第 ${escapeHtml(draft.week)} 周</p>
      </div>
      <button type="button" class="btn secondary stop-btn" data-action="stop">停止训练</button>
    </header>
    <p class="safety-line session-stop-guidance" role="note">${escapeHtml(STOP_GUIDANCE)}</p>
    ${renderStepBar(draft, initialStep)}
    ${draft.restEndsAt ? renderRestText(draft) : ''}
    <div class="session-step">${renderStepContent(draft, plan, initialStep)}</div>`;

  function writeSetInput(input) {
    const exercise = findExercise(draft, input.dataset.exId);
    const set = exercise?.sets?.[Number(input.dataset.setIndex)];
    const field = input.dataset.field;
    if (!set || (field !== 'weight' && field !== 'reps')) return;
    set[field] = parseNumber(input.value);
  }

  function flushInputs() {
    container.querySelectorAll('input[data-ex-id]').forEach(writeSetInput);
    const cardioInput = container.querySelector('#cardio-input');
    if (cardioInput) draft.cardioMinutes = parseCardio(cardioInput.value);
    const notes = container.querySelector('#session-notes');
    if (notes) draft.notes = notes.value;
    const feeling = container.querySelector('input[name="feeling"]:checked');
    if (feeling) draft.feeling = feeling.value;
  }

  function saveDraft() {
    return app.persistActiveSession(draft);
  }

  function goToStep(step) {
    const previous = draft;
    flushInputs();
    draft = step === 'cardio' && draft.type === 'strength'
      ? enterCardioStep(draft, plan)
      : { ...draft, step };
    if (!saveDraft()) {
      draft = previous;
      return;
    }
    app.refresh();
  }

  function openStopSheet() {
    app.showSheet({
      title: '训练进行中',
      content: renderStopSheetContent(),
      onMount(body, close) {
        body.querySelector('[data-stop="summary"]').addEventListener('click', () => {
          close();
          goToStep('summary');
        });
        body.querySelector('[data-stop="keep"]').addEventListener('click', () => {
          close();
          flushInputs();
          if (saveDraft()) app.navigate('training');
        });
        body.querySelector('[data-stop="discard"]').addEventListener('click', () => {
          close();
          app.confirm({
            title: '放弃本次训练？',
            message: '已填写的组数不会保存。',
            confirmText: '放弃',
            cancelText: '继续训练',
            danger: true,
          }).then((confirmed) => {
            if (!confirmed) return;
            const cleared = app.commit((next) => {
              next.activeSession = null;
            });
            if (cleared) app.navigate('training');
          });
        });
        body.querySelector('[data-stop="continue"]').addEventListener('click', () => close());
      },
    });
  }

  container.addEventListener('input', (event) => {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('input[data-ex-id]')) {
      writeSetInput(target);
      saveDraft();
    } else if (target.id === 'cardio-input') {
      draft.cardioMinutes = parseCardio(target.value);
      saveDraft();
    } else if (target.id === 'session-notes') {
      draft.notes = target.value;
      saveDraft();
    }
  });

  container.addEventListener('change', (event) => {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('input[data-ex-id]')) {
      writeSetInput(target);
      saveDraft();
      return;
    }
    if (target.matches('[data-core-select]')) {
      const exerciseId = target.dataset.coreSelect;
      const exercise = (draft.coreExercises ?? []).find((item) => item.id === exerciseId);
      if (!exercise) return;
      const previous = Boolean(exercise.selected);
      const next = Boolean(target.checked);
      if (previous === next) return;
      const selectedCount = (draft.coreExercises ?? [])
        .filter((item) => item.selected).length;
      const limit = maxCoreCount(draft.week);
      if (next && selectedCount >= limit) {
        target.checked = false;
        app.toast(`这周最多选 ${limit} 个核心动作`);
        return;
      }
      if (!next && selectedCount <= 1) {
        target.checked = true;
        app.toast('至少要保留 1 个核心动作');
        return;
      }
      exercise.selected = next;
      if (!saveDraft()) {
        exercise.selected = previous;
        target.checked = previous;
        return;
      }
      app.refresh();
      return;
    }
    if (target.matches('[data-warmup-index]')) {
      const index = Number(target.dataset.warmupIndex);
      if (!Array.isArray(draft.warmupDone)) draft.warmupDone = [];
      const previous = draft.warmupDone[index];
      draft.warmupDone[index] = Boolean(target.checked);
      if (!saveDraft()) {
        draft.warmupDone[index] = previous;
        target.checked = Boolean(previous);
      }
      return;
    }
    if (target.matches('[data-stretch-index]')) {
      const index = Number(target.dataset.stretchIndex);
      if (!Array.isArray(draft.stretchDone)) draft.stretchDone = [];
      const previous = draft.stretchDone[index];
      draft.stretchDone[index] = Boolean(target.checked);
      if (!saveDraft()) {
        draft.stretchDone[index] = previous;
        target.checked = Boolean(previous);
      }
      return;
    }
    if (target.matches('input[name="feeling"]')) {
      draft.feeling = target.value;
      saveDraft();
    }
  });

  container.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-action]');
    if (!button || !container.contains(button)) return;
    const action = button.dataset.action;

    if (action === 'stop') {
      openStopSheet();
      return;
    }
    if (action === 'video') {
      openExerciseDetail(app, button.dataset.exerciseId);
      return;
    }
    if (action === 'complete-set') {
      const previous = draft;
      flushInputs();
      let next;
      try {
        next = markSetComplete(previous, button.dataset.exId, Number(button.dataset.setIndex), new Date().toISOString());
      } catch {
        app.toast('找不到这一组');
        return;
      }
      draft = next;
      if (!saveDraft()) {
        draft = previous;
        return;
      }
      app.refresh();
      return;
    }
    if (action === 'add-set') {
      flushInputs();
      const exercise = findExercise(draft, button.dataset.exId);
      if (!exercise) return;
      const last = exercise.sets[exercise.sets.length - 1];
      exercise.sets.push({
        weight: last?.weight ?? null,
        reps: last?.reps ?? null,
        completed: false,
        completedAt: null,
      });
      if (!saveDraft()) {
        exercise.sets.pop();
        return;
      }
      app.refresh();
      return;
    }
    if (action === 'next-step') {
      goToStep(button.dataset.next);
      return;
    }
    if (action === 'rest-add') {
      flushInputs();
      const seconds = Number(button.dataset.seconds) || 0;
      const previousEndsAt = draft.restEndsAt;
      const parsed = Date.parse(draft.restEndsAt ?? '');
      const base = Math.max(Date.now(), Number.isFinite(parsed) ? parsed : 0);
      draft.restEndsAt = new Date(base + seconds * 1000).toISOString();
      if (!saveDraft()) {
        draft.restEndsAt = previousEndsAt;
        return;
      }
      app.refresh();
      return;
    }
    if (action === 'rest-skip') {
      flushInputs();
      const previousEndsAt = draft.restEndsAt;
      draft.restEndsAt = null;
      if (!saveDraft()) {
        draft.restEndsAt = previousEndsAt;
        return;
      }
      app.refresh();
      return;
    }
    if (action === 'save-session') {
      flushInputs();
      const finished = finishSession(draft, {
        feeling: draft.feeling,
        notes: draft.notes,
        nowIso: new Date().toISOString(),
      });
      const saved = app.commit((next) => {
        next.sessions.push(finished);
        next.activeSession = null;
      });
      if (saved) {
        app.navigate('training');
        app.toast('训练已保存');
      }
    }
  });

  if (draft.restEndsAt) {
    const restText = container.querySelector('.rest-text');
    const endsAt = draft.restEndsAt;
    const update = () => {
      if (!restText || !restText.isConnected) return;
      const text = formatRest(endsAt);
      if (restText.textContent !== text) restText.textContent = text;
    };
    update();
    restTimer = setInterval(update, 250);
  }

  return () => {
    if (restTimer) {
      clearInterval(restTimer);
      restTimer = null;
    }
  };
}
