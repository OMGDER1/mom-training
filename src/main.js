import { detectEnv, needsInstallGate } from './env.js';
import { STORAGE_KEY, createStore, loadState } from './state.js';
import * as ui from './ui.js';
import * as installView from './views/install.js';
import * as welcomeView from './views/welcome.js';
import * as todayView from './views/today.js';
import * as trainingView from './views/training.js';
import * as sessionView from './views/session.js';
import * as dietView from './views/diet.js';
import * as recordsView from './views/records.js';
import * as settingsView from './views/settings.js';

const SAVE_ERROR = '保存失败，请检查手机存储空间后重试。';

// 底栏顺序：今日、训练、饮食、记录。settings 不在底栏，但可以通过哈希路由进入。
const TABS = [
  { route: 'today', label: '今日', icon: 'today' },
  { route: 'training', label: '训练', icon: 'training' },
  { route: 'diet', label: '饮食', icon: 'diet' },
  { route: 'records', label: '记录', icon: 'records' },
];

const VIEWS = {
  today: todayView.render,
  training: trainingView.render,
  session: sessionView.render,
  diet: dietView.render,
  records: recordsView.render,
  settings: settingsView.render,
};

async function loadData() {
  const request = async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`资源加载失败：${url}`);
    return response.json();
  };
  const [plan, foods, videos] = await Promise.all([
    request('./data/plan-data.json'),
    request('./data/foods.json'),
    request('./data/videos.json'),
  ]);
  return { plan, foods, videos };
}

function renderFatal(root, message) {
  if (!root) return;
  root.innerHTML = '';
  const main = document.createElement('main');
  main.className = 'view';
  const box = document.createElement('div');
  box.className = 'fatal';
  const paragraph = document.createElement('p');
  paragraph.textContent = message;
  box.appendChild(paragraph);
  main.appendChild(box);
  root.appendChild(main);
}

export function createApp({ env, root = document.getElementById('app') }) {
  const app = {
    env,
    data: null,
    store: null,
    route: 'today',
    cleanup: null,
    navigate,
    refresh,
    commit,
    replaceState,
    persistActiveSession,
    clearAllData,
    showSheet: (options) => ui.showSheet(options),
    confirm: (options) => ui.confirm(options),
    toast: (message) => ui.toast(message),
    closeAllSheets: () => ui.closeAllSheets(),
  };

  function showError(message) {
    ui.showSheet({
      title: '提示',
      content: `<p>${ui.escapeHtml(message)}</p>`,
      dismissible: true,
    });
  }

  function resolveRoute() {
    if (!app.store && needsInstallGate(app.env)) return 'install';
    const state = app.store?.getState();
    if (state && !state.settings.startDate) return 'welcome';
    const raw = window.location.hash.replace(/^#\/?/, '');
    const name = raw.split(/[/?]/)[0];
    return VIEWS[name] ? name : 'today';
  }

  function buildTabbar(activeRoute) {
    const nav = document.createElement('nav');
    nav.className = 'tabbar';
    nav.setAttribute('aria-label', '主导航');
    for (const tab of TABS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = `${ui.icon(tab.icon)}<span>${ui.escapeHtml(tab.label)}</span>`;
      if (tab.route === activeRoute) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => app.navigate(tab.route));
      nav.appendChild(button);
    }
    return nav;
  }

  function renderCurrent() {
    if (!root) return;
    ui.closeAllSheets();
    if (app.cleanup) {
      const cleanup = app.cleanup;
      app.cleanup = null;
      try {
        cleanup();
      } catch (error) {
        console.error('视图清理失败', error);
      }
    }

    const route = resolveRoute();
    app.route = route;

    root.innerHTML = '';
    const main = document.createElement('main');
    main.className = 'view';
    root.appendChild(main);
    if (TABS.length > 1 && TABS.some((tab) => tab.route === route)) {
      root.appendChild(buildTabbar(route));
    }

    let cleanup;
    if (route === 'install') cleanup = installView.render(main, app);
    else if (route === 'welcome') cleanup = welcomeView.render(main, app);
    else cleanup = VIEWS[route](main, app);
    app.cleanup = typeof cleanup === 'function' ? cleanup : null;
  }

  function navigate(route) {
    if (!VIEWS[route] && route !== 'today' && route !== 'welcome') return;
    const target = `#/${route}`;
    if (window.location.hash === target) {
      renderCurrent();
      return;
    }
    window.location.hash = target;
  }

  function refresh() {
    renderCurrent();
  }

  function commit(mutator) {
    if (!app.store) return false;
    try {
      app.store.commit(mutator);
    } catch {
      showError(SAVE_ERROR);
      return false;
    }
    refresh();
    return true;
  }

  function replaceState(nextState) {
    if (!app.store) return false;
    try {
      app.store.replace(nextState);
    } catch {
      showError(SAVE_ERROR);
      return false;
    }
    refresh();
    return true;
  }

  function persistActiveSession(session) {
    if (!app.store) return false;
    try {
      app.store.commit((draft) => {
        draft.activeSession = structuredClone(session);
      });
      return true;
    } catch {
      showError(SAVE_ERROR);
      return false;
    }
  }

  function clearAllData() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      showError('删除失败，请检查手机存储空间后重试。');
      return;
    }
    window.location.reload();
  }

  return app;
}

export async function start() {
  const root = document.getElementById('app');
  const env = detectEnv({
    userAgent: navigator.userAgent,
    standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
    maxTouchPoints: navigator.maxTouchPoints,
  });
  const app = createApp({ env, root });

  if (needsInstallGate(env)) {
    app.refresh();
    return app;
  }

  let data;
  try {
    data = await loadData();
  } catch {
    renderFatal(root, '资源加载失败，请联网后再试；你手机里已有的记录不会被删除。');
    return app;
  }
  app.data = data;

  let state;
  try {
    state = loadState(window.localStorage);
  } catch {
    renderFatal(root, '数据读取失败。请先不要清空浏览器数据，导出或联系维护者。');
    return app;
  }
  app.store = createStore(window.localStorage, state);

  window.addEventListener('hashchange', () => app.refresh());
  app.refresh();
  return app;
}

if (typeof document !== 'undefined' && document.getElementById('app')) {
  start().catch((error) => {
    console.error('启动失败', error);
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(() => {});
  });
}
