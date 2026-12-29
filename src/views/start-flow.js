import { addDays, toDateString } from '../dates.js';
import { getDayPlan, getProgramInfo } from '../schedule.js';
import {
  SafetyBlockedError,
  createCoreSession,
  createStrengthSession,
  hasRegisteredStrength,
  safetyBlocked,
} from '../workout.js';
import { escapeHtml } from '../ui.js';
import { openSafetyBlockedSheet } from './quick-actions.js';

function showNotice(app, title, message) {
  app.showSheet({
    title,
    content: `<p>${escapeHtml(message)}</p>`,
    dismissible: true,
  });
}

function canStart(app, date) {
  const state = app.store.getState();
  const info = getProgramInfo(app.data.plan, state.settings.startDate, date);
  if (info.phase === 'active') return info;
  if (info.phase === 'complete') {
    showNotice(app, '提示', '8 周计划已完成，请到记录页调整开始日期');
  } else {
    showNotice(app, '提示', '还没到开始日期');
  }
  return null;
}

function askDraftAction(app) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value, close) => {
      if (settled) return;
      settled = true;
      close();
      resolve(value);
    };
    app.showSheet({
      title: '有未完成的训练草稿',
      content: `
        <p>上次的训练还没保存。</p>
        <div class="sheet-stack">
          <button type="button" class="btn btn-block" data-choice="continue">继续上次训练</button>
          <button type="button" class="btn secondary btn-block" data-choice="new">开始新训练（会替换当前草稿）</button>
          <button type="button" class="btn secondary btn-block" data-choice="cancel">取消</button>
        </div>`,
      onMount(body, close) {
        body.querySelector('[data-choice="continue"]').addEventListener('click', () => {
          finish('continue', close);
        });
        body.querySelector('[data-choice="new"]').addEventListener('click', () => {
          finish('new', close);
        });
        body.querySelector('[data-choice="cancel"]').addEventListener('click', () => {
          finish('cancel', close);
        });
      },
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve('cancel');
        }
      },
    });
  });
}

function askSafety(app) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value, close) => {
      if (settled) return;
      settled = true;
      close();
      resolve(value);
    };
    app.showSheet({
      title: '训练前安全确认',
      content: `
        <form id="safety-form" autocomplete="off" novalidate>
          <fieldset class="safety-question">
            <legend>今天安静血压是否 ≥160/100？</legend>
            <label><input type="radio" name="bpHigh" value="yes"><span>是</span></label>
            <label><input type="radio" name="bpHigh" value="no"><span>否</span></label>
            <label><input type="radio" name="bpHigh" value="unknown"><span>没测</span></label>
          </fieldset>
          <p class="muted" id="bp-unknown-hint" hidden>家里有血压计的话，建议先测一次</p>
          <fieldset class="safety-question">
            <legend>今天有头晕、胸闷、心慌或异常气短吗？</legend>
            <label><input type="radio" name="symptoms" value="yes"><span>是</span></label>
            <label><input type="radio" name="symptoms" value="no"><span>否</span></label>
          </fieldset>
          <fieldset class="safety-question">
            <legend>医生是否让你暂停活动？</legend>
            <label><input type="radio" name="doctorPause" value="yes"><span>是</span></label>
            <label><input type="radio" name="doctorPause" value="no"><span>否</span></label>
          </fieldset>
          <p class="error" id="safety-error" role="alert"></p>
          <button type="submit" class="btn btn-block" id="safety-start" disabled>开始</button>
        </form>`,
      onMount(body, close) {
        const form = body.querySelector('#safety-form');
        const startButton = body.querySelector('#safety-start');
        const hint = body.querySelector('#bp-unknown-hint');
        const read = () => ({
          bp: form.querySelector('input[name="bpHigh"]:checked'),
          symptoms: form.querySelector('input[name="symptoms"]:checked'),
          doctor: form.querySelector('input[name="doctorPause"]:checked'),
        });
        const sync = () => {
          const answers = read();
          hint.hidden = answers.bp?.value !== 'unknown';
          startButton.disabled = !(answers.bp && answers.symptoms && answers.doctor);
        };
        form.addEventListener('change', sync);
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          const answers = read();
          if (!answers.bp || !answers.symptoms || !answers.doctor) return;
          finish({
            bpHigh: answers.bp.value,
            symptoms: answers.symptoms.value,
            doctorPause: answers.doctor.value,
          }, close);
        });
        sync();
      },
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      },
    });
  });
}

async function resolveDraft(app) {
  const state = app.store.getState();
  if (!state.activeSession) return true;
  const choice = await askDraftAction(app);
  if (choice === 'continue') {
    app.navigate('session');
    return false;
  }
  return choice === 'new';
}

async function askSafetyAndCheck(app, date) {
  const safety = await askSafety(app);
  if (!safety) return null;
  const state = app.store.getState();
  if (safetyBlocked(safety, state, date)) {
    openSafetyBlockedSheet(app, date);
    return null;
  }
  return safety;
}

function showCreateError(app, error) {
  if (error instanceof SafetyBlockedError) return false;
  showNotice(app, '无法建立训练', '请稍后再试，当前草稿没有被改动。');
  return true;
}

export async function beginStrengthWorkout(app, { workoutId, date = toDateString(new Date()) }) {
  if (!canStart(app, date)) return;
  if (!(await resolveDraft(app))) return;

  const safety = await askSafetyAndCheck(app, date);
  if (!safety) return;

  const beforeConfirm = app.store.getState();
  if (hasRegisteredStrength(beforeConfirm, addDays(date, -1))) {
    const proceed = await app.confirm({
      title: '连续两天练力量',
      message: '昨天已经练过力量，今天再练会连续两天；建议改成轻松活动，或确认身体状态后再练',
      confirmText: '仍然开始',
      cancelText: '取消',
    });
    if (!proceed) return;
  }

  const state = app.store.getState();
  if (safetyBlocked(safety, state, date)) {
    openSafetyBlockedSheet(app, date);
    return;
  }
  const plan = app.data.plan;
  const dayInfo = getDayPlan(plan, state.settings.startDate, date);
  const isMakeup = !(
    dayInfo.phase === 'active'
    && dayInfo.day?.kind === 'strength'
    && dayInfo.day.workoutId === workoutId
  );
  let session;
  try {
    session = createStrengthSession(plan, state, {
      date,
      workoutId,
      safety,
      nowIso: new Date().toISOString(),
      isMakeup,
    });
  } catch (error) {
    if (!showCreateError(app, error)) openSafetyBlockedSheet(app, date);
    return;
  }
  const saved = app.commit((draft) => {
    draft.activeSession = session;
  });
  if (saved) app.navigate('session');
}

export async function beginCoreWorkout(app, { date = toDateString(new Date()) }) {
  if (!canStart(app, date)) return;
  if (!(await resolveDraft(app))) return;

  const safety = await askSafetyAndCheck(app, date);
  if (!safety) return;

  const state = app.store.getState();
  let session;
  try {
    session = createCoreSession(app.data.plan, state, {
      date,
      safety,
      nowIso: new Date().toISOString(),
    });
  } catch (error) {
    if (!showCreateError(app, error)) openSafetyBlockedSheet(app, date);
    return;
  }
  const saved = app.commit((draft) => {
    draft.activeSession = session;
  });
  if (saved) app.navigate('session');
}
