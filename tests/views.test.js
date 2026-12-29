import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState } from '../src/state.js';
import { addDays, toDateString } from '../src/dates.js';
import {
  createStrengthSession, enterCardioStep,
} from '../src/workout.js';
import { render as renderDiet, renderDietReference } from '../src/views/diet.js';
import {
  STOP_GUIDANCE, render as renderSession, renderStopSheetContent,
} from '../src/views/session.js';
import { render as renderToday } from '../src/views/today.js';
import { openWalkSheet, openStretchSheet } from '../src/views/quick-actions.js';
import {
  openExerciseDetail, renderVideo,
} from '../src/views/exercise-detail.js';
import { closeAllSheets, showSheet } from '../src/ui.js';

const plan = JSON.parse(readFileSync(new URL('../data/plan-data.json', import.meta.url)));
const foods = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url)));
const videos = JSON.parse(readFileSync(new URL('../data/videos.json', import.meta.url)));
const OK = { bpHigh: 'no', symptoms: 'no', doctorPause: 'no' };

function makeState(startDate = toDateString(new Date())) {
  const state = createInitialState();
  state.settings.startDate = startDate;
  return state;
}

function makeApp(state, overrides = {}) {
  return {
    env: {},
    data: { plan, foods, videos },
    store: { getState: () => state },
    navigate() {},
    refresh() {},
    commit() {},
    replaceState() {},
    persistActiveSession() {},
    confirm: async () => false,
    toast() {},
    showSheet() {},
    ...overrides,
  };
}

