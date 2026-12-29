import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLinePoints, barPercent } from '../src/charts.js';

test('折线点把数值映射到 SVG 坐标并处理空/单点', () => {
  assert.deepEqual(makeLinePoints([]), { points: [], min: null, max: null });
  const chart = makeLinePoints([50, 60], { width: 200, height: 100, padding: 10 });
  assert.equal(chart.points.length, 2);
  assert.equal(chart.points[0].x, 10);
  assert.equal(chart.points[1].x, 190);
  assert.ok(chart.points[0].y > chart.points[1].y);
  const one = makeLinePoints([60], { width: 200, height: 100, padding: 10 });
  assert.equal(one.points[0].x, 100);
  const flat = makeLinePoints([60, 60], { width: 200, height: 100, padding: 10 });
  assert.equal(flat.points[0].y, flat.points[1].y);
});

test('柱形百分比限制在 0-100 并拒绝非法值', () => {
  assert.equal(barPercent(50, 100), 50);
  assert.equal(barPercent(150, 100), 100);
  assert.equal(barPercent(0, 100), 0);
  assert.equal(barPercent(-1, 100), 0);
  assert.equal(barPercent(50, 0), 0);
  assert.equal(barPercent(NaN, 100), 0);
});
