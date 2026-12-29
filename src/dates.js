const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export function toDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr, n) {
  const date = parseDate(dateStr);
  date.setDate(date.getDate() + n);
  return toDateString(date);
}

export function daysBetween(from, to) {
  const a = parseDate(from);
  const b = parseDate(to);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function weekdayIndex(dateStr) {
  return (parseDate(dateStr).getDay() + 6) % 7;
}

export function formatChineseDate(dateStr) {
  const date = parseDate(dateStr);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[weekdayIndex(dateStr)]}`;
}

export function nextMonday(today = toDateString()) {
  const index = weekdayIndex(today);
  return addDays(today, index === 0 ? 0 : 7 - index);
}
