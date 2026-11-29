import { GAP_MS } from './replay.js';

export const SERIES = [
  ...Array.from({ length: 6 }, (_, index) => ({ id: 'j' + (index + 1), label: 'J' + (index + 1), unit: '°' })),
  { id: 'rail', label: 'Linear rail', tr: 'Doğrusal ray', unit: 'm' },
  { id: 'interval', label: 'Source interval', tr: 'Kaynak aralığı', unit: 'ms' },
  { id: 'receiveInterval', label: 'Browser reception interval', tr: 'Tarayıcı alım aralığı', unit: 'ms' },
  { id: 'age', label: 'Source age at reception', tr: 'Alım anındaki kaynak yaşı', unit: 'ms' },
];

export function seriesStats(points) {
  let min = Infinity;
  let max = -Infinity;
  let mean = 0;
  let count = 0;
  for (const point of points) {
    const v = point.value;
    if (!Number.isFinite(v)) continue;
    min = Math.min(min, v);
    max = Math.max(max, v);
    count++;
    mean = mean * ((count - 1) / count) + v / count;
  }
  return { count, min: count ? min : null, max: count ? max : null, mean: count && Number.isFinite(mean) ? mean : null };
}

export function analyze(samples) {
  const series = Object.fromEntries(SERIES.map(({ id }) => [id, []]));
  const frequency = { below1: 0, from1To4: 0, from4To10: 0, atLeast10: 0 };
  let gaps = 0;
  let previous;
  for (const sample of samples) {
    const time = sample.sourceTimestamp;
    const interval = previous ? time - previous.sourceTimestamp : null;
    const gap = interval >= GAP_MS;
    if (gap) gaps++;
    if (interval > 0 && !gap) {
      const hz = 1000 / interval;
      frequency[hz < 1 ? 'below1' : hz < 4 ? 'from1To4' : hz < 10 ? 'from4To10' : 'atLeast10']++;
    }
    const add = (id, value) => series[id].push({ time, value: Number.isFinite(value) ? value : null, gap });
    sample.joints.forEach((value, index) => add('j' + (index + 1), value));
    add('rail', sample.rail);
    add('interval', interval);
    add('age', sample.receivedAt != null ? sample.receivedAt - time : null);
    add('receiveInterval', sample.receivedAt != null && previous?.receivedAt != null && sample.receivedAt >= previous.receivedAt
      ? sample.receivedAt - previous.receivedAt : null);
    previous = sample;
  }
  const stats = Object.fromEntries(SERIES.map(({ id }) => [id, seriesStats(series[id])]));
  return { series, stats, frequency, gaps, railMissing: samples.length - stats.rail.count };
}

// A capped scatter keeps isolated observations and never connects across gaps.
export function chartPoints(points, max = 360) {
  if (points.length <= max) return points;
  return Array.from({ length: max }, (_, index) => points[Math.round(index * (points.length - 1) / (max - 1))]);
}

export function timeAtFraction(fraction, start, end) {
  return Math.round(start + Math.max(0, Math.min(1, fraction)) * (end - start));
}
