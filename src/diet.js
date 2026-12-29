import { addDays } from './dates.js';
import { makeId } from './ids.js';

const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];

function roundProtein(value) {
  return Math.round(value * 10) / 10;
}

export function searchFoods(foods, query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return foods.slice(0, 30);
  return foods.filter((food) =>
    food.name.toLowerCase().includes(q)
    || (food.aliases ?? []).some((alias) => alias.toLowerCase().includes(q))).slice(0, 30);
}

export function calcNutrition(food, grams) {
  return {
    kcal: Math.round(food.kcalPer100g * grams / 100),
    protein: Math.round(food.proteinPer100g * grams / 100 * 10) / 10,
  };
}

export function addFoodEntry(state, date, meal, food, grams, nowIso) {
  if (!MEALS.includes(meal)) throw new Error('餐次不合法');
  if (!Number.isFinite(grams) || grams <= 0) throw new Error('克数必须大于 0');
  const nutrition = calcNutrition(food, grams);
  const entry = {
    id: makeId('food'), meal, name: food.name, grams,
    kcal: nutrition.kcal, protein: nutrition.protein,
    custom: Boolean(food.custom), foodId: food.id, createdAt: nowIso,
  };
  const next = structuredClone(state);
  next.foodLogs[date] = [...(next.foodLogs[date] ?? []), entry];
  return next;
}

export function removeFoodEntry(state, date, entryId) {
  const next = structuredClone(state);
  next.foodLogs[date] = (next.foodLogs[date] ?? []).filter((entry) => entry.id !== entryId);
  return next;
}

export function addCustomFood(state, { name, kcalPer100g, proteinPer100g, portionLabel, portionGrams }) {
  if (!name?.trim()) throw new Error('食物名称不能为空');
  if (!Number.isFinite(kcalPer100g) || kcalPer100g <= 0) throw new Error('热量必须大于 0');
  if (!Number.isFinite(proteinPer100g) || proteinPer100g < 0) throw new Error('蛋白质不能小于 0');
  const portions = portionLabel && portionGrams > 0
    ? [{ label: portionLabel, grams: portionGrams }]
    : [];
  const custom = {
    id: makeId('custom-food'), name: name.trim(), aliases: [],
    kcalPer100g, proteinPer100g, portions, custom: true,
  };
  const next = structuredClone(state);
  next.customFoods.push(custom);
  return next;
}

export function dayTotals(state, date) {
  const entries = state.foodLogs[date] ?? [];
  const byMeal = Object.fromEntries(MEALS.map((meal) => [meal, { kcal: 0, protein: 0 }]));
  let kcal = 0;
  let protein = 0;
  for (const entry of entries) {
    kcal += entry.kcal;
    protein += entry.protein;
    if (byMeal[entry.meal]) {
      byMeal[entry.meal].kcal += entry.kcal;
      byMeal[entry.meal].protein += entry.protein;
    }
  }
  for (const meal of MEALS) {
    byMeal[meal].protein = roundProtein(byMeal[meal].protein);
  }
  return { kcal, protein: roundProtein(protein), byMeal };
}

export function getCalorieTrend(state, endDate) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(endDate, index - 6);
    const entries = state.foodLogs[date] ?? [];
    return {
      date,
      kcal: entries.reduce((sum, entry) => sum + entry.kcal, 0),
      hasEntries: entries.length > 0,
    };
  });
  const recorded = days.filter((day) => day.hasEntries);
  return {
    days,
    average: recorded.length
      ? Math.round(recorded.reduce((sum, day) => sum + day.kcal, 0) / recorded.length)
      : null,
  };
}

export function weekDietSummary(state, startDate, week, proteinTarget) {
  let recordedDays = 0;
  let proteinDays = 0;
  for (let index = 0; index < 7; index += 1) {
    const date = addDays(startDate, (week - 1) * 7 + index);
    if ((state.foodLogs[date] ?? []).length === 0) continue;
    recordedDays += 1;
    if (dayTotals(state, date).protein >= proteinTarget) proteinDays += 1;
  }
  return { recordedDays, proteinDays };
}
