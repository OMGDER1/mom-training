import { formatChineseDate, toDateString } from '../dates.js';
import {
  addCustomFood, addFoodEntry, calcNutrition, dayTotals, removeFoodEntry,
  searchFoods, weekDietSummary,
} from '../diet.js';
import { getProgramInfo } from '../schedule.js';
import { escapeHtml } from '../ui.js';

const MEALS = [
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
  { key: 'snack', label: '加餐' },
];

let selectedWeek = null;

const DIET_REFERENCE_FALLBACK = {
  kcalLow: 1300,
  kcalHigh: 1400,
  proteinLow: 70,
  proteinHigh: 85,
  salt: '盐每天不超过 5 g',
  oil: '烹调油 25–30 g',
  water: '饮水 1.5–2 L',
  vegetables: '蔬菜每天 300–500 g',
  fruit: '水果约 200 g',
  milk: '低脂奶 300 ml',
  handPortions: '主食一拳、蛋白质一掌、蔬菜两拳、水果一拳、油一拇指',
  sampleDay: '早餐：燕麦 40 g + 牛奶 250 ml + 水煮蛋 1 个 + 小番茄 100 g；午餐：杂粮饭约 150 g + 清蒸鱼或鸡胸 100 g + 少油时蔬 250 g；加餐：无糖酸奶 100 g + 苹果 1 个；晚餐：红薯或玉米 150 g + 豆腐 100 g + 虾仁或瘦肉 75 g + 蔬菜 200 g',
};

function pickNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function pickText(value, fallback) {
  return typeof value === 'string' && value.trim() !== '' ? value : fallback;
}

export function resolveDietReference(plan) {
  const source = plan?.dietReference ?? {};
  return {
    kcalLow: pickNumber(source.kcalLow, DIET_REFERENCE_FALLBACK.kcalLow),
    kcalHigh: pickNumber(source.kcalHigh, DIET_REFERENCE_FALLBACK.kcalHigh),
    proteinLow: pickNumber(source.proteinLow, DIET_REFERENCE_FALLBACK.proteinLow),
    proteinHigh: pickNumber(source.proteinHigh, DIET_REFERENCE_FALLBACK.proteinHigh),
    salt: pickText(source.salt, DIET_REFERENCE_FALLBACK.salt),
    oil: pickText(source.oil, DIET_REFERENCE_FALLBACK.oil),
    water: pickText(source.water, DIET_REFERENCE_FALLBACK.water),
    vegetables: pickText(source.vegetables, DIET_REFERENCE_FALLBACK.vegetables),
    fruit: pickText(source.fruit, DIET_REFERENCE_FALLBACK.fruit),
    milk: pickText(source.milk, DIET_REFERENCE_FALLBACK.milk),
    handPortions: pickText(source.handPortions, DIET_REFERENCE_FALLBACK.handPortions),
    sampleDay: pickText(source.sampleDay, DIET_REFERENCE_FALLBACK.sampleDay),
  };
}

export function renderDietReference(plan) {
  const reference = resolveDietReference(plan);
  const targets = [
    `热量 ${reference.kcalLow}–${reference.kcalHigh} 千卡`,
    `蛋白质 ${reference.proteinLow}–${reference.proteinHigh} g`,
    reference.salt,
    reference.oil,
    reference.water,
    reference.vegetables,
    reference.fruit,
    reference.milk,
  ].map((line) => `<li>${escapeHtml(line)}</li>`).join('');
  return `
    <details class="card diet-reference">
      <summary>计划里的参考吃法</summary>
      <div class="diet-reference-body">
        <h2>每日参考</h2>
        <ul class="reference-list">${targets}</ul>
        <h2>手估量</h2>
        <p>${escapeHtml(reference.handPortions)}</p>
        <h2>示例一天</h2>
        <p>${escapeHtml(reference.sampleDay)}</p>
        <p class="muted">只作参考，不会自动加入记录；每日目标以今日进度为准，可在设置里修改。</p>
      </div>
    </details>`;
}

