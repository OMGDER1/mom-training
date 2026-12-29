import { daysBetween } from './dates.js';

export function getProgramInfo(plan, startDate, date) {
  if (!startDate) return { phase: 'unset', week: 1, dayIndex: null };
  const delta = daysBetween(startDate, date);
  if (delta < 0) {
    return { phase: 'before', daysUntil: -delta, week: 1, dayIndex: null };
  }
  if (delta >= plan.totalWeeks * 7) {
    return { phase: 'complete', week: plan.totalWeeks, dayIndex: delta % 7 };
  }
  return { phase: 'active', week: Math.floor(delta / 7) + 1, dayIndex: delta % 7 };
}

export function getDayPlan(plan, startDate, date) {
  const info = getProgramInfo(plan, startDate, date);
  return { ...info, day: info.phase === 'active' ? plan.days[info.dayIndex] : null };
}

export function targetSets(exercise, week) {
  return week <= 2 ? Math.min(2, exercise.sets) : exercise.sets;
}

export function maxCoreCount(week) {
  return week <= 4 ? 2 : 3;
}

export function defaultCoreIds(plan, week) {
  return plan.core.exerciseIds.slice(0, maxCoreCount(week));
}

export function getWorkout(plan, id) {
  return plan.workouts[id];
}

export function getExercise(plan, id) {
  return plan.exercises[id];
}
