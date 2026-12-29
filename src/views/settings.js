import { parseDate, toDateString } from '../dates.js';
import { escapeHtml } from '../ui.js';

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseDate(value);
  return !Number.isNaN(date.getTime()) && toDateString(date) === value;
}

export function render(container, app) {
  const state = app.store.getState();
  const settings = state.settings;

  container.innerHTML = `
    <header class="screen-header settings-header">
      <div>
        <p class="muted">妈妈训练</p>
        <h1>设置</h1>
      </div>
      <button type="button" class="btn secondary btn-small" id="back-to-records">返回记录</button>
    </header>
    <form class="card settings-form" id="settings-form" autocomplete="off" novalidate>
      <h2>计划设置</h2>
      <div class="field">
        <label for="setting-start">开始日期</label>
        <input id="setting-start" name="startDate" type="date" value="${escapeHtml(settings.startDate ?? '')}" required>
        <p class="muted">修改开始日期会按新日期重排计划周次，已有训练/饮食/打卡记录不会改变。</p>
      </div>
      <div class="field">
        <label for="setting-nickname">昵称</label>
        <input id="setting-nickname" name="nickname" type="text" maxlength="20" value="${escapeHtml(settings.nickname ?? '')}">
      </div>
      <div class="field">
        <label for="setting-kcal">每日热量目标（千卡）</label>
        <input id="setting-kcal" name="kcalTarget" type="number" step="10" inputmode="decimal" value="${escapeHtml(settings.kcalTarget)}">
      </div>
      <div class="field">
        <label for="setting-protein">每日蛋白质目标（克）</label>
        <input id="setting-protein" name="proteinTarget" type="number" step="1" inputmode="decimal" value="${escapeHtml(settings.proteinTarget)}">
      </div>
      <p class="error" id="settings-error" role="alert"></p>
      <button type="submit" class="btn btn-block" id="settings-save">保存设置</button>
    </form>
    <section class="card">
      <h2>安装到主屏幕</h2>
      <ol class="steps">
        <li>点浏览器的“分享”按钮。</li>
        <li>选“添加到主屏幕”。</li>
        <li>从主屏幕的图标打开。</li>
        <li>以后都用这个图标打开。</li>
      </ol>
      <p class="muted">Safari 网页和主屏幕图标的数据互不相通。</p>
      <p class="muted">想导旧记录的话，请先到记录页导出备份，再从主屏幕图标里导入。</p>
    </section>
    <section class="card">
      <h2>隐私与存储</h2>
      <p>训练、饮食、打卡、体重腰围、血压、自定义食物只保存在这台手机的本地存储里；没有账号，没有云同步。</p>
      <p>App 本身不加载第三方统计、广告、字体或分析脚本。GitHub Pages 可能记录常规访问日志，但训练和饮食内容不会发给托管方。</p>
      <p>备份文件/文本是明文，要自己保管好。换手机、清理网站数据前，先在记录页备份。</p>
      <p class="muted">版本 1.0.0</p>
    </section>
    <section class="card danger-zone">
      <h2>清空所有数据</h2>
      <p>会删除全部训练、饮食、打卡、测量和设置。</p>
      <p class="muted">建议先到记录页导出备份。</p>
      <button type="button" class="btn danger btn-block" id="clear-all">清空所有数据</button>
    </section>
    <div class="record-actions">
      <button type="button" class="btn secondary btn-block" id="back-today">返回今日</button>
    </div>`;

  const form = container.querySelector('#settings-form');
  const startInput = container.querySelector('#setting-start');
  const nicknameInput = container.querySelector('#setting-nickname');
  const kcalInput = container.querySelector('#setting-kcal');
  const proteinInput = container.querySelector('#setting-protein');
  const errorBox = container.querySelector('#settings-error');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const dateValue = startInput.value.trim();
    const nickname = nicknameInput.value.trim();
    const kcalValue = Number(kcalInput.value);
    const proteinValue = Number(proteinInput.value);

    if (!isValidDate(dateValue)) {
      errorBox.textContent = '请选择有效的开始日期（YYYY-MM-DD）。';
      startInput.focus();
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

    if (dateValue !== app.store.getState().settings.startDate) {
      const ok = await app.confirm({
        title: '修改开始日期？',
        message: '计划周次会按新日期重排，已有记录不会改变。',
        confirmText: '继续修改',
        cancelText: '取消',
      });
      if (!ok) return;
    }

    const saved = app.commit((draft) => {
      draft.settings.startDate = dateValue;
      draft.settings.nickname = nickname;
      draft.settings.kcalTarget = kcalValue;
      draft.settings.proteinTarget = proteinValue;
    });
    if (saved) app.toast('设置已保存');
  });

  container.querySelector('#back-to-records').addEventListener('click', () => {
    app.navigate('records');
  });

  container.querySelector('#back-today').addEventListener('click', () => {
    app.navigate('today');
  });

  container.querySelector('#clear-all').addEventListener('click', async () => {
    const first = await app.confirm({
      title: '清空所有数据？',
      message: '会删除全部训练、饮食、打卡、测量和设置。',
      confirmText: '继续',
      cancelText: '取消',
      danger: true,
    });
    if (!first) return;
    const second = await app.confirm({
      title: '最后确认',
      message: '清空后无法恢复，确定要清空所有数据吗？',
      confirmText: '清空',
      cancelText: '取消',
      danger: true,
    });
    if (!second) return;
    app.clearAllData();
  });
}
