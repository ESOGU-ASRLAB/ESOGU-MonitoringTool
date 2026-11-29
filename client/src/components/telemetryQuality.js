import { MAX_FUTURE_MS, RAIL_FIELDS, STREAMED_ROBOT_IDS, TELEMETRY_FRESH_MS, validJoints, validTimestamp } from './telemetrySchema.js';

export { RAIL_FIELDS, STREAMED_ROBOT_IDS, TELEMETRY_FRESH_MS };

export function parseJointState(payload, now = Date.now()) {
  const timestamp = payload?.timestamp;
  if (!validTimestamp(timestamp) || timestamp > now + MAX_FUTURE_MS) return null;
  const accepted = { timestamp };
  for (const id of STREAMED_ROBOT_IDS) {
    const values = payload[id];
    if (!validJoints(values)) continue;
    accepted[id] = values;
    const rail = RAIL_FIELDS[id];
    if (Number.isFinite(payload[rail])) accepted[rail] = payload[rail];
  }
  return STREAMED_ROBOT_IDS.some((id) => accepted[id]) ? accepted : null;
}

export function dataStatus(transport, sample, now = Date.now()) {
  if (sample) return transport === 'open' && now - sample.timestamp < TELEMETRY_FRESH_MS ? 'live' : 'stale';
  return transport === 'open' ? 'unavailable' : transport === 'disconnected' ? 'offline' : 'connecting';
}

const LABELS = {
  live: ['Live', 'Canlı'],
  stale: ['Stale data', 'Veri güncel değil'],
  unavailable: ['Data unavailable', 'Veri yok'],
  offline: ['Offline', 'Çevrimdışı'],
  connecting: ['Connecting', 'Bağlanıyor'],
  simulation: ['Simulation', 'Simülasyon'],
  replay: ['Replay', 'Yeniden oynatma'],
  'recorded-session': ['Recorded session', 'Kayıtlı oturum'],
};
export const telemetryLabel = (status, language = 'en') => LABELS[status]?.[language === 'tr' ? 1 : 0] ?? LABELS.unavailable[0];
