'use strict';

const MAX_FUTURE_MS = 5000;
const RAD_TO_DEG = 180 / Math.PI;
const round = (value, places) => Number(value.toFixed(places));

function sourceTimestamp(value, now) {
  const timestamp = value instanceof Date ? value.getTime()
    : typeof value === 'number' ? value
      : typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) ? Date.parse(value) : NaN;
  return Number.isSafeInteger(timestamp) && timestamp > 0 && timestamp <= now + MAX_FUTURE_MS ? timestamp : null;
}

function robotPose(values) {
  if (!Array.isArray(values) || values.length < 7) return null;
  const raw = Array.from(values.slice(0, 7));
  if (raw.some((value) => !Number.isFinite(value))) return null;
  const joints = raw.slice(1).map((rad) => round(rad * RAD_TO_DEG, 3));
  return joints.every(Number.isFinite) ? { rail: round(raw[0], 4), joints } : null;
}

function toJointState(document, now = Date.now()) {
  const timestamp = sourceTimestamp(document?.ts, now);
  if (!timestamp) return null;
  const ur10e = robotPose(document.ur10e);
  const kawasaki = robotPose(document.kawasaki);
  if (!ur10e && !kawasaki) return null;
  return { timestamp, ur10e: ur10e?.joints ?? null, ur10eRail: ur10e?.rail ?? null,
    kawasaki: kawasaki?.joints ?? null, agvRail: kawasaki?.rail ?? null };
}

function advanceJointState(previous, incoming) {
  if (!incoming || incoming.timestamp < previous?.timestamp) return previous;
  if (incoming.timestamp !== previous?.timestamp) return incoming;
  const addsUr10e = !previous.ur10e && Boolean(incoming.ur10e);
  const addsKawasaki = !previous.kawasaki && Boolean(incoming.kawasaki);
  if (!addsUr10e && !addsKawasaki) return previous;
  return {
    timestamp: previous.timestamp,
    ur10e: previous.ur10e ?? incoming.ur10e,
    ur10eRail: previous.ur10eRail ?? incoming.ur10eRail,
    kawasaki: previous.kawasaki ?? incoming.kawasaki,
    agvRail: previous.agvRail ?? incoming.agvRail,
  };
}

module.exports = { toJointState, advanceJointState };