function mealLabel(meal) {
  return MEALS.find((item) => item.key === meal)?.label ?? meal;
}

function barPercent(value, target) {
  if (!(target > 0)) return 0;
  return Math.min(100, Math.round((value / target) * 100));
}

function resolveSelectedWeek(info, totalWeeks) {
  if (!Number.isFinite(selectedWeek)) {
    selectedWeek = info.phase === 'active'
      ? info.week
      : (info.phase === 'complete' ? totalWeeks : 1);
  }
  if (selectedWeek < 1 || selectedWeek > totalWeeks) {
    selectedWeek = Math.min(Math.max(Math.round(selectedWeek), 1), totalWeeks);
  }
  return selectedWeek;
}

function renderWeekCard(state, plan, startDate, today) {
  const totalWeeks = Math.max(1, Number(plan.totalWeeks) || 1);
  const info = getProgramInfo(plan, startDate, today);
  const week = resolveSelectedWeek(info, totalWeeks);
  const summary = weekDietSummary(state, startDate, week, state.settings.proteinTarget);
  const options = Array.from({ length: totalWeeks }, (_, index) => index + 1)
    .map((number) => `<option value="${number}"${number === week ? ' selected' : ''}>${number}</option>`)
    .join('');
  return `
    <section class="card diet-week-card">
      <h2>周汇总</h2>
      <div class="week-picker">
        <span>查看第</span>
        <select id="diet-week" aria-label="选择查看第几周">${options}</select>
        <span>周</span>
      </div>
      <p>第 ${escapeHtml(week)} 周：已记录 ${escapeHtml(summary.recordedDays)} 天，蛋白质达标 ${escapeHtml(summary.proteinDays)} 天（只看有记录的日子）</p>
    </section>`;
}

function renderProgressCard(state, today, plan) {
  const totals = dayTotals(state, today);
  const kcalTarget = state.settings.kcalTarget;
  const proteinTarget = state.settings.proteinTarget;
  const reference = resolveDietReference(plan);
  const kcalPct = barPercent(totals.kcal, kcalTarget);
  const proteinPct = barPercent(totals.protein, proteinTarget);
  return `
    <section class="card diet-progress-card">
      <h2>今日进度</h2>
      <div class="nutrient">
        <p class="nutrition-line">今日热量 ${escapeHtml(totals.kcal)} / 目标 ${escapeHtml(kcalTarget)} 千卡</p>
        <div class="progress" role="progressbar" aria-label="今日热量" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${kcalPct}">
          <span style="width: ${kcalPct}%"></span>
        </div>
      </div>
      <div class="nutrient">
        <p class="nutrition-line">蛋白质 ${escapeHtml(totals.protein)} / 目标 ${escapeHtml(proteinTarget)} g</p>
        <div class="progress" role="progressbar" aria-label="今日蛋白质" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${proteinPct}">
          <span style="width: ${proteinPct}%"></span>
        </div>
      </div>
      <p class="muted">食物热量为估算，看一周趋势即可。</p>
      <p class="muted reference-range">计划参考范围：${reference.kcalLow}–${reference.kcalHigh} 千卡 / 蛋白质 ${reference.proteinLow}–${reference.proteinHigh} g（这是计划里的参考，不是你的目标；每日目标按上面显示的数字来，可在设置里修改）</p>
    </section>`;
}

function renderMealCard(meal, totals, entries) {
  const rows = entries.map((entry) => `
    <li class="meal-entry">
      <span class="meal-entry-text">${escapeHtml(entry.name)} · ${escapeHtml(entry.grams)} g · ${escapeHtml(entry.kcal)} 千卡 · 蛋白 ${escapeHtml(entry.protein)} g</span>
      <button type="button" class="btn secondary btn-small meal-delete" data-entry="${escapeHtml(entry.id)}" data-meal="${escapeHtml(meal.key)}">删除</button>
    </li>`).join('');
  return `
    <section class="card meal-card" data-meal-card="${escapeHtml(meal.key)}">
      <div class="meal-head">
        <h2>${escapeHtml(meal.label)}</h2>
        <p class="muted meal-total">${escapeHtml(totals.kcal)} 千卡 · 蛋白 ${escapeHtml(totals.protein)} g</p>
      </div>
      ${entries.length ? `<ul class="meal-entry-list">${rows}</ul>` : '<p class="empty">还没有记录</p>'}
      <button type="button" class="btn btn-block" data-add-meal="${escapeHtml(meal.key)}">添加食物</button>
    </section>`;
}

