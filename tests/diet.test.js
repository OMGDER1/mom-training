import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/state.js';
import {
  searchFoods, calcNutrition, addFoodEntry, removeFoodEntry,
  addCustomFood, dayTotals, getCalorieTrend, weekDietSummary,
} from '../src/diet.js';

const EGG = {
  id: 'egg', name: '鸡蛋', aliases: ['水煮蛋'],
  kcalPer100g: 144, proteinPer100g: 13.3,
  portions: [{ label: '1个', grams: 50 }],
};
const RICE = {
  id: 'rice', name: '米饭', aliases: ['白米饭'],
  kcalPer100g: 116, proteinPer100g: 2.6,
  portions: [{ label: '1碗', grams: 150 }],
};

test('搜索命中名称或别名，空查询返回全部', () => {
  assert.deepEqual(searchFoods([EGG, RICE], '水煮').map((f) => f.id), ['egg']);
  assert.deepEqual(searchFoods([EGG, RICE], '饭').map((f) => f.id), ['rice']);
  assert.equal(searchFoods([EGG, RICE], '').length, 2);
});

test('按克数计算，蛋白精确到 0.1', () => {
  assert.deepEqual(calcNutrition(EGG, 100), { kcal: 144, protein: 13.3 });
  assert.deepEqual(calcNutrition(EGG, 50), { kcal: 72, protein: 6.7 });
  assert.deepEqual(calcNutrition(RICE, 150), { kcal: 174, protein: 3.9 });
});

test('添加食物保存快照，删除只影响指定条目', () => {
  let state = createInitialState();
  state = addFoodEntry(state, '2026-12-28', 'breakfast', EGG, 50, '2026-12-28T08:00:00Z');
  assert.equal(state.foodLogs['2026-12-28'].length, 1);
  const entry = state.foodLogs['2026-12-28'][0];
  assert.equal(entry.name, '鸡蛋');
  assert.equal(entry.grams, 50);
  assert.equal(entry.kcal, 72);
  assert.equal(entry.protein, 6.7);
  EGG.name = '已修改';
  assert.equal(entry.name, '鸡蛋');
  const entryId = entry.id;
  const state2 = removeFoodEntry(state, '2026-12-28', entryId);
  assert.equal(state2.foodLogs['2026-12-28'].length, 0);
  assert.equal(state.foodLogs['2026-12-28'].length, 1);
});

test('餐次不合法会抛错', () => {
  const state = createInitialState();
  assert.throws(() => addFoodEntry(state, '2026-12-28', 'midnight', EGG, 50, 'x'));
});

test('自定义食物保存后可搜索，并可作为条目添加快照', () => {
  let state = createInitialState();
  state = addCustomFood(state, {
    name: '自制鸡蛋饼', kcalPer100g: 220, proteinPer100g: 8,
    portionLabel: '1张', portionGrams: 120,
  });
  const custom = state.customFoods[0];
  assert.equal(custom.name, '自制鸡蛋饼');
  assert.equal(custom.portions[0].grams, 120);
  assert.equal(searchFoods(custom ? [...state.customFoods] : [], '鸡蛋饼').length, 1);
  const next = addFoodEntry(state, '2026-12-28', 'dinner', custom, 120, 'now');
  assert.equal(next.foodLogs['2026-12-28'][0].custom, true);
  assert.equal(next.foodLogs['2026-12-28'][0].kcal, 264);
});

test('每日合计按餐次和全天计算', () => {
  let state = createInitialState();
  state = addFoodEntry(state, '2026-12-28', 'breakfast', EGG, 50, 'x');
  state = addFoodEntry(state, '2026-12-28', 'lunch', RICE, 150, 'x');
  const totals = dayTotals(state, '2026-12-28');
  assert.equal(totals.kcal, 246);
  assert.equal(totals.protein, 10.6);
  assert.equal(totals.byMeal.breakfast.kcal, 72);
  assert.equal(totals.byMeal.lunch.protein, 3.9);
});

test('餐次蛋白合计保留 1 位小数，不出现浮点尾数', () => {
  const A = { id: 'p11', name: '蛋白测试甲', aliases: [], kcalPer100g: 100, proteinPer100g: 11, portions: [] };
  const B = { id: 'p22', name: '蛋白测试乙', aliases: [], kcalPer100g: 100, proteinPer100g: 22, portions: [] };
  let state = createInitialState();
  state = addFoodEntry(state, '2026-12-28', 'lunch', A, 10, 'x'); // 1.1 g 蛋白
  state = addFoodEntry(state, '2026-12-28', 'lunch', B, 10, 'x'); // 2.2 g 蛋白
  const totals = dayTotals(state, '2026-12-28');
  // 原始浮点累加 1.1 + 2.2 === 3.3000000000000003，必须四舍五入为 3.3
  assert.equal(totals.byMeal.lunch.protein, 3.3);
  assert.equal(totals.protein, 3.3);
});

test('7 天趋势只对有记录的天算平均', () => {
  let state = createInitialState();
  state = addFoodEntry(state, '2026-12-28', 'breakfast', EGG, 100, 'x');
  state = addFoodEntry(state, '2026-12-29', 'breakfast', RICE, 200, 'x');
  state.foodLogs['2026-12-27'] = [];
  const trend = getCalorieTrend(state, '2026-12-29');
  assert.equal(trend.days.length, 7);
  assert.equal(trend.days.find((d) => d.date === '2026-12-28').hasEntries, true);
  assert.equal(trend.days.find((d) => d.date === '2026-12-27').hasEntries, false);
  assert.equal(trend.average, 188);
  assert.equal(getCalorieTrend(createInitialState(), '2026-12-29').average, null);
});

test('周饮食汇总只统计有记录的天并计蛋白达标', () => {
  const egg2 = {
    id: 'egg2', name: '鸡蛋', aliases: [],
    kcalPer100g: 144, proteinPer100g: 13.3,
    portions: [{ label: '1个', grams: 50 }],
  };
  let state = createInitialState();
  state = addFoodEntry(state, '2026-12-28', 'breakfast', egg2, 100, 'x');
  state = addFoodEntry(state, '2026-12-30', 'breakfast', egg2, 600, 'x');
  state.foodLogs['2026-12-29'] = [];
  assert.deepEqual(weekDietSummary(state, '2026-12-28', 1, 78), {
    recordedDays: 2,
    proteinDays: 1,
  });
});
