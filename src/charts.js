export function makeLinePoints(values, { width = 320, height = 140, padding = 20 } = {}) {
  const clean = values
    .map((value, index) => ({ value, index }))
    .filter((item) => Number.isFinite(item.value));
  if (clean.length === 0) return { points: [], min: null, max: null };
  const rawMin = Math.min(...clean.map((item) => item.value));
  const rawMax = Math.max(...clean.map((item) => item.value));
  const span = rawMax - rawMin;
  const margin = span === 0 ? Math.max(1, Math.abs(rawMin) * 0.1) : span * 0.1;
  const min = rawMin - margin;
  const max = rawMax + margin;
  const innerWidth = Math.max(0, width - padding * 2);
  const innerHeight = Math.max(0, height - padding * 2);
  const points = clean.map((item, i) => ({
    ...item,
    x: clean.length === 1 ? width / 2 : padding + (innerWidth * i) / (clean.length - 1),
    y: height - padding - (innerHeight * (item.value - min)) / (max - min),
  }));
  return { points, min, max };
}

export function barPercent(value, max) {
  if (!Number.isFinite(value) || !Number.isFinite(max) || value <= 0 || max <= 0) return 0;
  return Math.min(100, (value / max) * 100);
}
