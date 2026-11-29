import { useEffect, useState } from 'react';
import { API_BASE } from './apiBase.js';
import { runWhileVisible } from './pageActivity.js';
import { markStartup } from './startupTiming.js';
import { dataStatus, parseJointState, RAIL_FIELDS, STREAMED_ROBOT_IDS, TELEMETRY_FRESH_MS } from './telemetryQuality.js';
import { normalizeSample, SCHEMA_VERSION, validTimestamp } from './telemetrySchema.js';

const listeners = new Set();
const observationListeners = new Set();
const freshness = new Map();
const samples = new Map();
const history = new Map();
const MAX_CHART_SAMPLES = 48;
let latest = null;
let transport = 'connecting';

export function subscribeJointStates(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeTelemetryObservations(listener) {
  if (!observationListeners.size) {
    for (const id of STREAMED_ROBOT_IDS) freshness.set(id, readRobotFeed(id).status === 'live');
  }
  observationListeners.add(listener);
  return () => observationListeners.delete(listener);
}

function report(observation) {
  observationListeners.forEach((listener) => listener(observation));
}

function setTransport(next, now = Date.now()) {
  if (next === transport) return;
  if (observationListeners.size && (next === 'open' || transport === 'open')) {
    report({ category: next === 'open' ? 'stream-connected' : 'stream-disconnected', timestamp: now });
  }
  transport = next;
}

function reportFreshness(now = Date.now()) {
  if (!observationListeners.size) return;
  for (const robotId of STREAMED_ROBOT_IDS) {
    const fresh = readRobotFeed(robotId, now).status === 'live';
    if (freshness.get(robotId) !== fresh) {
      report({ robotId, timestamp: now, category: fresh ? 'source-fresh' : 'source-stale' });
      freshness.set(robotId, fresh);
    }
  }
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
  const observe = observationListeners.size > 0;
  const participating = observe ? STREAMED_ROBOT_IDS.filter((id) => payload?.[id] != null) : [];
  const timestampAvailable = validTimestamp(payload?.timestamp);
  if (observe && !participating.length && !parsed) report({ outcome: 'rejected', timestamp: now, timestampAvailable });
  for (const robotId of participating) {
    const previous = samples.get(robotId);
    const rail = parsed?.[RAIL_FIELDS[robotId]];
    const outcome = !parsed?.[robotId] ? 'rejected' : parsed.timestamp === previous?.timestamp ? 'duplicate'
      : parsed.timestamp < previous?.timestamp ? 'out-of-order' : 'accepted';
    const sample = outcome === 'accepted' ? normalizeSample({ schemaVersion: SCHEMA_VERSION, robotId,
      sourceId: 'mongo-sse', classification: 'live-source', sourceTimestamp: parsed.timestamp,
      receivedAt: now, joints: parsed[robotId], rail }) : undefined;
    report({ outcome, timestamp: now, timestampAvailable, robotId, sample,
      interval: sample && previous ? sample.sourceTimestamp - previous.timestamp : undefined,
      invalidRail: payload[RAIL_FIELDS[robotId]] != null && rail === undefined });
  }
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
  const update = () => { reportFreshness(); updateStatus(); };
  setTransport('connecting');
  update();
  const markOpen = () => { markStartup('telemetry-open'); setTransport('open'); update(); };
  stream.addEventListener('open', markOpen);
  stream.addEventListener('hello', markOpen);
  stream.addEventListener('joint_states', (event) => {
    let payload;
    try { payload = JSON.parse(event.data); } catch { payload = null; }
    setTransport('open');
    acceptJointState(payload, Date.now());
    update();
  });
  stream.addEventListener('error', () => { setTransport('disconnected'); update(); });
  const timer = setInterval(update, 1000);
  return () => {
    stream.close();
    clearInterval(timer);
    setTransport('disconnected');
    reportFreshness();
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
