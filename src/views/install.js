import { loadState } from '../state.js';
import { buildBackup } from '../backup.js';
import { toDateString } from '../dates.js';
import { downloadFile, escapeHtml, toast } from '../ui.js';

export function render(container, app) {
  if (app.env.isWeChat) {
    container.innerHTML = `
      <header class="screen-header">
        <p class="muted">妈妈训练</p>
        <h1>请先到 Safari 打开这个页面</h1>
      </header>
      <section class="card">
        <p>微信里不能把页面安装到主屏幕，也不能保存训练记录。</p>
        <ol class="steps">
          <li>点右上角的“···”。</li>
          <li>选择“在 Safari 中打开”。</li>
          <li>在 Safari 里按提示添加到主屏幕，再从桌面图标打开。</li>
        </ol>
      </section>
    `;
    return undefined;
  }

  container.innerHTML = `
    <header class="screen-header">
      <p class="muted">妈妈训练</p>
      <h1>先把它添加到主屏幕</h1>
    </header>
    <section class="card">
      <p>这个 App 要从主屏幕图标打开，记录才能保存在这台手机上。</p>
      <ol class="steps">
        <li>点底部工具栏的“分享”按钮。</li>
        <li>向下滑，选择“添加到主屏幕”。</li>
        <li>点“添加”，从桌面上的图标打开。</li>
        <li>以后都从这个图标打开。</li>
      </ol>
    </section>
    <section class="card">
      <p class="muted">${escapeHtml('Safari 里的网页和主屏幕图标的数据互不相通；如果你以前在 Safari 里记过，请先导出。')}</p>
      <button type="button" class="btn secondary" id="export-old-records">导出 Safari 里的旧记录</button>
    </section>
  `;

  const exportButton = container.querySelector('#export-old-records');
  exportButton.addEventListener('click', () => {
    try {
      const state = loadState(window.localStorage);
      const backup = buildBackup(state, new Date().toISOString());
      downloadFile(`妈妈训练备份-${toDateString()}.json`, JSON.stringify(backup, null, 2));
      toast('已导出，请保存好这个文件。');
    } catch {
      toast('读取旧记录失败，请先不要清空浏览器数据。');
    }
  });

  return undefined;
}
