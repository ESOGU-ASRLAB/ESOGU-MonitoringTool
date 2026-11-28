import { useEffect, useState } from 'react';
import { API_BASE } from './apiBase.js';
import { runWhileVisible } from './pageActivity.js';
import { markStartup } from './startupTiming.js';
import { dataStatus, parseJointState, RAIL_FIELDS, STREAMED_ROBOT_IDS, TELEMETRY_FRESH_MS } from './telemetryQuality.js';

const listeners = new Set();
const samples = new Map();
const history = new Map();
const MAX_CHART_SAMPLES = 48;
let latest = null;
let transport = 'connecting';

export function subscribeJointStates(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Last valid pose for each robot, retained across stream reconnections. */
export function latestJointStates() {
  return latest;
}

export function readRobotFeed(id, now = Date.now()) {
  const sample = samples.get(id);
  return {
    ...sample,
    status: dataStatus(transport, sample, now),
    transport,
    ageMs: sample ? Math.max(0, now - sample.timestamp) : null,
  };
}

export function readFeedTraces(id) {
  const frames = history.get(id);
  if (!frames?.length) return undefined;
  return frames[0].map((_, axis) => frames.map((frame) => frame[axis]));
}

function streamStatus() {
  const states = STREAMED_ROBOT_IDS.map((id) => readRobotFeed(id).status);
  return states.includes('live') ? 'live' : states.includes('stale') ? 'stale' : states[0];
}

function acceptJointState(payload, now) {
  const parsed = parseJointState(payload, now);
  if (!parsed) return;
  const update = { timestamp: parsed.timestamp };
  let accepted = false;
  for (const id of STREAMED_ROBOT_IDS) {
    const previous = samples.get(id);
    if (!parsed[id] || (previous && previous.timestamp >= parsed.timestamp)) continue;
    const railField = RAIL_FIELDS[id];
    const previousArrival = previous && now - previous.receivedAt;
    const cadenceMs = previousArrival > 0 && previousArrival < TELEMETRY_FRESH_MS && now - parsed.timestamp < TELEMETRY_FRESH_MS
      ? previous.cadenceMs ? previous.cadenceMs * 0.65 + previousArrival * 0.35 : previousArrival
      : null;
    samples.set(id, { timestamp: parsed.timestamp, receivedAt: now, joints: parsed[id],
      rail: parsed[railField] ?? null, cadenceMs });
    if (!previous || parsed.timestamp - previous.timestamp >= TELEMETRY_FRESH_MS) history.set(id, []);
    const trace = history.get(id);
    trace.push(parsed[id]);
    if (trace.length > MAX_CHART_SAMPLES) trace.shift();
    update[id] = parsed[id];
    if (Number.isFinite(parsed[railField])) update[railField] = parsed[railField];
    accepted = true;
  }
  if (!accepted) return;
  latest = { ...latest, ...update, timestamp: Math.max(latest?.timestamp ?? 0, update.timestamp) };
  listeners.forEach((listener) => listener(update));
}

function openStream(intervalMs, updateStatus) {
  markStartup('telemetry-start');
  const stream = new EventSource(`${API_BASE}/telemetry/joint-states/stream?interval=${intervalMs}`);
  transport = 'connecting';
  updateStatus();
  const markOpen = () => { markStartup('telemetry-open'); transport = 'open'; updateStatus(); };
  stream.addEventListener('open', markOpen);
  stream.addEventListener('hello', markOpen);
  stream.addEventListener('joint_states', (event) => {
    let payload;
    try { payload = JSON.parse(event.data); } catch { return; }
    transport = 'open';
    acceptJointState(payload, Date.now());
    updateStatus();
  });
  stream.addEventListener('error', () => { transport = 'disconnected'; updateStatus(); });
  const timer = setInterval(updateStatus, 1000);
  return () => {
    stream.close();
    clearInterval(timer);
    transport = 'disconnected';
  };
}

/** App owns the single EventSource used by the scene, navbar and docs. */
export function useTelemetryStream(intervalMs) {
  const [status, setStatus] = useState(streamStatus);
  useEffect(() => {
    const updateStatus = () => setStatus(streamStatus());
    let close;
    return runWhileVisible(
      () => { close = openStream(intervalMs, updateStatus); },
      () => { close?.(); },
    );
  }, [intervalMs]);
  return status;
}
