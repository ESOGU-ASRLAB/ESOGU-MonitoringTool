export const TELEMETRY_FRESH_MS = 10000;
const MAX_FUTURE_MS = 5000;
export const RAIL_FIELDS = { ur10e: 'ur10eRail', kawasaki: 'agvRail' };
export const STREAMED_ROBOT_IDS = Object.keys(RAIL_FIELDS);

export function parseJointState(payload, now = Date.now()) {
  const timestamp = payload?.timestamp;
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0 || timestamp > now + MAX_FUTURE_MS) return null;
  const accepted = { timestamp };
  for (const id of STREAMED_ROBOT_IDS) {
    const values = payload[id];
    if (!Array.isArray(values) || values.length !== 6 || !Array.from(values).every(Number.isFinite)) continue;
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
};
export const telemetryLabel = (status, language = 'en') => LABELS[status]?.[language === 'tr' ? 1 : 0] ?? LABELS.unavailable[0];
