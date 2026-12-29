import { nextMonday, parseDate, toDateString } from '../dates.js';
import { escapeHtml } from '../ui.js';

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseDate(value);
  return !Number.isNaN(date.getTime()) && toDateString(date) === value;
}

export function render(container, app) {
  const state = app.store.getState();
  const startDate = state.settings.startDate ?? nextMonday();
  const kcalTarget = state.settings.kcalTarget ?? 1350;
  const proteinTarget = state.settings.proteinTarget ?? 78;
  const safety = app.data?.plan?.safety ?? {};

  container.innerHTML = `
    <header class="screen-header">
      <p class="muted">妈妈训练</p>
      <h1>开始前，先说三件事</h1>
    </header>
    <section class="card">
      <p><strong>只存本机。</strong>训练、饮食和打卡记录只保存在这台手机上，不会上传。</p>
      <p><strong>要备份。</strong>换手机、清理浏览器或删除主屏幕图标前，请先导出备份。</p>
      <p><strong>不替代医生。</strong>这个 App 提供训练和饮食安排，不替代医生的诊断和治疗。</p>
    </section>
    <section class="card">
      <h2>体检和血压建议</h2>
      <p>${escapeHtml(safety.checkup ?? '建议开始前先做一次基础体检，并连续记录 1–2 周安静血压，带着记录咨询医生。')}</p>
      ${safety.bpAdvice ? `<p class="muted">${escapeHtml(safety.bpAdvice)}</p>` : ''}
    </section>
    <form class="card" id="welcome-form" autocomplete="off" novalidate>
      <div class="field big">
        <label for="start-date">开始日期</label>
        <input id="start-date" name="startDate" type="date" value="${escapeHtml(startDate)}" required>
      </div>
      <div class="field big">
        <label for="kcal-target">每日热量目标（千卡）</label>
        <input id="kcal-target" name="kcalTarget" type="number" inputmode="decimal" step="any" min="1" value="${escapeHtml(kcalTarget)}">
      </div>
      <div class="field big">
        <label for="protein-target">每日蛋白质目标（克）</label>
        <input id="protein-target" name="proteinTarget" type="number" inputmode="decimal" step="any" min="1" value="${escapeHtml(proteinTarget)}">
      </div>
      <p class="error" id="welcome-error" role="alert"></p>
      <label class="safety-ack">
        <input type="checkbox" id="safety-ack">
        <span>我已了解：开始训练前先确认血压和身体状态；出现胸痛、胸闷、头晕等不适时立即停止，必要时就医。</span>
      </label>
      <button type="submit" class="btn btn-block" id="start-btn" disabled>开始</button>
    </form>
  `;

  const form = container.querySelector('#welcome-form');
  const dateInput = container.querySelector('#start-date');
  const kcalInput = container.querySelector('#kcal-target');
  const proteinInput = container.querySelector('#protein-target');
  const acknowledgment = container.querySelector('#safety-ack');
  const submitButton = container.querySelector('#start-btn');
  const errorBox = container.querySelector('#welcome-error');

  acknowledgment.addEventListener('change', () => {
    submitButton.disabled = !acknowledgment.checked;
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!acknowledgment.checked) return;

    const dateValue = dateInput.value.trim();
    const kcalValue = Number(kcalInput.value);
    const proteinValue = Number(proteinInput.value);

    if (!isValidDate(dateValue)) {
      errorBox.textContent = '请选择有效的开始日期（YYYY-MM-DD）。';
      dateInput.focus();
      return;
    }
    if (!Number.isFinite(kcalValue) || kcalValue <= 0) {
      errorBox.textContent = '每日热量目标请填写大于 0 的数字。';
      kcalInput.focus();
      return;
    }
    if (!Number.isFinite(proteinValue) || proteinValue <= 0) {
      errorBox.textContent = '每日蛋白质目标请填写大于 0 的数字。';
      proteinInput.focus();
      return;
    }

    errorBox.textContent = '';
    const saved = app.commit((draft) => {
      draft.settings.startDate = dateValue;
      draft.settings.kcalTarget = kcalValue;
      draft.settings.proteinTarget = proteinValue;
    });
    if (saved) app.navigate('today');
  });
}
