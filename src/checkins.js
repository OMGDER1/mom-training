import { getDayPlan } from './schedule.js';
import { hasRegisteredStrength, isCoreDone } from './workout.js';

export function autoCheckin(state, plan, date) {
  const day = getDayPlan(plan, state.settings.startDate, date);
  const training = hasRegisteredStrength(state, date);
  const core = state.sessions.some((session) => session.date === date && isCoreDone(session));
  const cardio = (state.walks ?? []).some((walk) => walk.date === date && walk.minutes > 0)
    || state.sessions.some((session) => session.date === date && (session.cardioMinutes ?? 0) > 0);
  const diet = (state.foodLogs[date]?.length ?? 0) > 0;
  return {
    date, training, core, cardio, diet,
    isRest: day.phase === 'active' && day.day.kind === 'rest',
    saved: false, savedAt: null,
  };
}

export function getCheckinForDisplay(state, plan, date) {
  const saved = state.checkins[date];
  if (saved) return { ...saved, saved: true };
  return autoCheckin(state, plan, date);
}

export function saveCheckin(state, date, fields, nowIso) {
  const next = structuredClone(state);
  next.checkins[date] = {
    date,
    training: Boolean(fields.training),
    core: Boolean(fields.core),
    cardio: Boolean(fields.cardio),
    diet: Boolean(fields.diet),
    isRest: Boolean(fields.isRest),
    savedAt: nowIso,
  };
  return next;
}
