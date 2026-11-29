import { dataStatus, parseJointState, TELEMETRY_FRESH_MS } from '../components/telemetryQuality.js';
import { dataIntervals } from '../components/history/replay.js';
import { importRecording } from '../components/history/recordingFile.js';

export const SYNTHETIC = 'SYNTHETIC TEST DATA';
const start = Date.UTC(2025, 0, 1);
const joints = [0, 20, -30, 0, 0, 5];
const message = (offset, received = offset, patch = {}) =>
  ({ received, payload: { timestamp: start + offset, ur10e: joints, ur10eRail: 0.25, ...patch } });
const transport = (received, state) => ({ received, transport: state });
const initial = [transport(0, 'open'), message(0)];

export const faultCases = [
  ['UNAVAILABLE', 'Missing samples', 'Eksik örnekler', () => [transport(0, 'open')], { status: 'unavailable', accepted: 0 }],
  ['STALE', 'Stale sample', 'Eski örnek', () => [...initial, { received: TELEMETRY_FRESH_MS }], { status: 'stale' }],
  ['DUPLICATE', 'Duplicate message', 'Yinelenen ileti', () => [...initial, message(0, 10)], { duplicate: 1, accepted: 1 }],
  ['DELAYED', 'Delayed message', 'Geciken ileti', (delay) => [...initial, message(1, 1 + delay)], { status: 'stale', accepted: 2 }],
  ['MISSING-TIME', 'Missing timestamp', 'Eksik zaman damgası', () => [message(0, 0, { timestamp: undefined })], { rejected: 1 }],
  ['INVALID-TIME', 'Invalid timestamp', 'Geçersiz zaman damgası', () => [message(0, 0, { timestamp: 'invalid' })], { rejected: 1 }],
  ['INVALID-NUMBER', 'Invalid number', 'Geçersiz sayı', () => [message(0, 0, { ur10e: [0, Infinity, 0, 0, 0, 0] })], { rejected: 1 }],
  ['INCOMPLETE', 'Incomplete payload', 'Eksik veri paketi', () => [message(0, 0, { ur10e: [0, 1] })], { rejected: 1 }],
  ['OUT-OF-ORDER', 'Out-of-order delivery', 'Sıra dışı teslim', () => [...initial, message(100), message(50, 102)], { outOfOrder: 1, accepted: 2 }],
  ['DISCONNECT', 'Stream disconnection', 'Akış kesintisi', () => [...initial, transport(10, 'disconnected')], { disconnects: 1, status: 'stale' }],
  ['RECONNECT', 'Stream reconnection', 'Yeniden bağlantı', () => [...initial, transport(10, 'disconnected'),
    transport(30, 'open'), message(31)], { disconnects: 1, reconnects: 1, status: 'live', accepted: 2 }],
  ['UNCHANGED', 'Unchanged source time', 'Değişmeyen kaynak zamanı', () => [...initial, message(0, TELEMETRY_FRESH_MS)], { duplicate: 1, status: 'stale' }],
  ['GAP', 'Recording gap', 'Kayıt boşluğu', (_, gap) => [...initial, message(gap)], { gaps: 1, segments: 2 }],
  ['IMPORT', 'Invalid recording import', 'Geçersiz kayıt içe aktarımı', null, { rejectedImport: true }],
];

export async function runFault(id, { enabled, delayMs = 12000, gapMs = 20000 } = {}) {
  if (enabled !== true) throw new TypeError('Explicit synthetic mode required');
  const scenario = faultCases.find(([key]) => key === id);
  if (!scenario || ![delayMs, gapMs].every((n) => Number.isInteger(n) && n >= TELEMETRY_FRESH_MS && n <= 60000)) {
    throw new TypeError('Use a registered scenario and integer durations from 10000 to 60000 ms');
  }
  const [,, , fixture, expected] = scenario;
  const result = { classification: 'synthetic', label: SYNTHETIC, caseId: id, parameters: { delayMs, gapMs } };
  let actual;
  if (!fixture) {
    try {
      await importRecording({ size: 2, text: async () => '{}' });
      actual = { rejectedImport: false };
    } catch (error) {
      actual = { rejectedImport: error.message === 'schema' };
    }
  } else {
    let state = 'connecting', latest = null, now = start;
    const counts = { accepted: 0, rejected: 0, duplicate: 0, outOfOrder: 0, disconnects: 0, reconnects: 0 };
    const samples = [];
    for (const event of fixture(delayMs, gapMs)) {
      now = start + event.received;
      if (event.transport) {
        if (state === 'open' && event.transport === 'disconnected') counts.disconnects++;
        if (state === 'disconnected' && event.transport === 'open') counts.reconnects++;
        state = event.transport;
      }
      if (!event.payload) continue;
      const parsed = parseJointState(event.payload, now);
      if (!parsed?.ur10e) counts.rejected++;
      else if (parsed.timestamp === latest?.timestamp) counts.duplicate++;
      else if (parsed.timestamp < latest?.timestamp) counts.outOfOrder++;
      else {
        latest = parsed;
        counts.accepted++;
        samples.push({ sourceTimestamp: latest.timestamp });
      }
    }
    const replay = dataIntervals(samples);
    actual = { ...counts, status: dataStatus(state, latest, now), gaps: replay.gaps.length, segments: replay.available.length };
  }
  return { ...result, expected, actual,
    status: Object.entries(expected).every(([key, value]) => actual[key] === value) ? 'PASSED' : 'FAILED' };
}
