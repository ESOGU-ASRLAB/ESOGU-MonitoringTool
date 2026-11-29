export const SCHEMA_VERSION = 1;
export const MAX_FUTURE_MS = 5000;
export const MAX_TIMESTAMP = 8640000000000000;
export const TELEMETRY_FRESH_MS = 10000;
export const RAIL_FIELDS = Object.freeze({ ur10e: 'ur10eRail', kawasaki: 'agvRail' });
export const STREAMED_ROBOT_IDS = Object.keys(RAIL_FIELDS);
export const SOURCE_CLASS = Object.freeze({
  'mongo-sse': 'live-source',
  'synthetic-demo': 'synthetic-demo',
  'test-fixture': 'test-fixture',
  'imported-unknown': 'imported-unknown',
});
export const UNITS = Object.freeze({ joints: 'deg', rail: 'm', timestamps: 'UTC epoch ms', interval: 'ms', age: 'ms', frequency: 'Hz' });

export const validTimestamp = (value) => Number.isSafeInteger(value) && value > 0 && value <= MAX_TIMESTAMP;
export const validJoints = (value) => Array.isArray(value) && value.length === 6 && Array.from(value).every(Number.isFinite);
export const validRobot = (value) => STREAMED_ROBOT_IDS.includes(value);

export function normalizeSample(input) {
  if (input?.schemaVersion !== SCHEMA_VERSION || !validRobot(input.robotId)
    || !Object.prototype.hasOwnProperty.call(SOURCE_CLASS, input.sourceId)
    || SOURCE_CLASS[input.sourceId] !== input.classification || !validTimestamp(input.sourceTimestamp)
    || (input.receivedAt != null && (!validTimestamp(input.receivedAt) || input.sourceTimestamp > input.receivedAt + MAX_FUTURE_MS))
    || !validJoints(input.joints) || (input.rail != null && !Number.isFinite(input.rail))
    || (input.sequence != null && (!Number.isSafeInteger(input.sequence) || input.sequence < 0))) return null;
  const { robotId, sourceId, classification, sourceTimestamp, receivedAt, joints, rail, sequence } = input;
  const quality = receivedAt == null ? 'source-time-only' : sourceTimestamp > receivedAt ? 'clock-skew'
    : receivedAt - sourceTimestamp >= TELEMETRY_FRESH_MS ? 'stale-at-reception' : 'valid';
  return { schemaVersion: SCHEMA_VERSION, robotId, sourceId, classification, sourceTimestamp,
    ...(receivedAt != null && { receivedAt }), ...(sequence != null && { sequence }),
    joints: [...joints], ...(rail != null && { rail }), quality };
}
