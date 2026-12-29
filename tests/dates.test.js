import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toDateString, parseDate, addDays, daysBetween,
  weekdayIndex, formatChineseDate, nextMonday,
} from '../src/dates.js';

test('toDateString 用本地日期，不用 UTC', () => {
  assert.equal(toDateString(new Date(2026, 11, 29, 23, 59)), '2026-12-29');
  assert.equal(toDateString(new Date(2027, 0, 1, 0, 1)), '2027-01-01');
});

test('parseDate 得到本地零点', () => {
  const d = parseDate('2026-12-29');
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 11);
  assert.equal(d.getDate(), 29);
  assert.equal(d.getHours(), 0);
});

test('addDays 跨月、跨年、跨闰日', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test('daysBetween 返回 to-from 的整天数', () => {
  assert.equal(daysBetween('2026-12-29', '2027-01-05'), 7);
  assert.equal(daysBetween('2027-01-05', '2026-12-29'), -7);
  assert.equal(daysBetween('2026-12-29', '2026-12-29'), 0);
});

test('weekdayIndex 周一为 0，周日为 6', () => {
  assert.equal(weekdayIndex('2026-12-28'), 0);
  assert.equal(weekdayIndex('2026-12-29'), 1);
  assert.equal(weekdayIndex('2027-01-03'), 6);
});

test('formatChineseDate 输出中文月日和星期', () => {
  assert.equal(formatChineseDate('2026-12-28'), '12月28日 周一');
});

test('nextMonday 今天是周一返回今天，否则返回下一个周一', () => {
  assert.equal(nextMonday('2026-12-28'), '2026-12-28');
  assert.equal(nextMonday('2026-12-29'), '2027-01-04');
  assert.equal(nextMonday('2027-01-03'), '2027-01-04');
});
