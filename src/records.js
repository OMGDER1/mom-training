import { addDays, daysBetween, toDateString, weekdayIndex } from './dates.js';
import { isCoreDone } from './workout.js';

export function getWeekRange(startDate, date) {
  if (!startDate) return { start: date, end: date };
  const offset = Math.floor(daysBetween(startDate, date) / 7) * 7;
  return { start: addDays(startDate, offset), end: addDays(startDate, offset + 6) };
}

export function weeklyCardio(state, date) {
  const { start, end } = getWeekRange(state.settings.startDate, date);
  const inRange = (item) => item.date >= start && item.date <= end;
  const walks = (state.walks ?? []).filter(inRange).reduce((sum, walk) => sum + walk.minutes, 0);
  const sessions = (state.sessions ?? []).filter(inRange)
    .reduce((sum, session) => sum + (session.cardioMinutes ?? 0), 0);
  return { minutes: walks + sessions, goal: 150, start, end };
}

export function hasBpAdvice(entry) {
  return entry.systolic >= 140 || entry.diastolic >= 90;
}

export function calendarMonth(state, plan, year, monthIndex) {
  const first = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const days = Array.from({ length: lastDay }, (_, index) => {
    const date = toDateString(new Date(year, monthIndex, index + 1));
    return {
      date,
      dayNumber: index + 1,
      checkin: Boolean(state.checkins[date]),
      training: state.sessions.some((session) => session.date === date && session.type === 'strength'),
      core: state.sessions.some((session) => session.date === date && isCoreDone(session)),
      diet: (state.foodLogs[date]?.length ?? 0) > 0,
    };
  });
  return { leadingBlanks: weekdayIndex(toDateString(first)), days };
}
