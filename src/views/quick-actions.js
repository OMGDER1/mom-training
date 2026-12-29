import { toDateString } from '../dates.js';
import { getCheckinForDisplay, saveCheckin } from '../checkins.js';
import { makeId } from '../ids.js';
import { escapeHtml } from '../ui.js';
import { hasSevereBp } from '../workout.js';

const SAFETY_FALLBACK = '出现胸痛、胸闷、头晕、眼前发黑、异常气短、心悸、冷汗或关节剧痛时立即停止，必要时就医。';
const HIGH_BP_REMINDER = '今天已记录到 160/100 mmHg 或更高的血压：先休息，别急着活动；如医生另有安排，按医生意见。';

function safetyHint(app) {
  return app.data?.plan?.safety?.symptoms || SAFETY_FALLBACK;
}

export function openWalkSheet(app, { date = toDateString(new Date()), defaultMinutes = 25 } = {}) {
  const initialMinutes = Number.isFinite(defaultMinutes) ? defaultMinutes : 25;
  const severeBp = hasSevereBp(app.store.getState(), date);
  app.showSheet({
    title: '记录快走',
    content: `
      <form id="walk-form" autocomplete="off" novalidate>
        <p class="muted">日期：${escapeHtml(date)}</p>
        <p class="safety-line" role="note">${escapeHtml(safetyHint(app))}</p>
        ${severeBp ? `<p class="safety-line safety-bp" role="note">${escapeHtml(HIGH_BP_REMINDER)}</p>` : ''}
        <div class="field">
          <label for="walk-minutes">分钟数（必填）</label>
          <input id="walk-minutes" name="minutes" type="number" inputmode="numeric" min="1" max="300" step="1" value="${escapeHtml(initialMinutes)}" required>
        </div>
        <div class="field">
          <label for="walk-note">备注（可选）</label>
          <input id="walk-note" name="note" type="text" maxlength="100" placeholder="比如：小区里走了两圈">
        </div>
        <p class="error" id="walk-error" role="alert"></p>
        <button type="submit" class="btn btn-block">保存</button>
      </form>`,
    onMount(body, close) {
      const form = body.querySelector('#walk-form');
      const minutesInput = body.querySelector('#walk-minutes');
      const noteInput = body.querySelector('#walk-note');
      const errorBox = body.querySelector('#walk-error');
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const raw = minutesInput.value.trim();
        const minutes = Number(raw);
        if (raw === '' || !Number.isInteger(minutes) || minutes < 1 || minutes > 300) {
          errorBox.textContent = '分钟数请填写 1–300 的整数。';
          minutesInput.focus();
          return;
        }
        errorBox.textContent = '';
        const note = noteInput.value.trim();
        const saved = app.commit((draft) => {
          draft.walks.push({
            id: makeId('walk'),
            date,
            minutes,
            note,
            createdAt: new Date().toISOString(),
          });
        });
        if (saved) {
          close();
          app.toast('已记录快走');
        }
      });
    },
  });
}

export function saveRestCheckin(app, date) {
  const state = app.store.getState();
  const display = getCheckinForDisplay(state, app.data.plan, date);
  const next = saveCheckin(
    state,
    date,
    { ...display, isRest: true },
    new Date().toISOString(),
  );
  const saved = app.commit((draft) => {
    draft.checkins = next.checkins;
  });
  if (saved) app.toast('已记录休息打卡');
  return saved;
}

export function openStretchSheet(app) {
  const stretch = app.data.plan.stretch ?? [];
  const today = toDateString(new Date());
  const severeBp = hasSevereBp(app.store.getState(), today);
  const items = stretch
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');
  app.showSheet({
    title: '拉伸',
    content: `
      <p class="muted">每个动作 20–30 秒，不痛为准。</p>
      <ul class="steps">${items}</ul>
      <p class="muted">只拉到舒服的范围，出现疼痛就停下。</p>
      <p class="safety-line" role="note">${escapeHtml(safetyHint(app))}</p>
      ${severeBp ? `<p class="safety-line safety-bp" role="note">${escapeHtml(HIGH_BP_REMINDER)}</p>` : ''}`,
  });
}

export function openSafetyBlockedSheet(app, date) {
  app.showSheet({
    title: '今天先不练力量',
    content: `
      <p>先休息或做轻松活动；如果血压持续偏高或有不舒服，按计划中的规则处理。</p>
      <div class="sheet-stack">
        <button type="button" class="btn btn-block" data-action="today">返回今日</button>
        <button type="button" class="btn secondary btn-block" data-action="walk">记录快走</button>
        <button type="button" class="btn secondary btn-block" data-action="rest">休息打卡</button>
      </div>`,
    onMount(body, close) {
      body.querySelector('[data-action="today"]').addEventListener('click', () => {
        close();
        app.navigate('today');
      });
      body.querySelector('[data-action="walk"]').addEventListener('click', () => {
        close();
        openWalkSheet(app, { date });
      });
      body.querySelector('[data-action="rest"]').addEventListener('click', () => {
        close();
        saveRestCheckin(app, date);
      });
    },
  });
}