function makeContainer() {
  const listeners = [];
  return {
    innerHTML: '',
    listeners,
    addEventListener(type, handler) {
      listeners.push({ type, handler });
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    contains() {
      return false;
    },
  };
}

function actionEvent(selector, dataset) {
  return {
    target: {
      closest(target) {
        return target === selector ? { dataset } : null;
      },
    },
  };
}

test('I1：饮食页保留用户目标并显示计划参考范围与可展开参考吃法', () => {
  const today = toDateString(new Date());
  const state = makeState(today);
  state.settings.kcalTarget = 1500;
  state.settings.proteinTarget = 90;
  const app = makeApp(state);
  const container = makeContainer();
  renderDiet(container, app);
  const html = container.innerHTML;

  assert.match(html, /今日热量 0 \/ 目标 1500 千卡/);
  assert.match(html, /蛋白质 0 \/ 目标 90 g/);
  assert.match(html, /计划参考范围：1300–1400 千卡 \/ 蛋白质 70–85 g/);
  assert.match(html, /这是计划里的参考，不是你的目标/);
  assert.match(html, /<details class="card diet-reference">/);
  assert.match(html, /<summary>计划里的参考吃法<\/summary>/);
  for (const text of [
    '热量 1300–1400 千卡', '蛋白质 70–85 g', '盐每天不超过 5 g', '烹调油 25–30 g',
    '饮水 1.5–2 L', '蔬菜每天 300–500 g', '水果约 200 g', '低脂奶 300 ml',
    '主食一拳、蛋白质一掌、蔬菜两拳、水果一拳、油一拇指',
    '早餐：燕麦 40 g',
    '只作参考，不会自动加入记录',
  ]) {
    assert.ok(html.includes(text), `饮食页缺少“${text}”`);
  }
  assert.equal(state.foodLogs[today]?.length ?? 0, 0, '参考吃法不写入记录');
});

test('I1：参考吃法字段缺失时使用内置默认值渲染', () => {
  const html = renderDietReference({});
  assert.match(html, /计划里的参考吃法/);
  assert.match(html, /热量 1300–1400 千卡/);
  assert.match(html, /蛋白质 70–85 g/);
  assert.match(html, /只作参考，不会自动加入记录/);
  const partial = renderDietReference({ dietReference: { salt: '盐少量', kcalLow: 1200 } });
  assert.match(partial, /热量 1200–1400 千卡/);
  assert.match(partial, /盐少量/);
  assert.match(partial, /蛋白质 70–85 g/);
});

test('I2：训练每一步和停止弹层都持续显示停止指引', () => {
  const today = toDateString(new Date());
  const state = makeState(today);
  const app = makeApp(state);
  const session = createStrengthSession(plan, state, {
    date: today, workoutId: 'A', safety: OK, nowIso: new Date().toISOString(),
  });
  for (const step of ['warmup', 'strength', 'core', 'cardio', 'stretch', 'summary']) {
    state.activeSession = { ...session, step };
    const container = makeContainer();
    renderSession(container, app);
    assert.ok(container.innerHTML.includes(STOP_GUIDANCE), `步骤 ${step} 缺少停止指引`);
    assert.match(container.innerHTML, /class="safety-line session-stop-guidance"/);
  }
  const stopSheet = renderStopSheetContent();
  assert.ok(stopSheet.includes(STOP_GUIDANCE));
  assert.match(stopSheet, /结束并保存/);
});

test('M3：总结页对未记录有氧显示未记录，到达有氧步骤后显示预填分钟', () => {
  const today = toDateString(new Date());
  const state = makeState(today);
  const app = makeApp(state);
  const base = createStrengthSession(plan, state, {
    date: today, workoutId: 'A', safety: OK, nowIso: new Date().toISOString(),
  });

  state.activeSession = { ...base, step: 'summary', cardioMinutes: null };
  const early = makeContainer();
  renderSession(early, app);
  assert.match(early.innerHTML, /有氧：未记录/);

  state.activeSession = { ...enterCardioStep(base, plan), step: 'summary' };
  const reached = makeContainer();
  renderSession(reached, app);
  assert.match(reached.innerHTML, /有氧：12 分钟/);
});

test('I2：快走和拉伸始终显示安全提示，高 BP 时显示当天提醒且不阻断', () => {
  const today = toDateString(new Date());
  const state = makeState(today);
  let shown = null;
  const app = makeApp(state, {
    showSheet: (options) => {
      shown = options;
    },
  });

  openWalkSheet(app, { date: today });
  assert.ok(shown.content.includes(plan.safety.symptoms));
  assert.doesNotMatch(shown.content, /160\/100/);
  assert.match(shown.content, /<button type="submit" class="btn btn-block">保存<\/button>/);

  state.bpLogs.push({ id: 'bp-walk', date: today, systolic: 160, diastolic: 100 });
  openWalkSheet(app, { date: today });
  assert.ok(shown.content.includes(plan.safety.symptoms));
  assert.match(shown.content, /160\/100/);
  assert.match(shown.content, /先休息/);
  assert.doesNotMatch(shown.content, /disabled/);

  openStretchSheet(app);
  assert.ok(shown.content.includes(plan.safety.symptoms));
  assert.match(shown.content, /160\/100/);
  assert.match(shown.content, /先休息/);

  state.bpLogs = [];
  openStretchSheet(app);
  assert.ok(shown.content.includes(plan.safety.symptoms));
  assert.doesNotMatch(shown.content, /160\/100/);
});

test('M1：8 周完成态标题、按钮可见且点击进入记录页', () => {
  const today = toDateString(new Date());
  const state = makeState(addDays(today, -70));
  let navigatedTo = null;
  const app = makeApp(state, {
    navigate: (route) => {
      navigatedTo = route;
    },
  });
  const container = makeContainer();
  renderToday(container, app);
  assert.match(container.innerHTML, /8 周计划已完成/);
  assert.doesNotMatch(container.innerHTML, /第 8 周/);
  assert.doesNotMatch(container.innerHTML, /第 \d+ 周/);
  assert.match(container.innerHTML, /data-today-action="record-measures"[^>]*>记录体重\/腰围</);
  assert.match(container.innerHTML, /data-today-action="view-history"[^>]*>查看训练记录</);

  const clickHandler = container.listeners.find((item) => item.type === 'click')?.handler;
  assert.ok(clickHandler, '完成态应绑定点击事件');
  clickHandler(actionEvent('[data-today-action]', { todayAction: 'record-measures' }));
  assert.equal(navigatedTo, 'records');
  navigatedTo = null;
  clickHandler(actionEvent('[data-today-action]', { todayAction: 'view-history' }));
  assert.equal(navigatedTo, 'records');
});

test('M2：动作详情初始没有 iframe，点击加载视频后才创建', () => {
  const exerciseId = 'leg-press';
  const video = {
    embedUrl: 'https://player.example/embed/1',
    externalUrl: 'https://example.com/video/1',
    searchUrl: 'https://search.example/search?q=1',
  };
  const html = renderVideo(video, true, '腿举');
  assert.doesNotMatch(html, /<iframe/);
  assert.match(html, /data-load-video/);
  assert.match(html, /加载视频/);
  assert.match(html, /去 B 站看/);

  let shown = null;
  const app = makeApp(makeState(), {
    data: { plan, foods, videos: { [exerciseId]: video } },
    showSheet: (options) => {
      shown = options;
    },
  });
  openExerciseDetail(app, exerciseId);
  assert.ok(shown);
  assert.doesNotMatch(shown.content, /<iframe/);
  assert.match(shown.content, /data-load-video/);
  assert.match(shown.content, /加载视频/);
  assert.match(shown.content, /去 B 站看/);

  let clickHandler = null;
  const body = {
    addEventListener(type, handler) {
      if (type === 'click') clickHandler = handler;
    },
  };
  shown.onMount(body);
  assert.ok(clickHandler, '打开详情后应绑定加载按钮点击事件');

  let clicks = 0;
  const iframeStub = {};
  const holder = {
    innerHTML: '',
    querySelector(selector) {
      return selector === 'iframe' && clicks > 0 ? iframeStub : null;
    },
  };
  const button = {
    closest(selector) {
      return selector === '.video-placeholder' ? holder : null;
    },
  };
  const event = actionEvent('[data-load-video]', {});
  event.target.closest = (selector) => (selector === '[data-load-video]' ? button : null);

  clickHandler(event);
  clicks += 1;
  assert.match(holder.innerHTML, /<iframe /);
  assert.match(holder.innerHTML, /https:\/\/player\.example\/embed\/1/);
  const exerciseName = plan.exercises[exerciseId].name;
  assert.ok(holder.innerHTML.includes(`title="${exerciseName} 视频"`));
  const firstMarkup = holder.innerHTML;
  clickHandler(event);
  assert.equal(holder.innerHTML, firstMarkup, '已加载后不重复创建');
});

test('M2：离线时显示搜索入口且没有视频加载按钮', () => {
  const html = renderVideo({
    embedUrl: 'https://player.example/embed/1',
    searchUrl: 'https://search.example/search?q=1',
  }, false, '深蹲');
  assert.doesNotMatch(html, /<iframe/);
  assert.doesNotMatch(html, /data-load-video/);
  assert.match(html, /在 B 站搜索这个动作/);
});

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.attributes = new Map();
    this.parent = null;
    this.isConnected = true;
    this.innerHTML = '';
    this.textContent = '';
    this.tabIndex = 0;
    this._className = '';
  }

  set className(value) {
    this._className = value;
    if (value) globalThis.document._registry[value] = this;
  }

  get className() {
    return this._className;
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  appendChild(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }

  remove() {
    this.isConnected = false;
    if (this.parent) {
      this.parent.children = this.parent.children.filter((child) => child !== this);
    }
  }

  addEventListener(type, handler) {
    if (!this.listeners_) this.listeners_ = new Map();
    this.listeners_.set(type, handler);
  }

  focus() {
    globalThis.document.activeElement = this;
  }

  querySelector() {
    return null;
  }

  querySelectorAll() {
    return [];
  }

  contains() {
    return false;
  }
}

