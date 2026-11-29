import { TELEMETRY_FRESH_MS } from '../telemetrySchema.js';

export const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 2, 4];
export const GAP_MS = TELEMETRY_FRESH_MS;

export function dataIntervals(samples) {
  const available = [];
  const gaps = [];
  if (!samples.length) return { available, gaps };
  let start = samples[0].sourceTimestamp;
  let previous = start;
  for (const sample of samples.slice(1)) {
    if (sample.sourceTimestamp - previous >= GAP_MS) {
      available.push({ start, end: previous });
      gaps.push({ start: previous, end: sample.sourceTimestamp });
      start = sample.sourceTimestamp;
    }
    previous = sample.sourceTimestamp;
  }
  available.push({ start, end: previous });
  return { available, gaps };
}

function indexAt(samples, timestamp) {
  let low = 0;
  let high = samples.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (samples[mid].sourceTimestamp <= timestamp) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

export function createReplayController({ clock = () => performance.now(), schedule = setInterval, cancel = clearInterval,
  onChange = () => {}, onEvent = () => {} } = {}) {
  const listeners = new Set();
  let samples = [];
  let timer = null;
  let anchor = null;
  let state = { robotId: null, status: 'live', speed: 1, timestamp: null, start: null, end: null, index: -1, sample: null, quality: 'unavailable' };

  function publish(patch) {
    const next = { ...state, ...patch };
    next.index = indexAt(samples, next.timestamp);
    next.sample = samples[next.index] ?? null;
    const following = samples[next.index + 1];
    const inGap = following && next.sample && next.timestamp > next.sample.sourceTimestamp &&
      following.sourceTimestamp - next.sample.sourceTimestamp >= GAP_MS;
    next.quality = !next.sample ? 'unavailable' : inGap ? 'gap'
      : next.timestamp === next.sample.sourceTimestamp ? 'observed' : 'held';
    state = next;
    onChange(state);
    listeners.forEach((listener) => listener());
  }

  function clearTimer() {
    if (timer !== null) cancel(timer);
    timer = null;
    anchor = null;
  }

  function tick() {
    if (!anchor) return;
    const timestamp = Math.min(state.end, Math.floor(anchor.timestamp + Math.max(0, clock() - anchor.clock) * state.speed));
    if (timestamp < state.end) {
      if (timestamp !== state.timestamp) publish({ timestamp });
      return;
    }
    clearTimer();
    publish({ timestamp, status: 'completed' });
    onEvent('replay-completed', state);
  }

  function seek(timestamp) {
    if (!samples.length || !Number.isFinite(timestamp)) return;
    const clamped = Math.max(state.start, Math.min(state.end, Math.round(timestamp)));
    if (anchor) anchor = { timestamp: clamped, clock: clock() };
    publish({ timestamp: clamped, status: state.status === 'playing' ? 'playing' : 'paused' });
  }

  return {
    snapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    load(robotId, series, datasetId = null) {
      clearTimer();
      samples = series;
      const start = samples[0]?.sourceTimestamp ?? null;
      const end = samples.at(-1)?.sourceTimestamp ?? null;
      publish({ robotId, datasetId, start, end, timestamp: start, status: samples.length ? 'paused' : 'unavailable' });
    },
    play() {
      if (!samples.length || timer !== null) return;
      const timestamp = state.timestamp === state.end ? state.start : state.timestamp;
      anchor = { timestamp, clock: clock() };
      publish({ timestamp, status: 'playing' });
      onEvent('replay-started', state);
      if (state.start === state.end) tick();
      else timer = schedule(tick, 80);
    },
    pause() {
      if (!anchor) return;
      tick();
      if (!anchor) return;
      clearTimer();
      publish({ status: 'paused' });
    },
    stop() {
      clearTimer();
      if (samples.length) publish({ timestamp: state.start, status: 'stopped' });
    },
    seek,
    step(direction) {
      if (!samples.length) return;
      clearTimer();
      const offset = direction > 0 ? 1 : (state.timestamp === state.sample?.sourceTimestamp ? -1 : 0);
      seek(samples[Math.max(0, Math.min(samples.length - 1, state.index + offset))].sourceTimestamp);
    },
    speed(speed) {
      if (!PLAYBACK_SPEEDS.includes(speed) || speed === state.speed) return;
      tick();
      if (anchor) anchor = { timestamp: state.timestamp, clock: clock() };
      publish({ speed });
    },
    live() {
      clearTimer();
      samples = [];
      publish({ robotId: null, datasetId: null, timestamp: null, start: null, end: null, status: 'live' });
    },
    dispose() { clearTimer(); listeners.clear(); samples = []; },
  };
}