async function deleteEntry(app, date, entryId) {
  const state = app.store.getState();
  const entry = (state.foodLogs[date] ?? []).find((item) => item.id === entryId);
  if (!entry) return;
  const ok = await app.confirm({
    title: '删除这条记录？',
    message: `${entry.name} · ${entry.grams} g`,
    confirmText: '删除',
    cancelText: '保留',
    danger: true,
  });
  if (!ok) return;
  const saved = app.commit((draft) => {
    const next = removeFoodEntry(draft, date, entryId);
    draft.foodLogs = next.foodLogs;
  });
  if (saved) app.toast('已删除');
}

export function openFoodSearchSheet(app, meal, date, { query = '' } = {}) {
  const label = mealLabel(meal);
  app.showSheet({
    title: `${label} · 添加食物`,
    content: `
      <div class="food-search">
        <button type="button" class="btn secondary btn-block" data-custom-food>自定义食物</button>
        <div class="field">
          <label for="food-query">搜索食物</label>
          <input id="food-query" type="search" autocomplete="off" placeholder="搜食物，例如 鸡蛋、米饭、豆腐" value="${escapeHtml(query)}">
        </div>
        <div id="food-results" class="food-results" aria-live="polite"></div>
      </div>`,
    onMount(body) {
      const input = body.querySelector('#food-query');
      const results = body.querySelector('#food-results');
      const allFoods = () => [...app.data.foods, ...app.store.getState().customFoods];
      const drawResults = (text) => {
        const matches = searchFoods(allFoods(), text);
        if (matches.length === 0) {
          results.innerHTML = '<p class="empty">没有找到，试试更短的名字，或新增自定义食物</p>';
          return;
        }
        results.innerHTML = matches.map((food) => `
          <button type="button" class="food-result" data-food-id="${escapeHtml(food.id)}">
            <span class="food-result-name">${escapeHtml(food.name)}</span>
            <span class="muted">每100g ${escapeHtml(food.kcalPer100g)} 千卡 · 蛋白 ${escapeHtml(food.proteinPer100g)}g</span>
          </button>`).join('');
        results.querySelectorAll('[data-food-id]').forEach((button) => {
          button.addEventListener('click', () => {
            const food = allFoods().find((item) => item.id === button.dataset.foodId);
            if (food) openPortionSheet(app, food, meal, date);
          });
        });
      };
      input.addEventListener('input', () => drawResults(input.value));
      body.querySelector('[data-custom-food]').addEventListener('click', () => {
        openCustomFoodSheet(app, meal, date);
      });
      drawResults(query);
    },
  });
}

