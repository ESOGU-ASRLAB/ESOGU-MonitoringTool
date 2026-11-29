import { STREAMED_ROBOT_IDS, TELEMETRY_FRESH_MS } from '../telemetrySchema.js';
import { MAX_SAMPLES, orderedSamples } from './historyAdapter.js';

export const MAX_EVENTS = 256;
export const EVENT_INFO = Object.freeze({
  'stream-connected': ['info', 'SSE stream connected', 'SSE akışı bağlandı'],
  'stream-disconnected': ['warning', 'SSE stream disconnected', 'SSE akışı kesildi'],
  'source-stale': ['warning', 'Source stopped reporting fresh samples', 'Kaynak güncel örnek göndermiyor'],
  'source-fresh': ['info', 'Fresh source sample available', 'Güncel kaynak örneği var'],
  'invalid-sample': ['warning', 'Invalid robot sample rejected', 'Geçersiz robot örneği reddedildi'],
  'invalid-rail': ['warning', 'Invalid rail measurement omitted', 'Geçersiz ray ölçümü dışarıda bırakıldı'],
  'timestamp-gap': ['warning', 'Source timestamps are at least 10 s apart', 'Kaynak zaman damgaları arasında en az 10 sn var'],
  'recording-started': ['info', 'Local recording started', 'Yerel kayıt başladı'],
  'recording-stopped': ['info', 'Local recording stopped', 'Yerel kayıt durdu'],
  'recording-limit': ['warning', 'Recording reached its sample limit', 'Kayıt örnek sınırına ulaştı'],
  'replay-started': ['info', 'Replay started', 'Tekrar oynatma başladı'],
  'replay-completed': ['info', 'Replay reached the last sample', 'Tekrar oynatma son örneğe ulaştı'],
});
export const eventLabel = (event, language) => EVENT_INFO[event.category]?.[language === 'tr' ? 2 : 1];
const tally = () => ({ received: 0, accepted: 0, rejected: 0, duplicate: 0, 'out-of-order': 0,
  timestampAvailable: 0, gaps: 0, railMissing: 0, interruptions: 0, clockSkew: 0, stale: 0 });
const counters = () => ({ all: tally(), ur10e: tally(), kawasaki: tally() });

function count(scope, observation) {
  const { outcome, category, sample, interval, timestampAvailable } = observation;
  if (category === 'stream-disconnected') scope.interruptions++;
  if (!outcome) return;
  scope.received++;
  scope[outcome]++;
  if (timestampAvailable) scope.timestampAvailable++;
  if (outcome === 'accepted' && sample?.rail == null) scope.railMissing++;
  if (sample?.quality === 'clock-skew') scope.clockSkew++;
  if (sample?.quality === 'stale-at-reception') scope.stale++;
  if (interval >= TELEMETRY_FRESH_MS) scope.gaps++;
}

export function createRecorder({ now = Date.now, sampleLimit = MAX_SAMPLES } = {}) {
  const limit = Math.min(MAX_SAMPLES, Math.max(1, Math.floor(Number(sampleLimit) || MAX_SAMPLES)));
  const observations = counters();
  const events = [];
  let eventId = 0;
  let recording = null;
  let latest = null;

  function event(category, { timestamp = now(), robotId, source = 'workspace', timelineTimestamp, datasetKey } = {}) {
    const [severity, explanation] = EVENT_INFO[category];
    const entry = { id: ++eventId, timestamp, source, category, severity, explanation,
      ...(robotId && { robotId }), ...(timelineTimestamp && { timelineTimestamp }), ...(datasetKey && { datasetKey }) };
    events.push(entry);
    if (events.length > MAX_EVENTS) events.shift();
    if (recording) {
      recording.events.push(entry);
      if (recording.events.length > MAX_EVENTS) recording.events.shift();
    }
    return entry;
  }

  function stop(timestamp = now()) {
    if (!recording) return latest;
    event('recording-stopped', { timestamp, source: 'recording' });
    latest = { kind: 'live-session', startedAt: recording.startedAt, endedAt: Math.max(timestamp, recording.startedAt),
      samples: orderedSamples(recording.samples), events: recording.events, quality: recording.quality, robots: [...recording.robots] };
    recording = null;
    return latest;
  }

  return {
    start() {
      if (recording) return;
      recording = { startedAt: now(), samples: [], events: [], quality: counters(), robots: new Set() };
      event('recording-started', { source: 'recording' });
    },
    observe(observation) {
      const { category, timestamp, robotId, outcome, sample, interval, invalidRail } = observation;
      for (const target of [observations, recording?.quality].filter(Boolean)) {
        count(target.all, observation);
        if (robotId) count(target[robotId], observation);
        if (category === 'stream-disconnected') {
          for (const id of STREAMED_ROBOT_IDS) count(target[id], observation);
        }
      }
      const context = { timestamp, robotId, source: 'mongo-sse' };
      if (category) event(category, context);
      if (outcome === 'rejected') event('invalid-sample', context);
      if (invalidRail) event('invalid-rail', context);
      if (interval >= TELEMETRY_FRESH_MS) event('timestamp-gap', { ...context, timelineTimestamp: sample.sourceTimestamp });
      if (!recording || !sample || sample.classification !== 'live-source') return;
      recording.samples.push(sample);
      recording.robots.add(sample.robotId);
      if (recording.samples.length === limit) {
        event('recording-limit', { timestamp, source: 'recording' });
        stop(timestamp);
      }
    },
    stop,
    clear() { recording = null; latest = null; },
    event,
    snapshot() {
      return { active: Boolean(recording), count: recording?.samples.length ?? latest?.samples.length ?? 0,
        robots: [...(recording?.robots ?? latest?.robots ?? [])],
        duration: recording ? Math.max(0, now() - recording.startedAt) : latest ? latest.endedAt - latest.startedAt : 0,
        recordingQuality: recording?.quality.all ?? latest?.quality.all, observations, events: [...events], latest };
    },
  };
}