function installFakeDom() {
  const listeners = new Map();
  const document = {
    _registry: {},
    activeElement: null,
    body: {
      children: [],
      appendChild(node) {
        node.parent = this;
        this.children.push(node);
        return node;
      },
    },
    createElement(tag) {
      return new FakeElement(tag);
    },
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  globalThis.document = document;
  globalThis.Node = FakeElement;
  return { document, listeners };
}

test('M5：Sheet 内 Tab/Shift+Tab 循环，关闭后焦点回到原处', () => {
  const previousDocument = globalThis.document;
  const previousNode = globalThis.Node;
  const { document, listeners } = installFakeDom();
  try {
    const first = new FakeElement('button');
    const middle = new FakeElement('button');
    const last = new FakeElement('button');
    const focusables = [first, middle, last];
    const previous = new FakeElement('button');
    document.activeElement = previous;

    showSheet({ title: '测试', content: '<p>内容</p>' });
    const sheet = document._registry.sheet;
    assert.ok(sheet);
    sheet.querySelectorAll = () => focusables;
    sheet.querySelector = () => focusables[0];
    sheet.contains = (node) => focusables.includes(node);
    const listener = listeners.get('keydown');
    assert.ok(listener, '应绑定 keydown 事件');

    const tab = { key: 'Tab', shiftKey: false, preventDefault() { this.prevented = true; } };
    listener(tab);
    assert.equal(tab.prevented, true);
    assert.equal(document.activeElement, first);

    document.activeElement = middle;
    const middleTab = { key: 'Tab', shiftKey: false, preventDefault() { this.prevented = true; } };
    listener(middleTab);
    assert.notEqual(middleTab.prevented, true);
    assert.equal(document.activeElement, middle);

    document.activeElement = last;
    const lastTab = { key: 'Tab', shiftKey: false, preventDefault() { this.prevented = true; } };
    listener(lastTab);
    assert.equal(lastTab.prevented, true);
    assert.equal(document.activeElement, first);

    document.activeElement = first;
    const backTab = { key: 'Tab', shiftKey: true, preventDefault() { this.prevented = true; } };
    listener(backTab);
    assert.equal(backTab.prevented, true);
    assert.equal(document.activeElement, last);

    const escape = { key: 'Escape', preventDefault() { this.prevented = true; } };
    listener(escape);
    assert.equal(escape.prevented, true);
    assert.equal(document.activeElement, previous);
    assert.equal(document._registry['sheet-backdrop'].isConnected, false);
    assert.equal(listeners.has('keydown'), false);
  } finally {
    try {
      closeAllSheets();
    } finally {
      globalThis.document = previousDocument;
      globalThis.Node = previousNode;
    }
  }
});