export function openPortionSheet(app, food, meal, date) {
  const portions = Array.isArray(food.portions) ? food.portions : [];
  const defaultGrams = portions[0]?.grams ?? 100;
  const portionButtons = portions.map((portion) => `
    <button type="button" class="btn secondary portion-btn" data-grams="${escapeHtml(portion.grams)}">${escapeHtml(portion.label)} · ${escapeHtml(portion.grams)}g</button>`).join('');
  app.showSheet({
    title: food.name,
    content: `
      <p class="muted food-meta">每100g ${escapeHtml(food.kcalPer100g)} 千卡 · 蛋白 ${escapeHtml(food.proteinPer100g)}g</p>
      ${portions.length ? `<div class="portion-buttons">${portionButtons}</div>` : ''}
      <div class="field">
        <label for="portion-grams">克数（1–2000）</label>
        <input id="portion-grams" type="number" inputmode="decimal" min="1" max="2000" step="any" value="${escapeHtml(defaultGrams)}" autocomplete="off">
      </div>
      <p class="portion-preview" id="portion-preview" aria-live="polite"></p>
      <p class="error" id="portion-error" role="alert"></p>
      <button type="button" class="btn btn-block" id="portion-add">添加</button>`,
    onMount(body) {
      const input = body.querySelector('#portion-grams');
      const preview = body.querySelector('#portion-preview');
      const errorBox = body.querySelector('#portion-error');
      const addButton = body.querySelector('#portion-add');
      let grams = defaultGrams;
      let valid = false;

      const update = () => {
        const raw = input.value.trim();
        const value = Number(raw);
        valid = raw !== '' && Number.isFinite(value) && value >= 1 && value <= 2000;
        if (valid) {
          grams = value;
          const nutrition = calcNutrition(food, grams);
          preview.textContent = `预计 ${nutrition.kcal} 千卡 · 蛋白 ${nutrition.protein} g`;
          errorBox.textContent = '';
          addButton.disabled = false;
        } else {
          preview.textContent = '';
          errorBox.textContent = '克数请填写 1–2000 之间的数字。';
          addButton.disabled = true;
        }
      };

      body.querySelectorAll('[data-grams]').forEach((button) => {
        button.addEventListener('click', () => {
          input.value = button.dataset.grams;
          update();
        });
      });

      input.addEventListener('input', update);
      input.addEventListener('change', update);

      addButton.addEventListener('click', () => {
        if (!valid) return;
        const saved = app.commit((draft) => {
          const next = addFoodEntry(draft, date, meal, food, grams, new Date().toISOString());
          draft.foodLogs = next.foodLogs;
        });
        if (saved) app.toast(`已添加到${mealLabel(meal)}`);
      });

      update();
    },
  });
}

export function openCustomFoodSheet(app, meal, date) {
  app.showSheet({
    title: '自定义食物',
    content: `
      <form id="custom-food-form" class="custom-food-form" autocomplete="off" novalidate>
        <div class="field">
          <label for="custom-name">名称（必填）</label>
          <input id="custom-name" name="name" type="text" maxlength="30" placeholder="比如：自制鸡蛋饼">
          <p class="error" id="custom-name-error" role="alert"></p>
        </div>
        <div class="field">
          <label for="custom-kcal">每100g热量（千卡，>0）</label>
          <input id="custom-kcal" name="kcal" type="number" inputmode="decimal" min="0" step="any" placeholder="比如：220">
          <p class="error" id="custom-kcal-error" role="alert"></p>
        </div>
        <div class="field">
          <label for="custom-protein">每100g蛋白质（克，≥0）</label>
          <input id="custom-protein" name="protein" type="number" inputmode="decimal" min="0" step="any" placeholder="比如：8">
          <p class="error" id="custom-protein-error" role="alert"></p>
        </div>
        <div class="field">
          <label for="custom-portion-label">一份叫法（可选）</label>
          <input id="custom-portion-label" name="portionLabel" type="text" maxlength="20" placeholder="比如：1张">
        </div>
        <div class="field">
          <label for="custom-portion-grams">一份克数（可选，>0）</label>
          <input id="custom-portion-grams" name="portionGrams" type="number" inputmode="decimal" min="0" step="any" placeholder="比如：120">
          <p class="error" id="custom-portion-error" role="alert"></p>
        </div>
        <button type="submit" class="btn btn-block">保存</button>
      </form>`,
    onMount(body) {
      const form = body.querySelector('#custom-food-form');
      const nameInput = body.querySelector('#custom-name');
      const kcalInput = body.querySelector('#custom-kcal');
      const proteinInput = body.querySelector('#custom-protein');
      const labelInput = body.querySelector('#custom-portion-label');
      const gramsInput = body.querySelector('#custom-portion-grams');
      const nameError = body.querySelector('#custom-name-error');
      const kcalError = body.querySelector('#custom-kcal-error');
      const proteinError = body.querySelector('#custom-protein-error');
      const portionError = body.querySelector('#custom-portion-error');

      nameInput.addEventListener('input', () => { nameError.textContent = ''; });
      kcalInput.addEventListener('input', () => { kcalError.textContent = ''; });
      proteinInput.addEventListener('input', () => { proteinError.textContent = ''; });
      labelInput.addEventListener('input', () => { portionError.textContent = ''; });
      gramsInput.addEventListener('input', () => { portionError.textContent = ''; });

      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const name = nameInput.value.trim();
        const kcalRaw = kcalInput.value.trim();
        const proteinRaw = proteinInput.value.trim();
        const kcal = Number(kcalRaw);
        const protein = Number(proteinRaw);
        const label = labelInput.value.trim();
        const gramsRaw = gramsInput.value.trim();
        const portionGrams = Number(gramsRaw);
        const hasLabel = label !== '';
        const hasGrams = gramsRaw !== '';

        let invalidField = null;
        if (!name) {
          nameError.textContent = '请填写食物名称';
          invalidField = nameInput;
        }
        if (kcalRaw === '' || !Number.isFinite(kcal) || kcal <= 0) {
          kcalError.textContent = '热量请填写大于 0 的数字';
          invalidField = invalidField ?? kcalInput;
        }
        if (proteinRaw === '' || !Number.isFinite(protein) || protein < 0) {
          proteinError.textContent = '蛋白质请填写不小于 0 的数字';
          invalidField = invalidField ?? proteinInput;
        }
        if (hasGrams && (!Number.isFinite(portionGrams) || portionGrams <= 0)) {
          portionError.textContent = '份量克数请填写大于 0 的数字';
          invalidField = invalidField ?? gramsInput;
        } else if (hasLabel !== hasGrams) {
          portionError.textContent = '份量叫法和份量克数要么都填，要么都留空';
          invalidField = invalidField ?? (hasLabel ? gramsInput : labelInput);
        }
        if (invalidField) {
          invalidField.focus();
          return;
        }

        const input = {
          name,
          kcalPer100g: kcal,
          proteinPer100g: protein,
          portionLabel: hasLabel ? label : undefined,
          portionGrams: hasLabel && hasGrams ? portionGrams : undefined,
        };
        const saved = app.commit((draft) => {
          const next = addCustomFood(draft, input);
          draft.customFoods = next.customFoods;
        });
        if (!saved) return;
        app.toast('已保存自定义食物');
        openFoodSearchSheet(app, meal, date, { query: name });
      });
    },
  });
}

export function render(container, app) {
  const state = app.store.getState();
  const plan = app.data.plan;
  const today = toDateString();
  const startDate = state.settings.startDate;
  const totals = dayTotals(state, today);
  const entries = state.foodLogs[today] ?? [];

  const parts = [
    `<header class="screen-header">
      <p class="muted">${escapeHtml(formatChineseDate(today))} · ${escapeHtml(today)}</p>
      <h1>饮食</h1>
    </header>`,
  ];
  if (startDate) parts.push(renderWeekCard(state, plan, startDate, today));
  parts.push(renderProgressCard(state, today, plan));
  parts.push(renderDietReference(plan));
  for (const meal of MEALS) {
    parts.push(renderMealCard(
      meal,
      totals.byMeal[meal.key],
      entries.filter((entry) => entry.meal === meal.key),
    ));
  }
  parts.push('<p class="muted food-hint">不会估份量？可以先用豆包拍照问 AI，再回来按克数填；这个 App 本身不调用 AI。</p>');

  container.innerHTML = parts.join('');

  container.addEventListener('click', (event) => {
    const addButton = event.target?.closest?.('[data-add-meal]');
    if (addButton) {
      openFoodSearchSheet(app, addButton.dataset.addMeal, today, { query: '' });
      return;
    }
    const deleteButton = event.target?.closest?.('[data-entry]');
    if (deleteButton) {
      deleteEntry(app, today, deleteButton.dataset.entry);
    }
  });

  const weekSelect = container.querySelector('#diet-week');
  if (weekSelect) {
    weekSelect.addEventListener('change', () => {
      selectedWeek = Number(weekSelect.value);
      app.refresh();
    });
  }
}
